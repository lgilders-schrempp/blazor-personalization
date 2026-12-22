const assert = require('node:assert/strict');

const panelSelector = id => '.property-panel[data-field="' + id + '"]';
const panel = (page, id) => page.locator(panelSelector(id));
const edit = (page, id, key) => panel(page, id).locator('[data-edit="' + key + '"]');
const reset = (page, id, key) => panel(page, id).locator('[data-reset="' + key + '"]');

async function choose(page, id) {
    await page.locator('button[data-select-item="' + id + '"]').click();
    await panel(page, id).waitFor();
}

async function panelValue(page, id, state, key, expected) {
    const selector = panelSelector(id) + ' [data-' + state + '="' + key + '"]';
    await page.waitForFunction(([selector, expected]) =>
        document.querySelector(selector)?.textContent.trim() === expected, [selector, expected]);
}

async function changed({ read, wait }, change) {
    const count = Number(await read('resolutions')) + 1;
    await change();
    await wait('resolutions', count);
    await wait('notifications', count + ' / ' + count);
    return count;
}

async function enterWidth(page, id, value, key) {
    const input = edit(page, id, 'width');
    await input.fill(String(value));
    await input.press(key);
}

async function businessUnchanged({ read, quantity, carrier }) {
    assert.equal(await quantity.inputValue(), '7');
    assert.equal(await carrier.inputValue(), 'Nord Cargo');
    assert.equal(await read('model-quantity'), '7');
    assert.equal(await read('model-carrier'), 'Nord Cargo');
    assert.equal(await read('changes'), '0 / 0');
    assert.equal(await read('submits'), '0 / 0');
}

async function PanelWidth(ctx) {
    const { page, click, wait, read, width, controls, order } = ctx;
    await controls();
    await click('personalize');
    await wait('mode', 'Preview');
    const originalOrder = await order();
    const sourceJson = page.locator('.inspector details pre');
    const originalSource = await sourceJson.textContent();
    await choose(page, 'quantity');
    await panelValue(page, 'quantity', 'default', 'width', '75%');
    await panelValue(page, 'quantity', 'effective', 'width', '75%');

    const firstEdit = await changed(ctx, () => enterWidth(page, 'quantity', 40, 'Enter'));
    await wait('active', 'Custom');
    assert.equal(await read('accepted'), 'Default');
    await panelValue(page, 'quantity', 'requested', 'width', '40%');
    await panelValue(page, 'quantity', 'effective', 'width', '40%');
    await width('quantity', 40);
    assert.equal(await sourceJson.textContent(), originalSource);

    await enterWidth(page, 'quantity', 101, 'Enter');
    const alert = panel(page, 'quantity').getByRole('alert');
    await alert.waitFor();
    assert.ok((await alert.innerText()).trim(), 'Invalid widths have an explanation');
    await panelValue(page, 'quantity', 'requested', 'width', '40%');
    await panelValue(page, 'quantity', 'effective', 'width', '40%');
    await width('quantity', 40);
    assert.equal(await read('resolutions'), String(firstEdit));
    assert.equal(await read('notifications'), firstEdit + ' / ' + firstEdit);
    assert.equal(await order(), originalOrder);

    await changed(ctx, () => enterWidth(page, 'quantity', 55, 'Tab'));
    await alert.waitFor({ state: 'hidden' });
    await panelValue(page, 'quantity', 'effective', 'width', '55%');
    await width('quantity', 55);
    await choose(page, 'carrier');
    await panelValue(page, 'carrier', 'default', 'width', '50%');
    await panelValue(page, 'carrier', 'effective', 'width', '50%');
    await choose(page, 'reference');
    await panelValue(page, 'reference', 'default', 'width', 'Auto');
    await panelValue(page, 'reference', 'effective', 'width', 'Auto');
    await changed(ctx, () => enterWidth(page, 'reference', 35, 'Enter'));
    await panelValue(page, 'reference', 'effective', 'width', '35%');
    await width('reference', 35);
    const beforeReapply = await changed(ctx, () => reset(page, 'reference', 'width').click());
    await panelValue(page, 'reference', 'effective', 'width', 'Auto');
    assert.equal(await page.locator('form [data-item=reference]').getAttribute('data-width'), null);

    // Reapply must use the live requests even though the original source still says Default.
    await click('reapply');
    await choose(page, 'quantity');
    await panelValue(page, 'quantity', 'requested', 'width', '55%');
    await panelValue(page, 'quantity', 'effective', 'width', '55%');
    await width('quantity', 55);
    assert.equal(await read('resolutions'), String(beforeReapply));
    assert.equal(await sourceJson.textContent(), originalSource);
    assert.equal(await order(), originalOrder);

    await click('save-layout');
    await wait('mode', 'Editing');
    await wait('accepted', 'Custom');
    await width('quantity', 55);
    await click('personalize');
    await wait('mode', 'Preview');
    await choose(page, 'quantity');
    await changed(ctx, () => reset(page, 'quantity', 'width').click());
    await panelValue(page, 'quantity', 'effective', 'width', '75%');
    await width('quantity', 75);
    await click('cancel-layout');
    await wait('mode', 'Editing');
    await wait('active', 'Custom');
    await width('quantity', 55);
    await panel(page, 'quantity').waitFor({ state: 'detached' });
    await businessUnchanged(ctx);
}

