const assert = require('node:assert/strict');
const run = require('./business.cjs');

const note1 = 'checklist-note-1';
const note2 = 'checklist-note-2';
const quantity1 = 'checklist-quantity-1';
const due1 = 'checklist-due-1';

async function waitEditable(page, scope = '') {
    await page.waitForFunction(scope => {
        const region = document.querySelector(scope + ' fieldset.business');
        return region && !region.disabled && !region.inert;
    }, scope);
}

async function width(page, id, expected) {
    await page.waitForFunction(([id, expected]) => {
        const item = document.getElementById(id)?.closest('[data-item]');
        return item && Math.abs(item.getBoundingClientRect().width * 100 /
            item.parentElement.getBoundingClientRect().width - expected) < 0.1;
    }, [id, expected]);
}

async function expectNoPreview(field) {
    assert.equal(await field('cancel-layout').count(), 0);
    assert.equal(await field('save-layout').count(), 0);
}

async function parentConfirmsBeforePreview({ page, field, click, wait }) {
    await waitEditable(page);
    await width(page, note1, 50);
    await page.getByText('Experiment controls', { exact: true }).click();
    await click('checklist-pause-save');
    await click('checklist-fail-save');
    await field(note1).fill('Cartons inspected at receiving');
    await field(note1).press('Tab');
    await wait('checklist-staged', '1');
    await click('personalize');
    await field('entry-prompt').waitFor();
    await click('save-record');

    await field('checklist-complete-save').waitFor();
    await wait('checklist-attempts', '1');
    assert.equal(await field('checklist-batches').innerText(), '0');
    assert.equal(await field('checklist-saved-1').getAttribute('data-note'), 'Outer cartons intact');
    assert.equal(await field('checklist-save').isDisabled(), true);
    await expectNoPreview(field);
    await click('checklist-external');
    await field('deferred').waitFor();
    await width(page, note1, 50);

    await click('checklist-complete-save');
    await wait('checklist-status', 'The save was rejected. Your changes are still staged.');
    await field('entry-prompt').waitFor({ state: 'detached' });
    await waitEditable(page);
    await expectNoPreview(field);
    assert.equal(await field(note1).inputValue(), 'Cartons inspected at receiving');
    assert.equal(await field('checklist-staged').innerText(), '1');
    assert.equal(await field('checklist-batches').innerText(), '0');
    assert.equal(await field('checklist-saved-1').getAttribute('data-note'), 'Outer cartons intact');
    assert.equal(await field('deferred').isVisible(), true);
    await width(page, note1, 50);

    await click('checklist-fail-save');
    await click('personalize');
    await field('entry-prompt').waitFor();
    await click('save-record');
    await field('checklist-complete-save').waitFor();
    await wait('checklist-attempts', '2');
    assert.equal(await field('checklist-batches').innerText(), '0');
    await expectNoPreview(field);
    await click('checklist-complete-save');
    await field('cancel-layout').waitFor();
    await wait('checklist-batches', '1');
    await wait('checklist-staged', '0');
    assert.equal(await field('checklist-batch-size').innerText(), '1');
    assert.equal(await field('checklist-saved-1').getAttribute('data-note'), 'Cartons inspected at receiving');
    assert.equal(await field('entry-prompt').count(), 0);
    assert.equal(await field('deferred').isVisible(), true);
    await width(page, note1, 50);

    assert.equal(await field('checklist-save').isDisabled(), true);
    await field('checklist-save').evaluate(button => button.form.requestSubmit());
    await click('cancel-layout');
    await waitEditable(page);
    await field('deferred').waitFor({ state: 'detached' });
    await width(page, note1, 75);
    await expectNoPreview(field);
    assert.equal(await field('checklist-attempts').innerText(), '2');
    assert.equal(await field('checklist-batches').innerText(), '1');
    assert.equal(await field('checklist-dirty').innerText(), 'Clean');
}

