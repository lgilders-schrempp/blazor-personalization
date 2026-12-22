// The same business checks run on the plain baseline and each migrated form.
const assert = require('node:assert/strict');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const url = new URL(process.env.EXP_URL || 'http://127.0.0.1:5188');
if (!['localhost', '127.0.0.1', '[::1]'].includes(url.hostname))
    throw new Error('Use a loopback EXP-004 host.');

async function exercise(browser, path, test) {
    const page = await browser.newPage({ viewport: { width: 1440, height: 940 } });
    page.setDefaultTimeout(7500);
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
    const field = id => page.locator('#' + id);
    const click = id => field(id).click();
    const wait = (id, value) => page.waitForFunction(([id, expected]) =>
        document.getElementById(id)?.innerText === expected, [id, value]);
    try {
        await page.goto(new URL(path, url).href);
        await test({ page, field, click, wait });
        assert.deepEqual(errors, []);
    } finally {
        await page.close();
    }
}

async function order({ page, field, click, wait }, vendor) {
    if (vendor) {
        // The switch is outside the fieldset. Wait until the form can accept a structure change.
        await page.locator('#carrier:enabled').waitFor();
        await click('vendor');
        await page.locator('#carrier.rz-textbox').waitFor();
    }
    await field('quantity').fill('1.5');
    await click('submit');
    await wait('submits', '0 / 1');
    await field('quantity').fill('12');
    await field('carrier').fill('West Line');
    await click('submit');
    await wait('submits', '1 / 1');
    await wait('changes', '1 / 1');
    if (vendor) await wait('vendor-changes', '1');
    await page.getByText('Experiment controls', { exact: true }).click();
    await click('fail-save');
    await field('quantity').fill('16');
    await click('next-record');
    await click('save-order');
    await wait('status', 'Save failed. Your changes are still here.');
    assert.equal(await field('quantity').inputValue(), '16');
    await click('fail-save');
    await click('pause-save');
    await click('next-record');
    await click('save-order');
    await wait('mode', 'Saving');
    assert.equal(await page.locator('.inspector').getAttribute('data-record'), '1');
    assert.equal(await field('quantity').isDisabled(), true);
    await click('complete-save');
    await wait('status', 'New order');
    assert.equal(await page.locator('.inspector').getAttribute('data-record'), '2');
    await wait('submits', '2 / 1');
}

async function checklist({ page, field, click, wait }) {
    await page.locator('.inspector summary').click();
    await click('checklist-done-2');
    await click('checklist-save');
    await wait('checklist-status', 'Correct the highlighted items before saving.');
    await wait('checklist-attempts', '0');
    await field('checklist-note-2').fill('Labels verified');
    await click('checklist-fail-save');
    await click('checklist-save');
    await wait('checklist-status', 'The save was rejected. Your changes are still staged.');
    await wait('checklist-staged', '1');
    await click('checklist-fail-save');
    await click('checklist-pause-save');
    await click('checklist-save');
    await wait('checklist-attempts', '2');
    await wait('checklist-batches', '0');
    assert.equal(await field('checklist-note-2').isDisabled(), true);
    await click('checklist-complete-save');
    await wait('checklist-batches', '1');
    await wait('checklist-batch-size', '1');
    await wait('checklist-staged', '0');
    await field('checklist-note-2').fill('Revert me');
    await click('checklist-discard');
    await wait('checklist-status', 'Checklist changes discarded.');
    assert.equal(await field('checklist-note-2').inputValue(), 'Labels verified');
    assert.equal(await field('checklist-quantity-2').inputValue(), '');
}

async function run(scenarios) {
    assert.ok(scenarios.length, 'Unknown EXP-004 scenario');
    const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH, headless: true });
    let passed = 0;
    try {
        for (const [name, path, test] of scenarios) {
            try {
                await exercise(browser, path, test);
                console.log('Passed', name);
                passed++;
            } catch (error) {
                console.error(name, error.stack);
                process.exitCode = 1;
            }
        }
        console.log('Passed:', passed, 'Failed:', scenarios.length - passed);
    } finally {
        await browser.close();
    }
}

module.exports = run;
if (require.main === module) run([
    ['Native order', '/', ctx => order(ctx, false)],
    ['Radzen order', '/', ctx => order(ctx, true)],
    ['Checklist', '/checklist', checklist]
].filter(([, path]) => !process.argv[2] || path === process.argv[2]));
