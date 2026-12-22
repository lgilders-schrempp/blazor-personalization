const assert = require('node:assert/strict');

const defaultOrder = 'customerName quantity deliveryDate reference | carrier tracking | costCenter';
const item = (page, id) => page.locator('form .sivas-item[data-item="' + id + '"]');
const outlet = (page, id) => page.locator('form .sivas-group[data-group="' + id + '"]');
const handle = (page, id) => page.locator('button[data-move-item="' + id + '"]');
const panel = (page, id) => page.locator('.property-panel[data-field="' + id + '"]');
const insertion = page => page.locator('.selection-layer [data-insertion]');
const feedback = page => page.locator('.selection-layer [data-feedback]');

async function preview({ page, click, wait }) {
    await click('personalize');
    await wait('mode', 'Preview');
    await handle(page, 'quantity').waitFor();
}

async function begin(page, id) {
    const body = handle(page, id);
    await body.scrollIntoViewIfNeeded();
    const box = await body.boundingBox();
    assert.ok(box, id + ' is draggable');
    const x = box.x + box.width / 2;
    const y = box.y + box.height / 2;
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + 6, y);
    await page.waitForFunction(id => document.querySelector('.property-panel[data-field="' + id + '"] fieldset')
        ?.disabled === true, id);
}

async function hover(page, locator, fraction = 0.5) {
    const box = await locator.boundingBox();
    assert.ok(box, 'The destination is visible');
    await page.mouse.move(box.x + box.width * fraction, box.y + box.height / 2);
}

async function showTarget(page, id, order, width) {
    await outlet(page, id).and(page.locator('.is-allowed-target')).waitFor();
    await feedback(page).waitFor();
    await page.waitForFunction(expected =>
        document.querySelector('.selection-layer [data-feedback]')?.textContent.trim() === expected,
        'Position ' + order + ' · ' + width + '%');
}

async function settled(page, id) {
    await insertion(page).waitFor({ state: 'hidden' });
    await feedback(page).waitFor({ state: 'hidden' });
    await page.waitForFunction(id => document.querySelector('.property-panel[data-field="' + id + '"] fieldset')
        ?.disabled === false, id);
    assert.equal(await page.locator('form .is-allowed-target, form .is-denied-target').count(), 0);
}

async function changed({ read, wait }, change) {
    const next = Number(await read('resolutions')) + 1;
    await change();
    await wait('resolutions', next);
    await wait('notifications', next + ' / ' + next);
    return next;
}

async function documentRequests(page) {
    const json = JSON.parse(await page.locator('#generated-json').inputValue());
    assert.equal(json.version, 1);
    return json.components;
}

async function drop(ctx, id, destination) {
    await changed(ctx, () => ctx.page.mouse.up());
    await ctx.group(id, destination);
    await settled(ctx.page, id);
    assert.equal(await item(ctx.page, id).count(), 1);
    assert.equal(await ctx.page.locator('button[data-select-item="' + id + '"]').getAttribute('aria-pressed'), 'true');
    await outlet(ctx.page, destination).and(ctx.page.locator('.is-selected-group')).waitFor();
}

async function moveToHeader(ctx, id, destination, order, width) {
    await begin(ctx.page, id);
    await hover(ctx.page, outlet(ctx.page, destination).locator('h2'));
    await showTarget(ctx.page, destination, order, width);
    await drop(ctx, id, destination);
}

async function deniedDrop(ctx, target) {
    const { page, read, group } = ctx;
    const before = await read('resolutions');
    const requests = await documentRequests(page);
    await begin(page, 'quantity');
    const denied = outlet(page, target).and(page.locator('.is-denied-target'));
    await denied.waitFor();
    await hover(page, denied.locator('h2'));
    await page.mouse.up();
    await settled(page, 'quantity');
    await group('quantity', 'details');
    assert.equal(await item(page, 'quantity').count(), 1);
    assert.equal(await read('resolutions'), before);
    assert.equal(await read('notifications'), before + ' / ' + before);
    assert.deepEqual(await documentRequests(page), requests);
}

