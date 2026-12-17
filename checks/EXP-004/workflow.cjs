const assert = require('node:assert/strict');
const run = require('./business.cjs');

const orderFields = 'fieldset[aria-label="Order fields"]';

function screen(page, owner) {
    const selector = '[data-owner="' + owner + '"]';
    const root = page.locator(selector);
    const prefix = owner === 'second' ? 'second-' : '';
    const field = id => root.locator('#' + prefix + id);
    return {
        root,
        field,
        click: id => field(id).click(),
        wait: (id, value) => page.waitForFunction(([selector, id, value]) =>
            document.querySelector(selector + ' #' + id)?.innerText === value, [selector, prefix + id, value]),
        waitEditable: () => page.waitForFunction(([selector, orderFields]) => {
            const region = document.querySelector(selector + ' ' + orderFields);
            return region && !region.disabled && !region.inert;
        }, [selector, orderFields])
    };
}

async function beginPausedPromptSave(order, quantity) {
    await order.wait('mode', 'Editing');
    await order.field('quantity').fill(quantity);
    await order.click('personalize');
    await order.wait('mode', 'Unsaved changes');
    await order.click('save-order');
    await order.wait('mode', 'Saving');
    await order.field('complete-save').waitFor();
    await order.wait('submits', '0 / 0');
    assert.equal(await order.field('quantity').isDisabled(), true);
}

async function checkCleanCycle(order) {
    await order.wait('mode', 'Editing');
    await order.waitEditable();
    await order.click('personalize');
    await order.wait('mode', 'Preview');
    await order.click('cancel-layout');
    await order.wait('mode', 'Editing');
    await order.waitEditable();
}

async function replacedRecordIgnoresOldSave({ page, click }) {
    const first = screen(page, 'first');
    const second = screen(page, 'second');
    await first.waitEditable();
    await second.waitEditable();
    const initialQuantity = await first.field('quantity').inputValue();
    const initialCarrier = await first.field('carrier').inputValue();

    await first.root.getByText('Experiment controls', { exact: true }).click();
    await first.click('pause-save');
    await beginPausedPromptSave(first, '23');
    await click('replace-first');
    await first.root.locator('.inspector[data-record="2"]').waitFor();
    await click('replace-first');
    await first.root.locator('.inspector[data-record="1"]').waitFor();

    await first.click('complete-save');
    await first.field('complete-save').waitFor({ state: 'detached' });
    await first.wait('mode', 'Editing');
    await first.waitEditable();
    assert.equal(await first.field('entry-prompt').count(), 0);
    assert.equal(await first.field('quantity').inputValue(), initialQuantity);
    assert.equal(await first.field('model-quantity').innerText(), initialQuantity);
    assert.equal(await first.field('carrier').inputValue(), initialCarrier);
    assert.equal(await first.field('submits').innerText(), '0 / 0');

    await checkCleanCycle(first);
    assert.equal(await first.field('submits').innerText(), '0 / 0');
    assert.equal(await second.field('mode').innerText(), 'Editing');
    assert.equal(await second.field('submits').innerText(), '0 / 0');
}

async function disposedScreenIgnoresOldSave({ page, click }) {
    const first = screen(page, 'first');
    const second = screen(page, 'second');
    await first.waitEditable();
    await second.waitEditable();
    const initialQuantity = await first.field('quantity').inputValue();

    await first.root.getByText('Experiment controls', { exact: true }).click();
    await first.click('pause-save');
    await beginPausedPromptSave(first, '31');
    await second.click('personalize');
    await second.wait('mode', 'Preview');
    await click('toggle-first');
    await first.root.locator(orderFields).waitFor({ state: 'detached' });

    await click('toggle-first');
    await first.wait('mode', 'Editing');
    await first.waitEditable();
    assert.equal(await first.field('quantity').inputValue(), initialQuantity);
    assert.equal(await first.field('model-quantity').innerText(), initialQuantity);
    assert.equal(await first.field('complete-save').count(), 0);
    assert.equal(await first.field('submits').innerText(), '0 / 0');
    assert.equal(await second.field('mode').innerText(), 'Preview');
    assert.equal(await second.field('submits').innerText(), '0 / 0');
    await checkCleanCycle(first);
    assert.equal(await second.field('mode').innerText(), 'Preview');
    await second.click('cancel-layout');
    await second.wait('mode', 'Editing');
    await second.waitEditable();
}

