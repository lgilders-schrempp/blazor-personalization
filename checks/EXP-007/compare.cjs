// Measure equivalent first-party events, not Playwright's command round-trip time.
const assert = require('node:assert/strict');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const { gzipSync } = require('node:zlib');
const host = new URL(process.env.EXP_URL || 'http://127.0.0.1:5307');
assert.ok(['localhost', '127.0.0.1', '[::1]'].includes(host.hostname));
const variants = process.argv.includes('--projected') ? ['baseline', 'native', 'zones', 'virtual'] : ['baseline', 'a', 'b'];
const runs = Number(process.env.EXP_ROUNDS ?? 3);
assert.ok(Number.isInteger(runs) && runs >= 1);

async function observe(page) {
    await page.route(url => url.pathname.endsWith('/SelectionLayer.razor.js') && !url.search, route => route.fulfill({
        contentType: 'text/javascript',
        body: `
            import { connect as original } from './SelectionLayer.razor.js?original';
            export function connect(element, owner) {
                const state = window.probe = { calls: [], refreshes: 0 };
                const connection = original(element, {
                    invokeMethodAsync(name, ...args) {
                        state.calls.push(name);
                        const response = owner.invokeMethodAsync(name, ...args);
                        if (name === 'EndGesture') response.then(ok => state.accepted = ok);
                        return response;
                    }
                });
                return {
                    refresh() { state.refreshes++; connection.refresh(); },
                    dispose() { connection.dispose(); }
                };
            }`
    }));
}

// Count the actual uninstrumented browser modules, once each, including transitive dependencies.
async function assets(page, variant) {
    const paths = await page.evaluate(() => Array.from(new Set(performance.getEntriesByType('resource')
        .map(r => new URL(r.name).pathname)
        .filter(p => /\/SelectionLayer\.razor\.js$|^\/(preview|projected|interact)\.js$|^\/vendor\/.*\.js$/.test(p)))));
    assert.equal(paths.some(p => p.endsWith('/interactjs.js')), ['a', 'b', 'zones'].includes(variant));
    assert.equal(paths.some(p => p.endsWith('/dnd-kit-dom.js')), ['b', 'virtual'].includes(variant));
    assert.equal(paths.filter(p => p.endsWith('/SelectionLayer.razor.js')).length, 1);
    let bytes = 0, gzip = 0, lines = 0, functions = 0;
    for (const path of paths) {
        const response = await page.request.get(new URL(path, host).href);
        assert.equal(response.status(), 200);
        const body = await response.body();
        bytes += body.length;
        gzip += gzipSync(body, { level: 9 }).length;
        if (path.startsWith('/vendor/')) continue;
        const code = body.toString().split(/\r?\n/).map(s => s.trim()).filter(s => s && !s.startsWith('//'));
        lines += code.length;
        functions += code.filter(s => /^(export )?(async )?function \w+/.test(s)).length;
    }
    return { modules: paths.length, bytes, gzip, lines, functions };
}

async function counts(cdp) {
    const { metrics } = await cdp.send('Performance.getMetrics');
    return Object.fromEntries(metrics.map(m => [m.name, m.value]));
}

async function gesture(page, cdp, resize, back) {
    const handle = page.locator(resize ? '[data-resize-item=quantity]' : '[data-move-item=reference]');
    await handle.scrollIntoViewIfNeeded();
    const box = await handle.boundingBox();
    const x = box.x + box.width / 2, y = box.y + box.height / 2;
    const target = await page.locator('form [data-item=' + (back ? 'deliveryDate' : 'quantity') + ']').boundingBox();
    const group = await page.locator('form [data-item=quantity]').evaluate(el => el.parentElement.getBoundingClientRect().width);
    const endX = resize ? x + group * (back ? .35 : -.35) : target.x + target.width * (back ? .82 : .18);
    const endY = resize ? y : target.y + target.height / 2;
    const expected = resize ? (back ? '75%' : '40%') : (back ? 'Position 4' : 'Position 2');
    const before = Number(await page.locator('#resolutions').innerText());
    await page.mouse.move(x, y);
    await page.evaluate(() => {
        const feedback = document.querySelector('[data-feedback]');
        const state = window.probe;
        state.calls = [];
        state.refreshes = 0;
        delete state.feedback;
        delete state.commit;
        delete state.accepted;
        document.addEventListener('pointermove', () => state.move = performance.now(), { capture: true, once: true });
        document.addEventListener('pointerup', () => state.up = performance.now(), { capture: true, once: true });
        const observer = new MutationObserver(() => {
            if (!feedback.hidden && state.feedback == null) state.feedback = performance.now() - state.move;
            if (feedback.hidden && state.feedback != null) {
                state.commit = performance.now() - state.up;
                observer.disconnect();
            }
        });
        observer.observe(feedback, { attributes: true, childList: true });
    });
    const base = await counts(cdp);
    await page.mouse.down();
    await page.mouse.move(endX, endY);
    await page.waitForFunction(text => {
        const out = document.querySelector('[data-feedback]');
        return !out.hidden && out.textContent === text;
    }, expected);
    await page.mouse.up();
    await page.waitForFunction(next => window.probe.commit != null && window.probe.accepted != null &&
        document.querySelector('#notifications').innerText === next + ' / ' + next &&
        !document.querySelector('.property-panel fieldset').disabled, before + 1);
    const after = await counts(cdp);
    const result = await page.evaluate(() => window.probe);
    // A keyed reorder can blur the old button after EndGesture consumed its
    // token. Count that trailing cleanup too, and verify actual acceptance.
    assert.equal(result.accepted, true);
    assert.deepEqual(result.calls.slice(0, 2), ['BeginGesture', 'EndGesture']);
    assert.ok(result.calls.length === 2 || result.calls.length === 3 && result.calls[2] === 'CancelGesture');
    assert.ok(result.commit >= 0 && result.feedback >= 0);
    const quantity = page.locator('form [data-item=quantity]');
    if (resize) assert.equal(await quantity.getAttribute('data-width'), back ? '75' : '40');
    else assert.equal(await page.locator('form [data-item=reference]').getAttribute('data-order'), back ? '4' : '2');
    return {
        feedback: result.feedback, release: result.commit, calls: result.calls.length,
        refreshes: result.refreshes, layouts: after.LayoutCount - base.LayoutCount,
        style: after.RecalcStyleCount - base.RecalcStyleCount
    };
}

