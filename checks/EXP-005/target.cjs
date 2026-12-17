const assert = require('node:assert/strict');
const run = require('../EXP-004/business.cjs');

async function layoutContract({ page, click, field, wait }) {
    const customer = page.locator('[data-item="customer"]');
    await field('customer').waitFor();
    assert.equal(await page.locator('form').count(), 1);
    assert.equal(await customer.getAttribute('data-width'), '75');
    const original = JSON.parse(await field('saved-json').innerText());
    await click('personalize');
    await page.locator('[data-select-item="customer"]').click();
    const width = page.locator('[data-edit="width"]');
    await width.fill('65');
    await width.press('Enter');
    await page.locator('[data-item="customer"][data-width="65"]').waitFor();
    await wait('layout-saves', '0');
    await click('cancel-layout');
    await field('personalize').waitFor();
    assert.deepEqual(JSON.parse(await field('saved-json').innerText()), original);
    assert.equal(await customer.getAttribute('data-width'), '75');
    await click('personalize');
    await page.locator('[data-select-item="customer"]').click();
    await width.fill('55');
    await width.press('Enter');
    await page.locator('[data-item="customer"][data-width="55"]').waitFor();
    await click('save-layout');
    await wait('layout-saves', '1');
    assert.deepEqual(JSON.parse(await field('saved-json').innerText()),
        { version: 1, components: { customer: { widthPercent: 55 } } });
    await click('reset');
    await click('save-layout');
    await wait('layout-saves', '2');
    assert.deepEqual(JSON.parse(await field('saved-json').innerText()), { version: 1, components: {} });
    assert.equal(await field('order-saves').innerText(), '0');
}

async function businessContract({ page, field, click, wait }) {
    await field('reference').fill('Revised');
    await field('reference').press('Tab');
    await click('personalize');
    await click('save-record');
    await wait('order-saves', '1');
    await click('cancel-layout');
    // A rendered field can still be inert until the browser releases its lock.
    await page.waitForFunction(() => {
        const region = document.querySelector('fieldset.business');
        return !region.disabled && !region.inert;
    });
    await field('reference').fill('Unwanted');
    assert.equal(await field('reference').inputValue(), 'Unwanted');
    await click('personalize');
    await click('discard');
    await field('save-layout').waitFor();
    assert.equal(await field('reference').inputValue(), 'Revised');
    assert.equal(await field('order-saves').innerText(), '1');
    assert.equal(await field('layout-saves').innerText(), '0');
}

async function simultaneousDelivery({ page, click, field, wait }) {
    await page.getByText('Experiment controls', { exact: true }).click();
    await click('external-resize');
    await wait('active', 'Resized');
    assert.equal(await field('layout-writes').innerText(), '0');
    await click('reset');
    await wait('mode', 'Preview');
    await click('external');
    await field('deferred').waitFor();
    await click('save-layout');
    await wait('layout-writes', '1');
    await wait('active', 'Relocated');
    assert.deepEqual(JSON.parse(await field('layout-writes').getAttribute('data-json')),
        { version: 1, components: {} });
    await click('external-echo');
    await wait('external-deliveries', '3');
    assert.equal(await field('layout-writes').innerText(), '1');
    assert.equal(await field('submits').innerText(), '0 / 0');
}

run([
    ['Save reports the local JSON once before deferred replay', '/', simultaneousDelivery],
    ['Target markup loads preferences and publishes only accepted JSON', '/target', layoutContract],
    ['Target form keeps business Save and Discard independent of layout Save', '/target', businessContract]
]);
