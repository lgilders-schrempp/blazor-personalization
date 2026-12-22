const assert = require('node:assert/strict');
const run = require('../EXP-004/business.cjs');
const { observeReads } = require('../shared/order-probe.cjs');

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

async function delayedSave({ page, click, field, wait }, outcome) {
    await observeReads(page);
    await page.reload();
    await wait('resolutions', '1');
    await page.getByText('Experiment controls', { exact: true }).click();
    await click('width-only');
    await wait('mode', 'Preview');
    const local = { version: 1, components: { quantity: { widthPercent: 40 } } };
    await page.locator('[data-item="quantity"][data-width="40"]').waitFor();
    assert.deepEqual(JSON.parse(await field('generated-json').inputValue()), local);

    await page.evaluate(() => { orderProbe.hold = true; });
    await click('empty-group');
    await page.waitForFunction(() => !!orderProbe.release);
    try {
        await click('save-layout');
        if (outcome === 'revoke') await click('revoke');
        await click('external');
        await wait('external-deliveries', '1');
        assert.equal(await field('layout-writes').innerText(), '0');
        assert.equal(await field('generated-json').inputValue(), '');
        assert.equal(await field('save-layout').isDisabled(), true);
        assert.equal(await field('cancel-layout').isEnabled(), true);
        assert.equal(await field('reference').isDisabled(), true);
        if (outcome === 'cancel') {
            await click('cancel-layout');
            await wait('mode', 'Editing');
        }
    } finally {
        await page.evaluate(() => orderProbe.release());
    }
    await wait('active', 'Relocated');
    await page.waitForFunction(() => {
        const region = document.querySelector('fieldset[data-sivas-record]');
        return !region.disabled && !region.inert;
    });
    await click('external-echo');
    await wait('external-deliveries', '2');
    assert.equal(await field('mode').innerText(), 'Editing');
    assert.equal(await field('submits').innerText(), '0 / 0');
    assert.equal(await field('layout-writes').innerText(), outcome === 'cancel' ? '0' : '1');
    if (outcome !== 'cancel') {
        assert.deepEqual(JSON.parse(await field('layout-writes').getAttribute('data-json')),
            outcome === 'revoke' ? { version: 1, components: {} } : local);
    }
}

run([
    ['Save waits for presentation and writes once', '/', ctx => delayedSave(ctx, 'save')],
    ['Waiting Save respects revoked access', '/', ctx => delayedSave(ctx, 'revoke')],
    ['Cancel withdraws a waiting Save', '/', ctx => delayedSave(ctx, 'cancel')],
    ['Save reports the local JSON once before deferred replay', '/', simultaneousDelivery],
    ['Target markup loads preferences and publishes only accepted JSON', '/target', layoutContract],
    ['Target form keeps business Save and Discard independent of layout Save', '/target', businessContract]
]);
