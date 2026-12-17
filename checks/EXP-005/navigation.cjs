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

run([
    ['Clean navigation holds the lock', '/', ctx => pausedLoad(ctx, null, false)],
    ['Confirmed navigation holds the lock', '/', ctx => pausedLoad(ctx, 'save-order', false)],
    ['Canceled navigation allows retry', '/', ctx => pausedLoad(ctx, 'discard', true)]
]);
