const assert = require('node:assert/strict');

async function editing({ page, wait }) {
    await wait('mode', 'Editing');
    await page.waitForFunction(() => !document.querySelector('.business').inert &&
        !document.querySelector('.business').disabled);
}

async function GuardedEntry(ctx) {
    const { page, carrier, read, wait, click, controls, vendor } = ctx;
    await controls();
    await carrier.fill('Unsaved freight');
    await page.keyboard.press('Alt+5');
    await wait('mode', 'Unsaved changes');
    assert.equal(await page.locator('#reset').isDisabled(), true);
    assert.equal(await read('model-carrier'), 'Nord Cargo');
    assert.equal(await read('changes'), '0 / 0');
    await click('stay');
    await editing(ctx);
    assert.equal(await carrier.inputValue(), 'Unsaved freight');
    await page.keyboard.press('Tab');
    await wait('model-carrier', 'Unsaved freight');
    for (const id of ['reset', 'first', 'arrive', 'width-only', 'unreadable', 'unsupported', 'reapply', 'personalize']) {
        await click(id);
        await wait('mode', 'Unsaved changes');
        assert.equal(await read('active'), 'Default');
        assert.equal(await read('resolutions'), '1');
        await click('stay');
        await editing(ctx);
    }
    await page.locator('[data-dataset=Combined]').click();
    await wait('mode', 'Unsaved changes');
    await click('save-order');
    await wait('mode', 'Preview');
    await wait('active', 'Combined');
    assert.equal(await read('submits'), '1 / 0');
    assert.equal(await read('changes'), '0 / 1');
    if (vendor) assert.equal(await read('vendor-changes'), '1');
    await click('cancel-layout');
    await editing(ctx);
    await carrier.fill('Discard me');
    await page.keyboard.press('Alt+4');
    await wait('mode', 'Unsaved changes');
    await click('discard');
    await wait('mode', 'Preview');
    await wait('active', 'Relocated');
    assert.equal(await carrier.inputValue(), 'Unsaved freight');
    assert.equal(await read('submits'), '1 / 0');
}

async function InvalidEntry(ctx) {
    const { page, quantity, messages, wait, click, read } = ctx;
    await quantity.focus();
    await page.keyboard.press('Control+a');
    await page.keyboard.type('-');
    await page.keyboard.press('Alt+4');
    await wait('mode', 'Unsaved changes');
    assert.equal(await read('model-quantity'), '7');
    assert.equal(await read('active'), 'Default');
    await click('stay');
    await editing(ctx);
    await page.keyboard.type('2');
    await page.keyboard.press('Tab');
    await wait('model-quantity', '-2');
    await messages.first().waitFor();
    await quantity.fill('1.5');
    await page.keyboard.press('Tab');
    await messages.first().waitFor();
    await click('personalize');
    await wait('mode', 'Unsaved changes');
    await click('save-order');
    await wait('submits', '0 / 1');
    await editing(ctx);
    assert.equal(await quantity.inputValue(), '1.5');
    assert.equal(await read('active'), 'Default');
    await quantity.fill('12');
    await page.keyboard.press('Alt+4');
    await wait('mode', 'Unsaved changes');
    await click('save-order');
    await wait('mode', 'Preview');
    await wait('active', 'Relocated');
    assert.equal(await read('model-quantity'), '12');
    assert.equal(await read('submits'), '1 / 1');
    assert.equal(await messages.count(), 0);
}