async function members(page, group) {
    return await page.locator('form [data-group="' + group + '"] [data-item]').evaluateAll(items =>
        items.map(item => item.dataset.item).join(' '));
}

async function optionBlocked(select, value) {
    return await select.evaluate((element, value) => {
        const option = [...element.options].find(option => option.value === value);
        return element.disabled || !option || option.disabled;
    }, value);
}

async function PanelPlacement(ctx) {
    const { page, click, wait, codes, controls, order, group, width } = ctx;
    await controls();
    await click('personalize');
    await wait('mode', 'Preview');

    await choose(page, 'reference');
    await changed(ctx, () => edit(page, 'reference', 'position').selectOption('2'));
    assert.equal(await order(), 'customerName reference quantity deliveryDate | carrier tracking | costCenter');
    await choose(page, 'deliveryDate');
    await changed(ctx, () => edit(page, 'deliveryDate', 'position').selectOption('2'));
    assert.equal(await order(), 'customerName deliveryDate reference quantity | carrier tracking | costCenter');
    assert.equal(await codes(), '', 'The second request must not collide with the first');

    await choose(page, 'quantity');
    await changed(ctx, () => enterWidth(page, 'quantity', 60, 'Enter'));
    await changed(ctx, () => edit(page, 'quantity', 'position').selectOption('1'));
    assert.equal(await members(page, 'details'), 'quantity customerName deliveryDate reference');

    // Changing groups discards the old slot and retains the independent width request.
    await changed(ctx, () => edit(page, 'quantity', 'group').selectOption('shipping'));
    await group('quantity', 'shipping');
    assert.equal(await order(), 'customerName deliveryDate reference | carrier tracking quantity | costCenter');
    await panelValue(page, 'quantity', 'requested', 'width', '60%');
    await panelValue(page, 'quantity', 'effective', 'width', '50%');
    await width('quantity', 50);

    const shippingPosition = edit(page, 'quantity', 'position');
    assert.ok(await optionBlocked(shippingPosition, '2'), 'Tracking keeps its second slot');
    await changed(ctx, () => shippingPosition.selectOption('1'));
    assert.equal(await members(page, 'shipping'), 'quantity tracking carrier');
    await changed(ctx, () => reset(page, 'quantity', 'position').click());
    assert.equal(await members(page, 'shipping'), 'carrier tracking quantity');
    await panelValue(page, 'quantity', 'requested', 'width', '60%');
    await panelValue(page, 'quantity', 'effective', 'width', '50%');

    await choose(page, 'tracking');
    for (const property of ['width', 'position']) {
        assert.ok(await edit(page, 'tracking', property).isDisabled(), 'Tracking cannot edit ' + property);
        assert.ok((await panel(page, 'tracking').locator('[data-reason="' + property + '"]').innerText()).trim());
    }

    await changed(ctx, () => click('empty-group'));
    await page.locator('form [data-group=extra]').waitFor();
    assert.equal(await members(page, 'extra'), '');
    await choose(page, 'quantity');
    await changed(ctx, () => edit(page, 'quantity', 'group').selectOption('extra'));
    await group('quantity', 'extra');
    assert.equal(await members(page, 'extra'), 'quantity');
    assert.equal(await members(page, 'shipping'), 'carrier tracking');
    assert.equal(await members(page, 'details'), 'customerName deliveryDate reference');
    assert.equal(await members(page, 'billing'), 'costCenter');
    await panelValue(page, 'quantity', 'requested', 'width', '60%');
    await panelValue(page, 'quantity', 'effective', 'width', '60%');
    assert.equal(await codes(), '');

    await changed(ctx, () => reset(page, 'quantity', 'group').click());
    await group('quantity', 'details');
    assert.equal(await members(page, 'extra'), '');
    assert.equal(await members(page, 'details').then(items => items.replace(/\bquantity\b\s*/, '')),
        'customerName deliveryDate reference');
    assert.equal(await members(page, 'shipping'), 'carrier tracking');
    await panelValue(page, 'quantity', 'effective', 'width', '60%');
    await businessUnchanged(ctx);
}