async function MovePastFixedField(ctx) {
    const { page, order, width } = ctx;
    await preview(ctx);
    await begin(page, 'quantity');

    // Carrier accepts an insertion before it. Its trailing edge skips fixed Tracking.
    const carrier = item(page, 'carrier');
    await hover(page, carrier, 0.15);
    await showTarget(page, 'shipping', 1, 50);
    const before = await insertion(page).boundingBox();
    assert.ok(Math.abs(before.x + before.width / 2 - (await carrier.boundingBox()).x) < 1);

    await hover(page, carrier, 0.85);
    await showTarget(page, 'shipping', 3, 50);
    const marker = await insertion(page).boundingBox();
    const fixed = await item(page, 'tracking').boundingBox();
    assert.ok(Math.abs(marker.x + marker.width / 2 - (fixed.x + fixed.width)) < 1,
        'Position 3 must be marked after Tracking');
    assert.ok(Math.abs(marker.y - fixed.y) < 1);
    assert.ok(Math.abs(marker.height - fixed.height) < 1);
    await drop(ctx, 'quantity', 'shipping');
    assert.equal(await order(), 'customerName deliveryDate reference | carrier tracking quantity | costCenter');
    await width('quantity', 50);
}

async function MoveRoundTrip(ctx) {
    const { page, click, read, wait, order, group, carrier, quantity, width, messages, vendor } = ctx;
    await page.setViewportSize({ width: 820, height: 980 });
    await preview(ctx);

    await begin(page, 'quantity');
    await hover(page, outlet(page, 'shipping').locator('h2'));
    await showTarget(page, 'shipping', 3, 50);
    assert.equal(await order(), defaultOrder);
    await group('quantity', 'details');
    await width('quantity', 75);
    await drop(ctx, 'quantity', 'shipping');
    assert.equal(await order(), 'customerName deliveryDate reference | carrier tracking quantity | costCenter');
    await width('quantity', 50);
    assert.deepEqual(await documentRequests(page), { quantity: { container: 'shipping' } });

    await moveToHeader(ctx, 'quantity', 'details', 2, 75);
    await width('quantity', 75);
    assert.equal(await order(), defaultOrder);
    assert.deepEqual(await documentRequests(page), {});

    const quantityPanel = panel(page, 'quantity');
    await changed(ctx, () => quantityPanel.locator('[data-edit=group]').selectOption('shipping'));
    await group('quantity', 'shipping');
    await width('quantity', 50);
    assert.deepEqual(await documentRequests(page), { quantity: { container: 'shipping' } });
    await changed(ctx, () => quantityPanel.locator('[data-reset=group]').click());
    await group('quantity', 'details');

    await begin(page, 'carrier');
    await hover(page, item(page, 'quantity'), 0.18);
    await showTarget(page, 'details', 2, 50);
    await insertion(page).waitFor();
    await group('carrier', 'shipping');
    await drop(ctx, 'carrier', 'details');
    assert.equal(await order(), 'customerName carrier quantity deliveryDate reference | tracking | costCenter');
    assert.equal(await carrier.inputValue(), 'Nord Cargo');
    await moveToHeader(ctx, 'quantity', 'shipping', 1, 50);
    assert.equal(await order(), 'customerName carrier deliveryDate reference | quantity tracking | costCenter');
    const requests = { carrier: { container: 'details', order: 2 }, quantity: { container: 'shipping' } };
    assert.deepEqual(await documentRequests(page), requests);

    await click('save-layout');
    await wait('mode', 'Editing');
    await wait('accepted', 'Custom');
    await page.waitForFunction(() => {
        const fields = document.querySelector('fieldset[aria-label="Order fields"]');
        return !fields.inert && !fields.disabled;
    });
    assert.equal(await page.locator('button[data-move-item]').count(), 0);
    for (const [id, label, destination] of [['quantity', 'Quantity', 'shipping'], ['carrier', 'Carrier', 'details']]) {
        const wrapper = outlet(page, destination).locator('[data-item="' + id + '"]');
        assert.equal(await wrapper.locator('label').innerText(), label);
        assert.ok(await wrapper.evaluate(el => el.querySelector('label').control === el.querySelector('input')));
        assert.equal(await wrapper.locator('input').count(), 1);
    }
    assert.equal(await outlet(page, 'shipping').locator('#unit').innerText(), 'Whole units');
    assert.equal(await quantity.getAttribute('aria-describedby'), 'unit');

    await quantity.fill('1.5');
    await quantity.press('Tab');
    await messages.waitFor();
    assert.equal(await outlet(page, 'shipping').locator('[data-item=quantity] .validation-message').count(), 1);
    assert.equal(await messages.count(), 1);
    assert.equal(await read('model-quantity'), '7');
    await click('submit');
    await wait('submits', '0 / 1');

    await quantity.fill('11');
    await quantity.press('Tab');
    await wait('model-quantity', 11);
    await messages.waitFor({ state: 'detached' });
    await carrier.fill('Moved freight');
    await carrier.press('Tab');
    await wait('model-carrier', 'Moved freight');
    await click('submit');
    await wait('submits', '1 / 1');
    assert.equal(await read('changes'), '1 / 1');
    if (vendor) assert.equal(await read('vendor-changes'), '1');
    assert.deepEqual(await documentRequests(page), requests);
}