async function duplicatePromptSaveContinuesOnce({ page, field, click, wait }) {
    await wait('resolutions', '1');
    await page.getByText('Experiment controls', { exact: true }).click();
    await click('pause-save');
    await field('quantity').fill('26');
    await field('quantity').press('Tab');
    await wait('model-quantity', '26');
    await click('personalize');
    await wait('mode', 'Unsaved changes');

    // Send both clicks before the server can render the disabled Save button.
    const disabled = await field('save-order').evaluate(button => {
        const beforeFirst = button.disabled;
        button.click();
        const beforeSecond = button.disabled;
        button.click();
        return [beforeFirst, beforeSecond];
    });
    assert.deepEqual(disabled, [false, false]);
    await wait('mode', 'Saving');
    await field('complete-save').waitFor();
    assert.equal(await field('submits').innerText(), '0 / 0');
    assert.equal(await field('quantity').isDisabled(), true);

    await click('complete-save');
    await wait('mode', 'Preview');
    await field('complete-save').waitFor({ state: 'detached' });
    assert.equal(await field('submits').innerText(), '1 / 0');
    assert.equal(await field('model-quantity').innerText(), '26');
    assert.equal(await field('entry-prompt').count(), 0);
    await click('cancel-layout');
    await wait('mode', 'Editing');
    await page.waitForFunction(orderFields => {
        const region = document.querySelector(orderFields);
        return region && !region.disabled && !region.inert;
    }, orderFields);
    assert.equal(await field('submits').innerText(), '1 / 0');
    assert.equal(await field('quantity').inputValue(), '26');
}

async function deferredLayoutsUseLatestRevision({ page, field, click, wait }) {
    await wait('resolutions', '1');
    await page.getByText('Experiment controls', { exact: true }).click();
    let deliveries = 0;
    const deliver = async id => {
        await click(id);
        await wait('external-deliveries', String(++deliveries));
    };
    const assertLayout = async (active, accepted, resolutions, deferred, submits) => {
        const state = await page.evaluate(() => {
            const text = id => document.getElementById(id)?.innerText ?? null;
            return {
                active: text('active'), accepted: text('accepted'), resolutions: text('resolutions'),
                deferred: text('deferred'), submits: text('submits')
            };
        });
        assert.deepEqual(state, {
            active, accepted, resolutions: String(resolutions), submits,
            deferred: deferred === null ? null :
                'The latest external layout (' + deferred + ') will take effect when editing and preview finish.'
        });
    };

    await field('carrier').fill('Keep this freight edit');
    await field('carrier').press('Tab');
    await wait('model-carrier', 'Keep this freight edit');
    await deliver('external-resize');
    await assertLayout('Default', 'Default', 1, 'Resized', '0 / 0');
    await deliver('external');
    await assertLayout('Default', 'Default', 1, 'Relocated', '0 / 0');
    await deliver('external-stale');
    await assertLayout('Default', 'Default', 1, 'Relocated', '0 / 0');
    await deliver('external-echo');
    await assertLayout('Default', 'Default', 1, 'Relocated', '0 / 0');

    await click('submit');
    await wait('resolutions', '2');
    await wait('mode', 'Editing');
    await assertLayout('Relocated', 'Relocated', 2, null, '1 / 0');
    assert.equal(await field('carrier').inputValue(), 'Keep this freight edit');

    await deliver('external-stale');
    await assertLayout('Relocated', 'Relocated', 2, null, '1 / 0');
    await deliver('external-echo');
    await assertLayout('Relocated', 'Relocated', 2, null, '1 / 0');

    await page.locator('[data-dataset="Combined"]').click();
    await wait('mode', 'Preview');
    await wait('resolutions', '3');
    await deliver('external-resize');
    await assertLayout('Combined', 'Relocated', 3, 'Resized', '1 / 0');
    await deliver('external-echo');
    await assertLayout('Combined', 'Relocated', 3, 'Resized', '1 / 0');
    await click('save-layout');
    await wait('resolutions', '4');
    await wait('mode', 'Editing');
    await assertLayout('Resized', 'Resized', 4, null, '1 / 0');

    await page.locator('[data-dataset="Combined"]').click();
    await wait('mode', 'Preview');
    await wait('resolutions', '5');
    await deliver('external');
    await assertLayout('Combined', 'Resized', 5, 'Relocated', '1 / 0');
    await deliver('external-stale');
    await assertLayout('Combined', 'Resized', 5, 'Relocated', '1 / 0');
    await click('cancel-layout');
    await wait('resolutions', '6');
    await wait('mode', 'Editing');
    await assertLayout('Relocated', 'Relocated', 6, null, '1 / 0');

    await deliver('external-resize');
    await wait('resolutions', '7');
    await wait('mode', 'Editing');
    await assertLayout('Resized', 'Resized', 7, null, '1 / 0');
}

