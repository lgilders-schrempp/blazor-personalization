const assert = require('node:assert/strict');
const run = require('../EXP-004/business.cjs');

async function editable(page, scope = '') {
    await page.waitForFunction(scope => {
        const region = document.querySelector(scope + ' fieldset[data-sivas-record]');
        return region && !region.inert && !region.disabled && !document.querySelector(scope + ' [data-entry-blocked]');
    }, scope);
}

async function blocked(page, scope = '') {
    await page.locator(scope + ' [data-entry-blocked]').waitFor();
    assert.equal(await page.locator(scope + ' [id$="entry-prompt"]').count(), 0);
    assert.equal(await page.locator(scope + ' [id$="save-layout"]').count(), 0);
    assert.equal(await page.locator(scope + ' fieldset[data-sivas-record]').isDisabled(), false);
}

async function orderRequest({ page, field, click, wait }, trigger) {
    await editable(page);
    const input = field('quantity');
    await input.fill('34');
    if (trigger === 'shortcut') await input.press('Alt+2');
    else if (trigger === 'preset') await page.locator('[data-dataset="Resized"]').click();
    else await click(trigger);
    await blocked(page);
    assert.equal(await input.inputValue(), '34');
    assert.equal(await field('submits').innerText(), '0 / 0');
    assert.equal(await field('active').innerText(), 'Default');
    await click('submit');
    await wait('submits', '1 / 0');
    await editable(page);
    assert.equal(await field('mode').innerText(), 'Editing');
    assert.equal(await input.inputValue(), '34');
    await click('personalize');
    await wait('mode', 'Preview');
    await click('cancel-layout');
    await editable(page);
}

async function invalidDiscard({ page, field, click, wait }) {
    await editable(page);
    await field('quantity').focus();
    await page.keyboard.press('Control+a');
    await page.keyboard.type('-');
    await click('personalize');
    await blocked(page);
    assert.ok(await field('quantity').evaluate(input => input.validity.badInput));
    await click('restore');
    await wait('status', 'Changes discarded');
    await editable(page);
    assert.equal(await field('quantity').inputValue(), '7');
    assert.equal(await field('submits').innerText(), '0 / 0');
    assert.equal(await field('mode').innerText(), 'Editing');
    await click('personalize');
    await wait('mode', 'Preview');
}

async function pendingDelivery({ page, field, click, wait }) {
    await editable(page);
    await page.getByText('Experiment controls', { exact: true }).click();
    await field('reference').fill('Revised');
    await field('reference').press('Tab');
    await click('personalize');
    await blocked(page);
    await click('external');
    await click('external-resize');
    await wait('external-deliveries', '2');
    assert.equal(await field('active').innerText(), 'Default');
    await click('submit');
    await wait('active', 'Resized');
    await editable(page);
    assert.equal(await field('resolutions').innerText(), '2');
    assert.equal(await field('submits').innerText(), '1 / 0');
    assert.equal(await field('mode').innerText(), 'Editing');
}

async function checklist({ page, field, click, wait }, save) {
    await editable(page);
    const input = field('checklist-note-1');
    await input.fill('Draft on receiving');
    await input.press('Tab');
    await wait('checklist-staged', '1');
    await click('reset');
    await blocked(page);
    assert.equal(await field('batch-review').count(), 0);
    assert.equal(await field('checklist-attempts').innerText(), '0');
    assert.equal(await input.inputValue(), 'Draft on receiving');
    await click(save ? 'checklist-save' : 'checklist-discard');
    await wait('checklist-staged', '0');
    await editable(page);
    assert.equal(await field('checklist-batches').innerText(), save ? '1' : '0');
    assert.equal(await input.inputValue(), save ? 'Draft on receiving' : 'Outer cartons intact');
    assert.equal(await field('save-layout').count(), 0);
    await click('personalize');
    await field('save-layout').waitFor();
}

async function mixed({ page, field, click, wait }) {
    const order = '[data-owner="order"]';
    const batch = '[data-owner="checklist"]';
    await editable(page, order);
    await editable(page, batch);
    await field('order-quantity').fill('17');
    await click('order-personalize');
    await blocked(page, order);
    await field('checklist-note-1').fill('Recount');
    await click('personalize');
    await field('batch-review').waitFor();
    await click('order-submit');
    await wait('order-submits', '1 / 0');
    await editable(page, order);
    await click('order-personalize');
    await field('order-save-layout').waitFor();
    assert.equal(await field('batch-review').isVisible(), true);
    await click('review-discard');
    await field('save-layout').waitFor();
    await click('order-cancel-layout');
    await editable(page, order);
    assert.equal(await field('checklist-note-1').isDisabled(), true);
    assert.equal(await field('order-quantity').inputValue(), '17');
    await click('cancel-layout');
    await editable(page, batch);
    assert.equal(await field('checklist-note-1').inputValue(), 'Outer cartons intact');
    assert.equal(await field('checklist-attempts').innerText(), '0');
}

async function partialPrompt({ page, click, field, wait }, saving) {
    await editable(page);
    await field('quantity').fill('18');
    await field('quantity').press('Tab');
    await click('personalize');
    await field('entry-prompt').waitFor();
    assert.equal(await field(saving ? 'discard' : 'save-order').count(), 0);
    assert.equal(await field('stay').isVisible(), true);
    await click(saving ? 'save-order' : 'discard');
    await wait('mode', 'Preview');
    assert.equal(await field('quantity').inputValue(), saving ? '18' : '7');
    assert.equal(await field('submits').innerText(), saving ? '1 / 0' : '0 / 0');
}

async function retyped({ page, click, field, wait }) {
    await editable(page);
    await field('quantity').fill('88');
    await field('quantity').fill('7');
    await field('quantity').press('Tab');
    await click('personalize');
    await blocked(page);
    await wait('model-quantity', '7');
    assert.equal(await field('submits').innerText(), '0 / 0');
    await click('restore');
    await editable(page);
    await click('reset');
    await wait('mode', 'Preview');
}

run([
    ['Save-only prompt omits Discard', '/order/save-only', ctx => partialPrompt(ctx, true)],
    ['Discard-only prompt omits Save', '/order/discard-only', ctx => partialPrompt(ctx, false)],
    ['Retyping the original value still blocks entry', '/order/block', retyped],
    ...['personalize', 'reset', 'preset', 'shortcut'].map(trigger =>
        ['Order blocks ' + trigger + ' until independent save and fresh entry', '/order/block', ctx => orderRequest(ctx, trigger)]),
    ['Explicit restore discards a partial number without submitting', '/order/block', invalidDiscard],
    ['Only the latest external layout applies after independent save', '/order/block', pendingDelivery],
    ['Independent batch save clears the browser guard', '/checklist/block', ctx => checklist(ctx, true)],
    ['Independent batch restore clears the browser guard', '/checklist/block', ctx => checklist(ctx, false)],
    ['Block-only and custom forms coexist through separate previews', '/mixed', mixed]
]);