async function MoveRestrictions(ctx) {
    const { page, controls, click, order, width, carrier, quantity, read } = ctx;
    await controls();
    await preview(ctx);
    await deniedDrop(ctx, 'billing');

    await changed(ctx, () => click('deny'));
    await deniedDrop(ctx, 'shipping');
    await changed(ctx, () => click('deny'));

    for (const rule of ['no-target', 'disjoint', 'no-resize']) {
        await changed(ctx, () => page.selectOption('#rule', rule));
        await deniedDrop(ctx, 'shipping');
        assert.equal(await order(), defaultOrder);
        await width('quantity', 75);
    }

    await changed(ctx, () => page.selectOption('#rule', 'veto-45'));
    await moveToHeader(ctx, 'quantity', 'shipping', 3, 45);
    assert.equal(await order(), 'customerName deliveryDate reference | carrier tracking quantity | costCenter');
    await width('quantity', 45);
    assert.equal(await page.locator('button[data-resize-item=quantity]').count(), 0);
    assert.ok(await panel(page, 'quantity').locator('[data-edit=width]').isDisabled());
    await moveToHeader(ctx, 'quantity', 'details', 2, 45);
    await width('quantity', 45);
    assert.equal(await order(), defaultOrder);
    assert.deepEqual(await documentRequests(page), {});
    assert.equal(await quantity.inputValue(), '7');
    assert.equal(await carrier.inputValue(), 'Nord Cargo');
    assert.equal(await read('changes'), '0 / 0');
    assert.equal(await read('submits'), '0 / 0');
}

async function MoveUnavailableTarget(ctx) {
    const { page, controls, click, group, read } = ctx;
    await controls();
    await preview(ctx);
    await changed(ctx, () => page.selectOption('#rule', 'no-order'));
    assert.equal(await handle(page, 'quantity').getAttribute('data-positions'), '');
    await begin(page, 'quantity');
    // Hovering before Carrier requests no explicit slot when Quantity cannot reorder.
    await hover(page, item(page, 'carrier'), 0.18);
    await showTarget(page, 'shipping', 3, 50);
    await drop(ctx, 'quantity', 'shipping');
    assert.equal(await item(page, 'quantity').getAttribute('data-order'), '3');
    assert.deepEqual(await documentRequests(page), { quantity: { container: 'shipping' } });
    await moveToHeader(ctx, 'quantity', 'details', 2, 75);

    await changed(ctx, () => click('empty-group'));
    const extra = outlet(page, 'extra');
    await extra.waitFor();
    assert.equal(await extra.locator('[data-item]').count(), 0);
    await moveToHeader(ctx, 'quantity', 'extra', 1, 75);
    assert.equal(await extra.locator('[data-item]').count(), 1);
    assert.deepEqual(await documentRequests(page), { quantity: { container: 'extra' } });
    await moveToHeader(ctx, 'quantity', 'details', 2, 75);

    for (const [destination, control, expectedOrder] of [
        ['shipping', 'deny', 3],
        ['extra', 'deny-extra', 1],
        ['extra', 'empty-group', 1]
    ]) {
        await begin(page, 'quantity');
        await hover(page, outlet(page, destination).locator('h2'));
        await showTarget(page, destination, expectedOrder, destination === 'shipping' ? 50 : 75);
        const count = await changed(ctx, () => page.locator('#' + control).evaluate(button => button.click()));
        if (destination === 'extra') await extra.waitFor({ state: 'detached' });
        await settled(page, 'quantity');
        await page.mouse.up();
        await group('quantity', 'details');
        assert.equal(await item(page, 'quantity').count(), 1);
        assert.equal(await read('resolutions'), String(count));
        assert.deepEqual(await documentRequests(page), {});
        if (control !== 'empty-group') await changed(ctx, () => click(control));
    }

    await changed(ctx, () => click('empty-group'));
    await changed(ctx, () => click('deny-extra'));
    await extra.waitFor({ state: 'detached' });
    await begin(page, 'quantity');
    assert.equal(await page.locator('form [data-group=extra].is-allowed-target, form [data-group=extra].is-denied-target').count(), 0);
    await page.keyboard.press('Escape');
    await settled(page, 'quantity');
    await page.mouse.up();
    await group('quantity', 'details');
    assert.deepEqual(await documentRequests(page), {});
}