async function PanelResetAndRestrictions(ctx) {
    const { page, controls, apply, order, group, width, click, quantity } = ctx;
    await controls();
    await apply('Combined');
    await choose(page, 'quantity');
    const combined = 'deliveryDate carrier customerName reference | quantity tracking | costCenter';
    assert.equal(await order(), combined);
    await panelValue(page, 'quantity', 'requested', 'width', '40%');
    await changed(ctx, () => reset(page, 'quantity', 'width').click());
    assert.equal(await order(), combined);
    await group('quantity', 'shipping');
    await panelValue(page, 'quantity', 'default', 'width', '75%');
    await panelValue(page, 'quantity', 'effective', 'width', '50%');
    await width('quantity', 50);

    await changed(ctx, () => reset(page, 'quantity', 'field').click());
    await group('quantity', 'details');
    await panelValue(page, 'quantity', 'effective', 'width', '75%');
    await width('quantity', 75);
    await width('customerName', 50);
    assert.equal(await order(), 'deliveryDate carrier customerName quantity reference | tracking | costCenter');

    await changed(ctx, () => click('deny'));
    const destinations = edit(page, 'quantity', 'group');
    assert.ok(await optionBlocked(destinations, 'shipping'), 'Shipping refuses incoming fields');
    const shipping = destinations.locator('option[value=shipping]');
    const reason = await shipping.count()
        ? await shipping.getAttribute('title')
        : await panel(page, 'quantity').locator('[data-reason=group]').innerText();
    assert.ok(reason?.trim(), 'The panel explains the destination veto');
    await changed(ctx, () => enterWidth(page, 'quantity', 65, 'Enter'));
    await panelValue(page, 'quantity', 'requested', 'width', '65%');
    await width('quantity', 65);

    // Revoke access without a blur, leaving an uncommitted value in the detached panel.
    await edit(page, 'quantity', 'width').fill('35');
    await changed(ctx, () => page.locator('#revoke').evaluate(box => box.click()));
    await panel(page, 'quantity').waitFor({ state: 'detached' });
    await quantity.waitFor({ state: 'detached' });
    await changed(ctx, () => click('revoke'));
    await quantity.waitFor();
    assert.equal(await panel(page, 'quantity').count(), 0, 'Regrant does not recreate a stale selection');
    await choose(page, 'quantity');
    await panelValue(page, 'quantity', 'requested', 'width', '65%');
    await panelValue(page, 'quantity', 'effective', 'width', '65%');
    await width('quantity', 65);
    assert.equal(await order(), 'deliveryDate carrier customerName quantity reference | tracking | costCenter');
    await businessUnchanged(ctx);
}

module.exports = [PanelWidth, PanelPlacement, PanelResetAndRestrictions];