async function PreviewBarrier(ctx) {
    const { page, quantity, carrier, wait, read, click, apply, controls, group, vendor, messages } = ctx;
    await click('personalize');
    await wait('mode', 'Preview');
    await apply('Combined');
    assert.equal(await read('accepted'), 'Default');
    assert.ok(await page.locator('form [data-item] input, form button').evaluateAll(nodes =>
        nodes.length === 8 && nodes.every(n => n.matches(':disabled'))));
    await quantity.focus();
    await page.keyboard.type('45');
    await page.keyboard.insertText('Freight');
    await page.keyboard.press('Enter');
    // A vendor can dispatch change programmatically even on a disabled control.
    for (const editor of [quantity, carrier]) {
        await editor.evaluate(input => {
            const original = input.value;
            input.value = '21';
            input.dispatchEvent(new Event('input', { bubbles: true }));
            input.dispatchEvent(new Event('change', { bubbles: true }));
            input.value = original;
        });
    }
    await page.locator('form').evaluate(form => form.requestSubmit());
    await controls();
    await click('readonly');
    await page.waitForFunction(() => document.getElementById('quantity').readOnly);
    await click('revoke');
    await quantity.waitFor({ state: 'detached' });
    await click('cancel-layout');
    await editing(ctx);
    assert.equal(await read('active'), 'Default');
    assert.equal(await quantity.count(), 0);
    assert.equal(await carrier.isEditable(), false);
    await click('revoke');
    await quantity.waitFor();
    await click('readonly');
    await page.waitForFunction(() => !document.getElementById('quantity').readOnly);
    assert.equal(await read('changes'), '0 / 0');
    assert.equal(await read('submits'), '0 / 0');
    assert.equal(await quantity.inputValue(), '7');
    assert.equal(await carrier.inputValue(), 'Nord Cargo');
    if (vendor) assert.equal(await read('vendor-changes'), '0');
    await apply('Combined');
    await click('save-layout');
    await editing(ctx);
    await group('quantity', 'shipping');
    await quantity.fill('1.5');
    await page.keyboard.press('Tab');
    await messages.first().waitFor();
    assert.equal(await page.locator('[data-group=shipping] .validation-message').count(), 1);
    await quantity.fill('11');
    await carrier.fill('After preview');
    await click('submit');
    await wait('submits', '1 / 0');
    assert.equal(await read('changes'), '1 / 1');
    if (vendor) assert.equal(await read('vendor-changes'), '1');
    assert.equal(await messages.count(), 0);
}

async function FixtureGuard(ctx) {
    const { page, click, controls, wait, quantity, messages, read } = ctx;
    await controls();
    await quantity.fill('1.5');
    await page.keyboard.press('Tab');
    await messages.waitFor();
    await click('parent');
    await wait('status', 'Finish editing the order before changing the example.');
    assert.equal(await page.isChecked('#parent'), false);
    assert.equal(await quantity.inputValue(), '1.5');
    assert.equal(await read('resolutions'), '1');
    await click('personalize');
    await wait('mode', 'Unsaved changes');
    await click('discard');
    await wait('mode', 'Preview');
    await quantity.waitFor();
    assert.equal(await quantity.inputValue(), '7');
    assert.equal(await messages.count(), 0);
    assert.equal(await read('submits'), '0 / 0');
}

async function ResetPreview(ctx) {
    const { click, wait, read, apply, order, width } = ctx;
    const initial = await order();
    await apply('Combined');
    const chosen = await order();
    await click('save-layout');
    await editing(ctx);
    for (const exit of ['cancel-layout', 'save-layout']) {
        await apply('Reordered');
        await click('reset');
        await wait('active', 'Default');
        await click('reset');
        await width('quantity', 75);
        assert.equal(await order(), initial);
        assert.equal(await read('accepted'), 'Combined');
        await click(exit);
        await editing(ctx);
        assert.equal(await order(), exit === 'cancel-layout' ? chosen : initial);
        assert.equal(await read('accepted'), exit === 'cancel-layout' ? 'Combined' : 'Default');
        assert.equal(await read('model-quantity'), '7');
        assert.equal(await read('submits'), '0 / 0');
    }
}

// Receiving does not schedule an automatic retry. Record Save, layout Save and Cancel
// have independent effects, and only an explicit application request delivers the snapshot.
async function ExplicitDelivery(ctx) {
    const { page, click, wait, read, controls, apply, carrier, group } = ctx;
    await controls();
    await carrier.fill('Changed');
    await click('external');
    await wait('incoming', 'Relocated');
    await click('apply-incoming');
    await wait('status', 'Layout unchanged');
    assert.equal(await read('active'), 'Default');
    assert.equal(await carrier.inputValue(), 'Changed');
    await click('submit');
    await wait('submits', '1 / 0');
    await editing(ctx);
    assert.equal(await read('active'), 'Default');
    assert.equal(await read('resolutions'), '1');
    await click('apply-incoming');
    await wait('active', 'Relocated');
    await editing(ctx);
    await wait('resolutions', 2);
    await group('quantity', 'shipping');
    await apply('Resized');
    await click('external-resize');
    await wait('incoming', 'Resized');
    await click('external');
    await wait('incoming', 'Relocated');
    await click('apply-incoming');
    await wait('status', 'Layout unchanged');
    assert.equal(await read('active'), 'Resized');
    await click('save-layout');
    await editing(ctx);
    assert.equal(await read('accepted'), 'Resized');
    assert.equal(await read('resolutions'), '3');
    await apply('Combined');
    await click('cancel-layout');
    await editing(ctx);
    assert.equal(await read('active'), 'Resized');
    assert.equal(await read('incoming'), 'Relocated');
    await click('apply-incoming');
    await wait('active', 'Relocated');
    await editing(ctx);
    await group('quantity', 'shipping');
    assert.equal(await read('submits'), '1 / 0');
    assert.equal(await read('resolutions'), '6');
    assert.equal(await read('notifications'), '6 / 6');
}