async function replacedDirtyRecord({ page, click }) {
    const order = screen(page, 'first');
    await order.waitEditable();
    await order.field('carrier').fill('Never committed');
    await click('replace-first');
    await order.root.locator('.inspector[data-record="2"]').waitFor();
    await checkCleanCycle(order);
    assert.equal(await order.field('carrier').inputValue(), 'Nord Cargo');

    await order.root.getByText('Experiment controls', { exact: true }).click();
    await order.click('pause-save');
    await order.field('quantity').fill('11');
    await order.click('next-record');
    await order.wait('mode', 'Unsaved changes');
    await order.click('save-order');
    await order.wait('mode', 'Saving');
    await click('replace-first');
    await order.root.locator('.inspector[data-record="1"]').waitFor();
    await order.click('complete-save');
    await order.field('complete-save').waitFor({ state: 'detached' });
    await checkCleanCycle(order);
    assert.equal(await order.field('entry-prompt').count(), 0);
    assert.equal(await order.field('submits').innerText(), '0 / 0');
    assert.equal(await order.field('quantity').inputValue(), '7');
}

async function resetSavedLayout({ page }) {
    const order = screen(page, 'second');
    await order.waitEditable();
    await order.wait('accepted', 'Resized');
    await order.click('reset');
    await order.wait('mode', 'Preview');
    await order.wait('active', 'Default');
    await order.wait('accepted', 'Resized');
    await order.click('cancel-layout');
    await order.waitEditable();
    await order.wait('active', 'Resized');
    await order.click('reset');
    await order.wait('active', 'Default');
    await order.click('save-layout');
    await order.waitEditable();
    await order.wait('accepted', 'Default');
    assert.equal(await order.field('submits').innerText(), '0 / 0');
}

run([
    ['Reset uses application defaults even when the initial layout is saved', '/isolation', resetSavedLayout],
    ['Dirty and navigating records cannot carry a decision to a replacement', '/isolation', replacedDirtyRecord],
    ['Late save cannot resume after record replacement and return', '/isolation', replacedRecordIgnoresOldSave],
    ['Paused save disposal leaves the remounted and sibling screens independent', '/isolation', disposedScreenIgnoresOldSave],
    ['Two prompt save clicks submit and resume preview once', '/', duplicatePromptSaveContinuesOnce],
    ['Stale and echoed layouts cannot displace the latest deferred revision', '/', deferredLayoutsUseLatestRevision]
]);