async function invalidEditorsAndOptionalValues({ page, field, click, wait }) {
    await waitEditable(page);
    await click('checklist-done-2');
    await wait('checklist-staged', '1');
    await click('personalize');
    await click('save-record');
    await wait('checklist-status', 'Correct the highlighted items before saving.');
    await field('entry-prompt').waitFor({ state: 'detached' });
    await waitEditable(page);
    await page.getByText('Enter an inspection note before completing this item.', { exact: true }).waitFor();
    assert.equal(await field('checklist-done-2').isChecked(), true);
    assert.equal(await field('checklist-attempts').innerText(), '0');
    await expectNoPreview(field);

    await click('checklist-done-2');
    await field(quantity1).fill('-1');
    await field(quantity1).press('Tab');
    await click('personalize');
    await click('save-record');
    await page.getByText('Enter zero or more units.', { exact: true }).waitFor();
    await field('entry-prompt').waitFor({ state: 'detached' });
    await waitEditable(page);
    assert.equal(await field(quantity1).inputValue(), '-1');
    assert.equal(await field('checklist-attempts').innerText(), '0');

    await field(quantity1).focus();
    await page.keyboard.press('Control+a');
    await page.keyboard.type('-');
    assert.deepEqual(await field(quantity1).evaluate(input => [input.value, input.validity.badInput]), ['', true]);
    await click('personalize');
    await field('entry-prompt').waitFor();
    await click('save-record');
    await page.locator('[data-input-blocked]').waitFor();
    assert.equal(await field(quantity1).evaluate(input => input.validity.badInput), true);
    assert.equal(await field('checklist-attempts').innerText(), '0');
    await expectNoPreview(field);
    await click('discard');
    await wait('checklist-status', 'Checklist changes discarded.');
    await field('cancel-layout').waitFor();
    await wait('checklist-staged', '0');
    assert.equal(await field(quantity1).inputValue(), '12');
    assert.equal(await field(due1).inputValue(), '2026-12-21');
    assert.equal(await field('checklist-attempts').innerText(), '0');
    assert.equal(await field('checklist-batches').innerText(), '0');
    await click('cancel-layout');
    await waitEditable(page);

    await field(quantity1).fill('');
    await field(due1).fill('');
    await field(note2).fill('No follow-up required');
    await field(note2).press('Tab');
    await wait('checklist-staged', '2');
    await click('personalize');
    await click('save-record');
    await field('cancel-layout').waitFor();
    await wait('checklist-batches', '1');
    assert.equal(await field('checklist-attempts').innerText(), '1');
    assert.equal(await field('checklist-batch-size').innerText(), '2');
    assert.equal(await field('checklist-saved-1').getAttribute('data-quantity'), null);
    assert.equal(await field('checklist-saved-1').getAttribute('data-due'), null);
    assert.equal(await field('checklist-saved-2').getAttribute('data-note'), 'No follow-up required');
    assert.equal(await field(quantity1).inputValue(), '');
    assert.equal(await field(due1).inputValue(), '');
    await click('cancel-layout');
    await waitEditable(page);
    assert.equal(await field('checklist-staged').innerText(), '0');
}

async function widthAndOrdinaryBatch({ page, field, click, wait }) {
    await waitEditable(page);
    await field(note1).waitFor();
    const groups = await page.locator('form [data-group]').evaluateAll(groups => groups.map(group => [
        group.dataset.group,
        Array.from(group.querySelectorAll('[data-item]'), item =>
            [item.dataset.item, item.querySelector('input').id, item.dataset.width])
    ]));
    assert.deepEqual(groups, [1, 2].map(row => ['inspection-' + row,
        ['note', 'quantity', 'due', 'done'].map(name => {
            const id = 'checklist-' + name + '-' + row;
            return [id, id, '50'];
        })]));
    await width(page, note1, 50);
    await field(note1).fill('First batch packaging note');
    await click('checklist-save');
    await wait('checklist-batches', '1');
    assert.equal(await field('checklist-saved-1').getAttribute('data-note'), 'First batch packaging note');

    await click('personalize');
    await page.locator('[data-select-item="' + note1 + '"]').click();
    const panel = page.locator('.property-panel[data-field="' + note1 + '"]');
    await panel.waitFor();
    assert.equal(await panel.locator('[data-default="width"]').innerText(), '50%');
    const groupEditor = panel.locator('[data-edit="group"]');
    const otherGroups = await groupEditor.evaluate(select => select.disabled ? [] :
        Array.from(select.options).filter(option =>
            !option.disabled && option.value && option.value !== 'inspection-1').map(option => option.value));
    assert.deepEqual(otherGroups, []);
    const widthEditor = panel.locator('[data-edit="width"]');
    await widthEditor.fill('70');
    await widthEditor.press('Enter');
    await width(page, note1, 70);
    assert.equal(await panel.locator('[data-effective="width"]').innerText(), '70%');
    await width(page, note2, 50);
    await click('save-layout');
    await waitEditable(page);
    await width(page, note1, 70);
    await expectNoPreview(field);
    assert.equal(await field('checklist-attempts').innerText(), '1');

    await click('reset');
    await field('cancel-layout').waitFor();
    await width(page, note1, 50);
    await click('cancel-layout');
    await waitEditable(page);
    await width(page, note1, 70);

    await field(note2).fill('Second batch label note');
    await click('checklist-done-2');
    await click('checklist-save');
    await wait('checklist-batches', '2');
    assert.equal(await field('checklist-attempts').innerText(), '2');
    assert.equal(await field('checklist-batch-size').innerText(), '1');
    assert.equal(await field('checklist-staged').innerText(), '0');
    assert.equal(await field('checklist-saved-1').getAttribute('data-note'), 'First batch packaging note');
    assert.equal(await field('checklist-saved-2').getAttribute('data-note'), 'Second batch label note');
    assert.equal(await field('checklist-saved-2').getAttribute('data-done'), 'True');
    await width(page, note1, 70);
}

