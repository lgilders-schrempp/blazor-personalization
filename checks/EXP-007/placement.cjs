// Exercise the real guarded bridge and make the vendor detector return no hits.
// A second native hit test would make the rejection controls fail.
const assert = require('node:assert/strict');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const host = new URL(process.env.EXP_URL || 'http://127.0.0.1:5307');
assert.ok(['localhost', '127.0.0.1', '[::1]'].includes(host.hostname));

async function open(page, variant, path = '/', lost = false) {
    await page.route(url => url.pathname.endsWith('/SelectionLayer.razor.js') && !url.search,
        route => route.fulfill({ contentType: 'text/javascript', body: `
            import { connect as original } from './SelectionLayer.razor.js?original';
            const probe = window.bridgeProbe = { connections: [], calls: [] };
            export function connect(element, owner) {
                const tools = original(element, {
                    invokeMethodAsync(name, ...args) {
                        probe.calls.push([name, ...args]);
                        return owner.invokeMethodAsync(name, ...args);
                    }
                });
                probe.connections.push(tools);
                if (${lost} && probe.connections.length === 1) throw Error('Lost setup reply');
                return tools;
            }` }));
    await page.goto(new URL(path + '?variant=' + variant, host).href);
    await page.click('#personalize');
    if (lost) await page.click('[data-selection-retry]');
    await page.locator('[data-move-item]').first().waitFor();
    assert.equal(await page.locator('[data-insertion-map]').count(), 1);
    return page.locator('[data-insertion-map]').getAttribute('data-insertion-map');
}

async function point(page, selector, fraction = 0.5) {
    const rect = await page.locator(selector).boundingBox();
    assert.ok(rect?.width && rect.height, selector);
    return { x: rect.x + rect.width * fraction, y: rect.y + rect.height / 2 };
}

async function start(page, id = 'quantity') {
    await page.locator('[data-move-item="' + id + '"]').scrollIntoViewIfNeeded();
    const { x, y } = await point(page, '[data-move-item="' + id + '"]');
    await page.mouse.move(x, y);
    await page.evaluate(() => document.addEventListener('pointerdown', event => {
        window.press = { target: event.target.dataset.moveItem, id: event.pointerId };
    }, { once: true, capture: true }));
    await page.mouse.down();
    assert.equal(await page.evaluate(() => window.press.target), id);
    await page.mouse.move(x + 6, y);
    await page.waitForFunction(() => document.querySelector('.property-panel fieldset')?.disabled);
}

async function verifyNoEdit(page) {
    await page.mouse.up();
    await page.waitForFunction(() => window.bridgeProbe.calls.some(([name]) => name === 'CancelGesture'));
    assert.equal(await page.evaluate(() => window.bridgeProbe.calls.some(([n]) => n === 'EndGesture')), false);
    assert.equal(await page.locator('[data-insertion]:visible').count(), 0);
}

async function ReleaseAndReconnect(page, variant) {
    const projection = await open(page, variant, '/', true);
    assert.equal(await page.evaluate(() => {
        const [first, second] = window.bridgeProbe.connections;
        return !!first && second === first;
    }), true);
    await start(page);
    const target = await point(page, 'form [data-item=carrier]', .85);
    // Deliberately move and release between two animation frames.
    await page.locator('[data-move-item=quantity]').evaluate((handle, { x, y }) => {
        for (const type of ['pointermove', 'pointerup'])
            handle.dispatchEvent(new PointerEvent(type, {
                pointerId: window.press.id, pointerType: 'mouse', isPrimary: true, bubbles: true, clientX: x, clientY: y
            }));
    }, target);
    await page.mouse.up();
    await page.locator('[data-group=shipping] [data-item=quantity][data-order="3"][data-width="50"]').waitFor();
    const calls = await page.evaluate(() => window.bridgeProbe.calls);
    assert.equal(calls.filter(([n]) => n === 'BeginGesture').length, 1);
    assert.deepEqual(calls.filter(([n]) => n === 'EndGesture').map(call => call.slice(-2)), [['shipping', 3]]);
    return projection;
}