// Receive a snapshot while the host is awaiting the clean-record check in the browser.
async function ReceiveDuringChange({ page, controls, read, group, wait, click }) {
    await controls();
    const receive = (action, incoming) => page.evaluate(([action, incoming]) => {
        document.getElementById(action).click();
        document.getElementById(incoming).click();
    }, [action, incoming]);

    const settled = async (incoming, count) => {
        await wait('incoming', incoming);
        await editing({ page, wait });
        assert.equal(await read('active'), 'Default');
        assert.equal(await read('accepted'), 'Default');
        assert.equal(await read('resolutions'), String(count));
        assert.equal(await read('notifications'), count + ' / ' + count);
        assert.equal(await read('submits'), '0 / 0');
    };

    await receive('next-record', 'external');
    await page.locator('.inspector[data-record="2"][data-ready="1"]').waitFor();
    await settled('Relocated', 1);
    await group('quantity', 'details');
    assert.equal(await read('model-quantity'), '9');

    await receive('reverse', 'external-resize');
    await wait('resolutions', 2);
    await settled('Resized', 2);
    await click('apply-incoming');
    await wait('active', 'Resized');
    await wait('notifications', '3 / 3');
    await group('quantity', 'details');
    assert.equal(await read('model-quantity'), '9');
}

async function KeyboardPreview(ctx) {
    const { page, wait, click, read, quantity, controls } = ctx;
    await quantity.focus();
    await page.keyboard.press('Alt+2');
    await wait('active', 'Resized');
    await page.waitForFunction(() => document.activeElement.matches('nav.datasets'));
    await page.keyboard.press('Alt+5');
    await wait('active', 'Combined');
    await click('cancel-layout');
    await editing(ctx);
    await controls();
    await click('external-resize');
    await wait('incoming', 'Resized');
    assert.equal(await read('active'), 'Default');
    await click('apply-incoming');
    await wait('active', 'Resized');
    await wait('resolutions', 5);
    assert.equal(await read('mode'), 'Editing');
    assert.equal(await read('accepted'), 'Resized');
    assert.equal(await quantity.isEditable(), true);
}

async function SaveBoundary(ctx) {
    const { page, click, wait, read, quantity, controls } = ctx;
    await controls();
    await click('fail-save');
    await quantity.fill('15');
    await click('personalize');
    await wait('mode', 'Unsaved changes');
    await click('save-order');
    await wait('status', 'Save failed. Your changes are still here.');
    await editing(ctx);
    assert.equal(await quantity.inputValue(), '15');
    assert.equal(await read('active'), 'Default');
    await click('fail-save');
    await click('pause-save');
    await click('submit');
    await wait('mode', 'Saving');
    await click('external');
    await wait('incoming', 'Relocated');
    await page.locator('[data-dataset=Combined]').click();
    assert.equal(await page.locator('#reset').isDisabled(), true);
    // The enabled Default preset still sends a competing request to the guard.
    await page.locator('[data-dataset=Default]').click();
    assert.equal(await read('active'), 'Default');
    assert.equal(await read('submits'), '0 / 0');
    assert.ok(await quantity.isDisabled());
    await click('complete-save');
    await wait('submits', '1 / 0');
    await editing(ctx);
    assert.equal(await read('active'), 'Default');
    assert.equal(await read('resolutions'), '1');
    await click('apply-incoming');
    await wait('active', 'Relocated');
    await editing(ctx);
    assert.equal(await read('submits'), '1 / 0');
    assert.equal(await read('resolutions'), '2');
    assert.equal(await read('model-quantity'), '15');
}

module.exports = [GuardedEntry, InvalidEntry, FixtureGuard, PreviewBarrier, ResetPreview, ExplicitDelivery, ReceiveDuringChange, KeyboardPreview, SaveBoundary];