async function OccludedDestination(ctx) {
    const { page, read, group } = ctx;
    await preview(ctx);
    const before = await read('resolutions');
    const requests = await documentRequests(page);
    await begin(page, 'quantity');

    const shipping = outlet(page, 'shipping').locator('h2');
    await hover(page, shipping);
    await showTarget(page, 'shipping', 3, 50);
    const box = await shipping.boundingBox();
    assert.ok(box);
    const point = { x: box.x + box.width / 2 + 1, y: box.y + box.height / 2 };

    // An overlapping denied group takes precedence over the allowed rectangle beneath it.
    const billing = outlet(page, 'billing');
    await billing.evaluate((group, { x, y }) => {
        Object.assign(group.style, { position: 'fixed', left: x - 25 + 'px', top: y - 25 + 'px', width: '100px' });
    }, point);
    const covered = await billing.boundingBox();
    assert.ok(covered && covered.x <= point.x && point.x < covered.x + covered.width &&
        covered.y <= point.y && point.y < covered.y + covered.height);
    await page.mouse.move(point.x, point.y);
    await billing.and(page.locator('.is-denied-target')).waitFor();
    await insertion(page).waitFor({ state: 'hidden' });
    await page.mouse.up();
    await settled(page, 'quantity');
    await group('quantity', 'details');
    assert.equal(await read('resolutions'), before);
    assert.deepEqual(await documentRequests(page), requests);
}

async function ReleaseBeforeOverlayRefresh(ctx) {
    const { page, order, width } = ctx;
    await preview(ctx);
    const mover = handle(page, 'quantity');
    await mover.evaluate(button => button.addEventListener('pointerdown', event => {
        button.testPointerId = event.pointerId;
    }, { once: true }));
    await begin(page, 'quantity');
    const target = await item(page, 'carrier').boundingBox();
    assert.ok(target);
    await changed(ctx, () => mover.evaluate((button, { x, y }) => {
        // Dispatch both events in the same frame so release must use the final coordinates.
        for (const type of ['pointermove', 'pointerup']) {
            button.dispatchEvent(new PointerEvent(type, {
                pointerId: button.testPointerId, pointerType: 'mouse', isPrimary: true,
                bubbles: true, clientX: x, clientY: y
            }));
        }
    }, { x: target.x + target.width * 0.85, y: target.y + target.height / 2 }));
    await page.mouse.up();
    await settled(page, 'quantity');
    assert.equal(await order(), 'customerName deliveryDate reference | carrier tracking quantity | costCenter');
    assert.equal((await documentRequests(page)).quantity.container, 'shipping');
    await width('quantity', 50);
}

module.exports = [MoveRoundTrip, MovePastFixedField, MoveRestrictions, MoveUnavailableTarget,
    OccludedDestination, ReleaseBeforeOverlayRefresh];