async function AutomaticArrival(page, variant) {
    await open(page, variant);
    await start(page);
    const { x, y } = await point(page, '[data-group=shipping] h2');
    await page.mouse.move(x, y);
    await page.waitForFunction(() => document.querySelector('[data-feedback]')?.textContent === 'Position 3 · 50%');
    await page.mouse.up();
    await page.locator('[data-group=shipping] [data-item=quantity][data-order="3"]').waitFor();
    const args = await page.evaluate(() => window.bridgeProbe.calls.find(([n]) => n === 'EndGesture'));
    assert.deepEqual(args.slice(-2), ['shipping', null]);
}

async function ProtectedArrival(page, variant) {
    await open(page, variant, '/protected-moves');
    await start(page, 'B');
    const { x, y } = await point(page, '[data-group=h] h2');
    await page.mouse.move(x, y);
    await page.locator('[data-group=h].is-denied-target').waitFor();
    await verifyNoEdit(page);
    await page.locator('[data-group=g] [data-item=B]').waitFor();
}

async function OccludedDestination(page, variant) {
    await open(page, variant);
    const { x, y } = await point(page, '[data-group=shipping] h2');
    // Simulate the geometric overlap of an inner, forbidden section without
    // changing declarations, reparenting fields or touching the engine.
    await page.locator('[data-group=billing]').evaluate((group, { x, y }) => {
        Object.assign(group.style, { position: 'fixed', left: x - 25 + 'px', top: y - 25 + 'px', width: '100px' });
    }, { x, y });
    const covered = await page.locator('[data-group=billing]').boundingBox();
    assert.ok(covered.x <= x && x < covered.x + covered.width && covered.y <= y && y < covered.y + covered.height);
    await start(page);
    await page.mouse.move(x, y);
    await page.locator('[data-group=billing].is-denied-target').waitFor();
    await verifyNoEdit(page);
}

async function DetectorRequired(page, variant) {
    const library = variant === 'zones' ? 'interactjs' : 'dnd-kit-collision';
    await page.route('**/vendor/' + library + '.js', route => route.fulfill({
        contentType: 'text/javascript',
        body: variant === 'zones' ? `
            import './interactjs.js?real';
            const sample = globalThis.interact(document.createElement('span'));
            Object.getPrototypeOf(sample).dropCheck = () => { window.hits++; return false; };
            sample.unset();
            window.hits = 0;` : `
            export * from './dnd-kit-collision.js?real';
            window.hits = 0;
            export function pointerIntersection() { window.hits++; return null; }`
    }));
    await open(page, variant);
    await start(page);
    const { x, y } = await point(page, 'form [data-item=carrier]', .15);
    await page.mouse.move(x, y);
    await verifyNoEdit(page);
    assert.ok(await page.evaluate(() => window.hits > 0));
}

async function main() {
    const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH, headless: true });
    let count = 0, projection;
    try {
        for (const variant of ['native', 'zones', 'virtual']) {
            for (const test of [ReleaseAndReconnect, AutomaticArrival, ProtectedArrival, OccludedDestination,
                ...(variant === 'native' ? [] : [DetectorRequired])]) {
                const page = await browser.newPage({ viewport: { width: 1440, height: 940 } });
                page.setDefaultTimeout(7500);
                const errors = [];
                page.on('pageerror', e => errors.push(e.name));
                try {
                    const value = await test(page, variant);
                    if (value) {
                        projection ??= value;
                        assert.equal(value, projection);
                    }
                    assert.deepEqual(errors, []);
                    console.log('Passed', variant, test.name);
                    count++;
                } finally {
                    await page.close();
                }
            }
        }
        console.log('Passed:', count, 'Failed: 0');
    } finally {
        await browser.close();
    }
}

main().catch(error => { console.error(error); process.exitCode = 1; });