async function twoBusinessScreensAreIndependent({ page }) {
    const orderScope = '[data-owner="order"]';
    const checklistScope = '[data-owner="checklist"]';
    const order = id => page.locator(orderScope + ' #order-' + id);
    const checklist = id => page.locator(checklistScope + ' #' + id);
    const wait = (scope, id, text) => page.waitForFunction(([scope, id, text]) =>
        document.querySelector(scope + ' #' + id)?.innerText === text, [scope, id, text]);
    await waitEditable(page, orderScope);
    await waitEditable(page, checklistScope);
    await checklist(note1).fill('Independent checklist draft');
    await checklist('personalize').click();
    await checklist('entry-prompt').waitFor();
    assert.equal(await checklist('checklist-staged').innerText(), '0');
    await order('carrier').fill('Independent order draft');
    await order('personalize').click();
    await order('entry-prompt').waitFor();
    assert.equal(await order('model-carrier').innerText(), 'Nord Cargo');
    assert.equal(await checklist('entry-prompt').isVisible(), true);

    await checklist('stay').click();
    await checklist('entry-prompt').waitFor({ state: 'detached' });
    assert.equal(await checklist(note1).inputValue(), 'Independent checklist draft');
    assert.equal(await order('entry-prompt').isVisible(), true);
    await order('discard').click();
    await order('cancel-layout').waitFor();
    assert.equal(await order('carrier').inputValue(), 'Nord Cargo');
    await waitEditable(page, checklistScope);
    await checklist('checklist-save').click();
    await wait(checklistScope, 'checklist-batches', '1');
    assert.equal(await checklist('checklist-saved-1').getAttribute('data-note'), 'Independent checklist draft');
    assert.equal(await order('submits').innerText(), '0 / 0');
    assert.equal(await order('cancel-layout').isVisible(), true);

    await order('cancel-layout').click();
    await waitEditable(page, orderScope);
    await checklist('personalize').click();
    await checklist('cancel-layout').waitFor();
    await waitEditable(page, orderScope);
    await order('carrier').fill('Order saved during checklist preview');
    await order('submit').click();
    await wait(orderScope, 'order-submits', '1 / 0');
    assert.equal(await checklist('cancel-layout').isVisible(), true);
    assert.equal(await checklist('checklist-save').isDisabled(), true);
    assert.equal(await checklist('checklist-attempts').innerText(), '1');
    await checklist('cancel-layout').click();
    await waitEditable(page, checklistScope);
}

async function correctPartialNumber({ page, field, click, wait }) {
    await waitEditable(page);
    await field(quantity1).focus();
    await page.keyboard.press('Control+a');
    await page.keyboard.type('-');
    assert.equal(await field(quantity1).evaluate(input => input.validity.badInput), true);
    // Browser form validation can prevent native submit entirely. Exercise the
    // prompt's explicit save, where the guard must make the decision itself.
    await click('personalize');
    await click('save-record');
    await page.locator('[data-input-blocked]').waitFor();
    await click('stay');
    await field('entry-prompt').waitFor({ state: 'detached' });
    assert.equal(await field('checklist-attempts').innerText(), '0');
    assert.equal(await field('checklist-saved-1').getAttribute('data-quantity'), '12');
    await field(quantity1).focus();
    await page.keyboard.press('Control+a');
    await page.keyboard.press('Backspace');
    await field(quantity1).press('Tab');
    await wait('checklist-staged', '1');
    await click('checklist-save');
    await wait('checklist-batches', '1');
    assert.equal(await field('checklist-saved-1').getAttribute('data-quantity'), null);
    assert.equal(await field('checklist-attempts').innerText(), '1');
    await page.locator('[data-input-blocked]').waitFor({ state: 'detached' });
}

run([
    ['Partial numeric input requires a correction before a business save', '/checklist', correctPartialNumber],
    ['Parent batch rejection and confirmation gate checklist preview', '/checklist', parentConfirmsBeforePreview],
    ['Checklist validation, invalid input discard, and optional values', '/checklist', invalidEditorsAndOptionalValues],
    ['Checklist layout width and ordinary batches persist independently', '/checklist', widthAndOrdinaryBatch],
    ['Order and checklist prompts and previews coexist independently', '/paired', twoBusinessScreensAreIndependent]
]);
