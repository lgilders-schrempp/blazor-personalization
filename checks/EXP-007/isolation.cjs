const assert = require('node:assert/strict');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const variants = process.argv.includes('--projected') ? ['native', 'zones', 'virtual'] : ['baseline', 'a', 'b'];
const host = new URL(process.env.EXP_URL || 'http://127.0.0.1:5307');
assert.ok(['localhost', '127.0.0.1', '[::1]'].includes(host.hostname));

async function switchDriver(browser) {
    const page = await browser.newPage();
    try {
        await page.goto(new URL('/?variant=baseline', host).href);
        for (const variant of [...variants.filter(v => v !== 'baseline'), 'baseline']) {
            await page.locator('.comparison a[href$="variant=' + variant + '"]').click();
            await page.waitForFunction(v => document.title === 'EXP-007 · ' + v, variant);
            await page.locator('#personalize').click();
            await page.locator('[data-resize-item=quantity]').waitFor();
            const paths = await page.evaluate(() => performance.getEntriesByType('resource')
                .map(r => new URL(r.name).pathname));
            assert.equal(paths.some(p => p.endsWith('/interactjs.js')), ['a', 'b', 'zones'].includes(variant));
            assert.equal(paths.some(p => p.endsWith('/dnd-kit-dom.js')), ['b', 'virtual'].includes(variant));
            assert.equal(paths.filter(p => p.endsWith('/SelectionLayer.razor.js')).length, 1);
        }
    } finally {
        await page.close();
    }
}

async function withdrawal(browser, variant) {
    const page = await browser.newPage({ viewport: { width: 1440, height: 1100 } });
    page.setDefaultTimeout(7500);
    const errors = [];
    page.on('pageerror', e => errors.push(e.name));
    page.on('console', m => { if (m.type() === 'error') errors.push('Browser console error'); });
    const first = page.locator('#first-order');
    const second = page.locator('#second-order');
    const field = '[data-move-item=customer]';
    const reference = '[data-move-item=reference]';
    const order = root => root.locator('[data-sivas-item]').evaluateAll(items => items.map(e => e.dataset.item));
    try {
        await page.goto(new URL('/optional?variant=' + variant, host).href);
        await page.locator('#toggle').click();
        await page.locator('#first-personalize').click();
        await first.locator(field).waitFor();
        await page.locator('#second-personalize').click();
        await second.locator(field).waitFor();

        // Both editors have identical local field IDs. A pointer over the other
        // form must not offer an insertion or leave a stale owner on removal.
        const origin = await first.locator(reference).boundingBox();
        const target = await second.locator(field).boundingBox();
        await page.mouse.move(origin.x + 15, origin.y + 10);
        await page.mouse.down();
        await page.mouse.move(target.x + 8, target.y + 8);
        await first.locator('.property-panel fieldset[disabled]').waitFor();
        assert.equal(await page.locator('[data-insertion]:visible').count(), 0);
        await page.locator('#toggle').evaluate(button => button.click());
        await first.locator(field).waitFor({ state: 'detached' });
        await page.mouse.up();
        assert.deepEqual(await order(first), ['customer', 'reference']);
        assert.deepEqual(await order(second), ['customer', 'reference']);

        // Verify a live control after disposal, then a newly attached pointer driver.
        await second.locator(reference).press('ArrowUp');
        await second.locator('[data-item=reference][data-order="1"]').waitFor();
        await page.locator('#toggle').click();
        await page.locator('#first-personalize').click();
        const button = first.locator(reference);
        await button.waitFor();
        const from = await button.boundingBox();
        const to = await first.locator(field).boundingBox();
        await page.mouse.move(from.x + 15, from.y + 10);
        await page.mouse.down();
        await page.mouse.move(to.x + 8, to.y + 8);
        await first.locator('[data-insertion]').waitFor();
        await page.mouse.up();
        await first.locator('[data-item=reference][data-order="1"]').waitFor();
        await page.locator('#first-cancel-layout').click();
        await page.locator('#second-cancel-layout').click();
        await page.locator('#second-personalize').waitFor();
        for (const root of [first, second]) {
            assert.deepEqual(await order(root), ['customer', 'reference']);
            assert.equal(await root.locator('output[id$="-writes"]').innerText(), '0');
        }
        assert.deepEqual(errors, []);
    } finally {
        await page.close();
    }
}

async function main() {
    const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH, headless: true });
    try {
        await switchDriver(browser);
        console.log('Passed driver selection and asset isolation');
        for (const variant of variants) {
            await withdrawal(browser, variant);
            console.log('Passed independent withdrawal and re-entry', variant);
        }
        console.log('Passed: 4 Failed: 0');
    } finally {
        await browser.close();
    }
}

main().catch(error => {
    console.error(error);
    process.exitCode = 1;
});