async function exercise(browser, variant, vendor, samples, sizes) {
    const page = await browser.newPage({ viewport: { width: 1440, height: 940 } });
    page.setDefaultTimeout(7500);
    const errors = [];
    page.on('pageerror', e => errors.push(e.name));
    page.on('console', m => { if (m.type() === 'error') errors.push('Browser console error'); });
    try {
        await observe(page);
        const cdp = await page.context().newCDPSession(page);
        await cdp.send('Performance.enable');
        await page.goto(new URL('/?variant=' + variant, host).href);
        await page.waitForFunction(() => document.getElementById('resolutions')?.innerText === '1');
        assert.equal(await page.locator('.comparison [aria-current]').count(), 1);
        assert.equal(await page.locator('meta[name=variant]').getAttribute('content'), variant);
        assert.equal(await page.evaluate(() => getComputedStyle(document.body).margin), '0px');
        if (vendor) {
            await page.locator('#vendor').click();
            await page.locator('#carrier.rz-textbox').waitFor();
        }
        assert.equal(await page.evaluate(() => performance.getEntriesByType('resource')
            .filter(r => r.name.includes('/vendor/')).length), 0);
        // First usable edge on a fresh page. The preview label can appear while
        // dynamic imports are still loading and the hit targets have no geometry.
        await page.evaluate(() => {
            document.getElementById('personalize').addEventListener('click', () => {
                const start = performance.now();
                let mode;
                function frame() {
                    const now = performance.now();
                    if (mode == null && document.getElementById('mode').innerText === 'Preview') mode = now;
                    const edge = document.querySelector('[data-resize-item=quantity]');
                    if (mode != null && edge?.getBoundingClientRect().width === 8) {
                        window.entryTiming = { entry: now - start, afterMode: now - mode };
                    } else requestAnimationFrame(frame);
                }
                requestAnimationFrame(frame);
            }, { once: true });
        });
        await page.locator('#personalize').click();
        await page.waitForFunction(() => window.entryTiming != null);
        samples.push({ variant, kind: 'entry', vendor, sample: await page.evaluate(() => window.entryTiming) });
        const size = await assets(page, variant);
        if (sizes[variant]) assert.deepEqual(size, sizes[variant]);
        else sizes[variant] = size;

        for (const kind of ['resize', 'reorder']) {
            // Warm up both directions, then measure two round trips per fresh page.
            for (let i = 0; i < 6; i++) {
                const sample = await gesture(page, cdp, kind === 'resize', i % 2 === 1);
                if (i >= 2) samples.push({ variant, kind, vendor, sample });
            }
        }
        await page.locator('#cancel-layout').click();
        await page.waitForFunction(() => document.getElementById('mode').innerText === 'Editing');
        assert.equal(await page.locator('#changes').innerText(), '0 / 0');
        assert.equal(await page.locator('#submits').innerText(), '0 / 0');
        assert.deepEqual(errors, []);
    } finally {
        await page.close();
    }
}

function summarize(samples) {
    for (const variant of variants) {
        for (const kind of ['entry', 'resize', 'reorder']) {
            const rows = samples.filter(row => row.variant === variant && row.kind === kind).map(row => row.sample);
            const summary = {};
            for (const metric of Object.keys(rows[0])) {
                const values = rows.map(r => r[metric]).sort((a, b) => a - b);
                const median = (values[rows.length / 2 - 1] + values[rows.length / 2]) / 2;
                const p95 = values[Math.ceil(rows.length * .95) - 1];
                summary[metric] = [median, p95].map(n => Number(n.toFixed(2)));
            }
            console.log(variant, kind, rows.length, JSON.stringify(summary));
        }
    }
}

async function main() {
    const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH, headless: true });
    const samples = [], sizes = {};
    try {
        console.log('Chrome', browser.version());
        for (let round = 0; round < runs; round++) {
            for (const vendor of [false, true]) {
                for (let i = 0; i < variants.length; i++) {
                    const variant = variants[(i + round) % variants.length];
                    console.log('Round', round + 1, vendor ? 'Radzen' : 'Native', variant);
                    await exercise(browser, variant, vendor, samples, sizes);
                }
            }
        }
        console.log('Assets', JSON.stringify(sizes));
        console.log('Metric pairs are median and p95. Times in milliseconds.');
        summarize(samples);
    } finally {
        await browser.close();
    }
}

main().catch(error => {
    console.error(error);
    process.exitCode = 1;
});
