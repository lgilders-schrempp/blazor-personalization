const assert = require('node:assert/strict');
const run = require('../EXP-004/business.cjs');

async function pausedLoad({ page, click, field, wait }, choice, cancel) {
    await page.getByText('Experiment controls', { exact: true }).click();
    await click('pause-load');
    if (choice) {
        await field('quantity').fill('13');
        await field('quantity').press('Tab');
        await wait('model-quantity', '13');
    }
    await click('next-record');
    if (choice) await click(choice);
    await field('complete-load').waitFor();

    // Trigger parent renders while the navigation callback is suspended.
    await click('external');
    await click('external-resize');
    await wait('external-deliveries', '2');
    const record = () => page.locator('.inspector').getAttribute('data-record');
    const region = page.locator('fieldset[data-sivas-record]');
    assert.equal(await record(), '1');
    assert.equal(await region.evaluate(element => element.inert), true);
    assert.equal(await field('reference').isDisabled(), true);
    assert.equal(await field('next-record').isDisabled(), true);
    assert.equal(await field('personalize').isDisabled(), true);
    assert.equal(await field('active').innerText(), 'Default');
    assert.equal(await field('submits').innerText(), choice === 'save-order' ? '1 / 0' : '0 / 0');

    await click(cancel ? 'cancel-load' : 'complete-load');
    await field('complete-load').waitFor({ state: 'detached' });
    await wait('active', 'Resized');
    await page.waitForFunction(() => {
        const root = document.querySelector('fieldset[data-sivas-record]');
        return root && !root.disabled && !root.inert;
    });
    assert.equal(await field('deferred').count(), 0);
    if (cancel) {
        assert.equal(await record(), '1');
        assert.equal(await field('quantity').inputValue(), '7');
        await click('pause-load');
        await click('next-record');
    }
    await wait('status', 'New order');
    assert.equal(await record(), '2');
    assert.equal(await field('quantity').inputValue(), '9');
    await field('reference').fill('New record is editable');
    assert.equal(await field('reference').inputValue(), 'New record is editable');
}

async function replacedDuringLoad({ page, click, field, wait }, returnToFirst) {
    const first = page.locator('[data-owner="first"]');
    await first.getByText('Experiment controls', { exact: true }).click();
    await click('pause-load');
    await click('next-record');
    await field('complete-load').waitFor();
    for (const id of returnToFirst ? ['2', '1'] : ['2']) {
        await click('replace-first');
        await page.waitForFunction(expected => {
            const scope = document.querySelector('[data-owner="first"]');
            const fields = scope.querySelector('fieldset[data-sivas-record]');
            return scope.querySelector('.inspector').dataset.record === expected && !fields.inert && !fields.disabled;
        }, id);
    }
    await field('reference').fill('Edited replacement');
    await field('reference').press('Tab');
    await page.waitForFunction(() =>
        document.querySelector('[data-owner="first"] .inspector').dataset.reference === 'Edited replacement');

    await click('complete-load');
    await field('complete-load').waitFor({ state: 'detached' });
    assert.equal(await first.locator('.inspector').getAttribute('data-record'), returnToFirst ? '1' : '2');
    assert.equal(await field('reference').inputValue(), 'Edited replacement');
    assert.equal(await field('status').innerText(), 'Ready to edit');
    assert.equal(await field('submits').innerText(), '0 / 0');

    await click('pause-load');
    await click('next-record');
    await click('save-order');
    await wait('status', 'New order');
    assert.equal(await first.locator('.inspector').getAttribute('data-record'), returnToFirst ? '2' : '3');
    assert.equal(await field('submits').innerText(), '1 / 0');
}

run([
    ['Late load preserves replacement edits', '/isolation', ctx => replacedDuringLoad(ctx, false)],
    ['Late load ignores a reused record key', '/isolation', ctx => replacedDuringLoad(ctx, true)],
    ['Clean navigation holds the lock', '/', ctx => pausedLoad(ctx, null, false)],
    ['Confirmed navigation holds the lock', '/', ctx => pausedLoad(ctx, 'save-order', false)],
    ['Canceled navigation allows retry', '/', ctx => pausedLoad(ctx, 'discard', true)]
]);
