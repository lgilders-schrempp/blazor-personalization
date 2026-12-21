// Fresh Interactive Server pages. Measure the same move on 400 fields
// distributed across twenty groups or sharing one long list of slots.
const assert = require('node:assert/strict');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const { gzipSync } = require('node:zlib');
const host = new URL(process.env.EXP_URL || 'http://127.0.0.1:5307');
assert.ok(['localhost', '127.0.0.1', '[::1]'].includes(host.hostname));
const variants = ['baseline', 'native', 'zones', 'virtual'];
const rounds = Number(process.env.EXP_ROUNDS ?? 3);
assert.ok(Number.isInteger(rounds) && rounds >= 1);

async function measure(browser, layout, variant) {
    const page = await browser.newPage({ viewport: { width: 1440, height: 940 } });
    page.setDefaultTimeout(20000);
    const errors = [];
    page.on('pageerror', e => errors.push(e.name));
    try {
        const client = await page.context().newCDPSession(page);
        await client.send('Network.enable');
        // Isolate the render batch carrying the placement table. Counting all
        // traffic after the click can include late page initialization frames.
        const batches = [];
        client.on('Network.webSocketFrameReceived', ({ response }) => {
            const frame = Buffer.from(response.payloadData, response.opcode === 2 ? 'base64' : 'utf8');
            if (frame.includes('data-movement')) {
                batches.push({ bytes: frame.length, projected: frame.includes('data-insertion-map') });
            }
        });
        await page.goto(new URL('/dense-' + layout + '?variant=' + variant, host).href);
        await page.locator('#personalize').waitFor();
        await page.evaluate(() => {
            document.getElementById('personalize').addEventListener('click', () => {
                const start = performance.now();
                function ready() {
                    const last = document.querySelectorAll('[data-move-item]')[399];
                    // An unpositioned hidden button already has a border. Wait for
                    // the overlay to publish the final handle's measured rectangle.
                    if (last?.parentElement.style.visibility === 'visible' &&
                        last.getBoundingClientRect().width > 8) window.entry = performance.now() - start;
                    else requestAnimationFrame(ready);
                }
                requestAnimationFrame(ready);
            }, { once: true });
        });
        await page.locator('[data-sivas-item][data-item]').nth(399).waitFor({ state: 'attached' });
        batches.length = 0;
        await page.click('#personalize');
        await page.waitForFunction(() => window.entry != null);
        assert.equal(batches.length, 1, 'Expected one inbound movement batch');
        assert.equal(batches[0].projected, variant !== 'baseline');
        const received = batches[0].bytes;
        const data = await page.evaluate(() => {
            const projection = document.querySelector('[data-insertion-map]')?.dataset.insertionMap ?? '';
            const overlay = document.querySelector('[data-movement]');
            const handles = [...overlay.querySelectorAll('[data-move-item]')];
            const base = overlay.dataset.movement + handles.map(h => h.dataset.positions + h.dataset.destinations).join('');
            return { base, projection, entry: window.entry, fields: handles.length };
        });
        assert.equal(data.fields, 400);
        assert.equal(!!data.projection, variant !== 'baseline');
        // One boundary per legal order and distinct slot signature, never one per pair.
        if (data.projection) {
            const rows = Object.values(JSON.parse(data.projection));
            assert.deepEqual(rows.map(row => Object.keys(row).length).sort((a, b) => a - b),
                layout === 'single' ? [400] : [20, 21]);
        }
        const body = page.locator('[data-move-item="field0-0"]');
        await body.scrollIntoViewIfNeeded();
        const from = await body.boundingBox();
        const to = await page.locator('[data-item="field0-1"]').boundingBox();
        const x = from.x + from.width / 2, y = from.y + from.height / 2;
        assert.equal(await page.evaluate(({ x, y }) =>
            document.elementFromPoint(x, y)?.dataset.moveItem, { x, y }), 'field0-0');
        await page.mouse.move(x, y);
        await page.evaluate(() => {
            const output = document.querySelector('[data-feedback]');
            const clock = window.drag = { samples: [] };
            addEventListener('pointermove', event => {
                clock.start = performance.now();
                clock.x = event.clientX;
                clock.y = event.clientY;
                clock.target = event.target.dataset.moveItem;
            }, true);
            addEventListener('pointerup', () => clock.up = performance.now(), true);
            new MutationObserver(() => {
                if (!output.hidden && clock.start != null) {
                    clock.samples.push(performance.now() - clock.start);
                    clock.start = null;
                }
                if (output.hidden && clock.up != null && clock.commit == null)
                    clock.commit = performance.now() - clock.up;
            }).observe(output, { attributes: true, childList: true });
        });
        await page.mouse.down();
        for (let i = 0; i < 7; i++) {
            await page.mouse.move(to.x + to.width * (i % 2 ? .80 : .85), to.y + to.height / 2);
            await page.waitForFunction(i => window.drag.samples.length > i, i);
        }
        assert.equal(await page.locator('[data-feedback]').textContent(), 'Position 2');
        await page.mouse.up();
        await page.locator('[data-item="field0-0"][data-order="2"]').waitFor();
        await page.waitForFunction(() => window.drag.commit != null);
        const { samples, commit } = await page.evaluate(() => window.drag);
        await page.click('#save-layout');
        await page.locator('[data-sivas-business]:enabled [data-item="field0-0"][data-order="2"]').waitFor();
        assert.deepEqual(errors, []);
        return { base: data.base, projection: data.projection, entry: data.entry, received,
            first: samples[0], follow: samples.slice(1), commit };
    } catch (error) {
        console.error('Dense interaction state', errors, await page.evaluate(() => ({
            samples: window.drag?.samples,
            output: document.querySelector('[data-feedback]')?.textContent,
            busy: document.querySelector('.property-panel fieldset')?.disabled,
            geometry: document.querySelector('[data-item="field0-1"]')?.getBoundingClientRect().toJSON(),
            x: window.drag?.x, y: window.drag?.y,
            target: window.drag?.target
        })));
        throw error;
    } finally {
        await page.close();
    }
}

function median(values) {
    const sorted = values.slice().sort((a, b) => a - b);
    const m = Math.floor(values.length / 2);
    return +((sorted[m] + sorted[Math.floor((values.length - 1) / 2)]) / 2).toFixed(2);
}

async function main() {
    const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH, headless: true });
    try {
        for (const layout of ['checks', 'single']) {
            let base, projection;
            const results = Object.fromEntries(variants.map(v => [v, []]));
            for (let round = 0; round < rounds; round++) {
                for (let i = 0; i < variants.length; i++) {
                    const variant = variants[(i + round) % variants.length];
                    console.log('Round', round + 1, layout, variant);
                    const row = await measure(browser, layout, variant);
                    base ??= row.base;
                    assert.ok(row.base === base, 'Different standard slot metadata');
                    if (variant !== 'baseline') {
                        projection ??= row.projection;
                        assert.ok(row.projection === projection, 'Different Layer 1 projection');
                    }
                    results[variant].push(row);
                }
            }
            console.log(layout, 'metadata bytes, additional projection bytes, projection gzip estimate',
                Buffer.byteLength(base), Buffer.byteLength(projection), gzipSync(projection, { level: 9 }).length);
            for (const [variant, rows] of Object.entries(results)) {
                console.log(layout, variant, 'medians (ms, received in bytes)', JSON.stringify(Object.fromEntries(
                    ['entry', 'first', 'follow', 'commit', 'received'].map(key => [key, median(rows.flatMap(r => r[key]))]))));
            }
        }
    } finally {
        await browser.close();
    }
}

main().catch(error => { console.error(error); process.exitCode = 1; });
