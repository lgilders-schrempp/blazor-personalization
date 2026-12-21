// Check Chrome's accessibility tree rather than inferring button semantics from CSS.
const assert = require('node:assert/strict');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const variants = process.argv.includes('--projected') ? ['native', 'zones', 'virtual'] : ['baseline', 'a', 'b'];
const host = new URL(process.env.EXP_URL || 'http://127.0.0.1:5307');
assert.ok(['localhost', '127.0.0.1', '[::1]'].includes(host.hostname));

async function selected(client) {
    const { nodes } = await client.send('Accessibility.getFullAXTree');
    const matches = nodes.filter(n => n.role?.value === 'button' && n.name?.value === 'Select quantity');
    assert.equal(matches.length, 1, 'Expected one named button');
    const properties = Object.fromEntries(matches[0].properties.map(p => [p.name, p.value.value]));
    assert.equal(String(properties.pressed), 'true');
    assert.equal(properties.focused, true);
    for (const key of ['Alt+ArrowUp', 'Alt+ArrowDown', 'Alt+ArrowLeft', 'Alt+ArrowRight']) {
        assert.ok(properties.keyshortcuts?.split(' ').includes(key), 'Missing shortcut ' + key);
    }
}

async function check(browser, variant, vendor) {
    const page = await browser.newPage({ viewport: { width: 1440, height: 940 } });
    page.setDefaultTimeout(7500);
    const client = await page.context().newCDPSession(page);
    try {
        await page.goto(new URL('/?variant=' + variant, host).href);
        await page.waitForFunction(() => document.getElementById('resolutions')?.innerText === '1');
        if (vendor) {
            await page.locator('#vendor').click();
            await page.locator('#carrier.rz-textbox').waitFor();
        }
        await page.locator('#personalize').press('Enter');
        const button = page.getByRole('button', { name: 'Select quantity', exact: true });
        await button.press('Enter');
        await page.locator('[data-select-item=quantity][aria-pressed=true]').waitFor();
        await selected(client);
        // Keep typing from the current focus. Locator.press would refocus the button.
        await page.keyboard.press('Alt+ArrowUp');
        await page.locator('[data-item=quantity][data-order="1"]').waitFor();
        await page.waitForFunction(() => document.activeElement?.dataset.selectItem === 'quantity' &&
            !document.querySelector('.property-panel fieldset').disabled);
        await selected(client);
        await page.keyboard.press('Alt+ArrowRight');
        await page.locator('[data-item=quantity][data-width="76"]').waitFor();
        await selected(client);
        await page.locator('#cancel-layout').press('Enter');
        await page.locator('[data-item=quantity][data-order="2"][data-width="75"]').waitFor();
        await page.waitForFunction(() => document.activeElement?.id === 'personalize');
    } finally {
        await page.close();
    }
}

async function main() {
    const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH, headless: true });
    try {
        for (const variant of variants) {
            for (const vendor of [false, true]) {
                await check(browser, variant, vendor);
                console.log('Passed keyboard and accessible selection', variant, vendor ? 'Radzen' : 'Native');
            }
        }
        console.log('Passed: 6 Failed: 0');
    } finally {
        await browser.close();
    }
}

main().catch(error => {
    console.error(error);
    process.exitCode = 1;
});
