const assert = require('node:assert/strict');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const host = new URL(process.env.EXP_URL || 'http://127.0.0.1:5310');
assert.ok(['localhost', '127.0.0.1', '[::1]'].includes(host.hostname));

async function run(cases) {
    const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH, headless: true });
    const names = process.argv.slice(2);
    const selected = cases.filter(([name]) => !names.length || names.includes(name));
    assert.ok(selected.length && (!names.length || names.length === selected.length));
    let passed = 0, failed = 0;
    try {
        for (const [name, path, test] of selected) {
            const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
            page.setDefaultTimeout(6500);
            const errors = [];
            page.on('pageerror', e => errors.push(e.name));
            page.on('console', m => { if (m.type() === 'error') errors.push('Browser console error'); });
            const field = selector => page.locator(selector);
            const click = selector => field(selector).click();
            const call = selector => field(selector).evaluate(button => button.click());
            const wait = (selector, value) => page.waitForFunction(([selector, value]) =>
                document.querySelector(selector)?.textContent.trim() === value, [selector, String(value)]);
            const date = field('#first-deliveryDate');
            const trigger = field('#first-order .rz-datepicker-trigger');
            const popup = field('body > .rz-datepicker-popup-container');
            const day = iso => popup.locator('[id$="-day-' + iso + '"]');
            const open = async () => {
                await trigger.click();
                await popup.waitFor();
                assert.equal(await popup.getAttribute('id'), await trigger.getAttribute('aria-controls'));
            };
            try {
                await page.goto(new URL(path, host).href);
                await field('#first-personalize:enabled').waitFor();
                await field('#first-deliveryDate:enabled').waitFor();
                await test({ page, field, click, call, wait, date, trigger, popup, day, open });
                assert.deepEqual(errors, []);
                console.log('Passed', name);
                passed++;
            } catch (error) {
                failed++;
                console.log('FAIL', name, error.stack.split('\n').slice(0, 9).join('\n'));
            } finally {
                await page.close();
            }
        }
        console.log('Passed:', passed, 'Failed:', failed);
        if (failed) process.exitCode = 1;
    } finally {
        await browser.close();
    }
}

module.exports = { assert, run };
