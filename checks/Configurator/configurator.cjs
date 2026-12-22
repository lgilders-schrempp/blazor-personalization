const assert = require('node:assert/strict');

const defaultFields = ['customerName', 'quantity', 'deliveryDate', 'reference', 'carrier', 'tracking', 'costCenter'];
const selection = (page, id) => page.locator('button[data-select-item="' + id + '"]');

async function selectionOrder(page, expected) {
    await page.waitForFunction(expected => {
        const ids = [...document.querySelectorAll('button[data-select-item]')].map(button => button.dataset.selectItem);
        return JSON.stringify(ids) === JSON.stringify(expected);
    }, expected);
}

async function selected(page, item, group) {
    await page.waitForFunction(([item, group]) => {
        const pressed = [...document.querySelectorAll('button[data-select-item][aria-pressed="true"]')];
        const highlighted = [...document.querySelectorAll('.sivas-group.is-selected-group')];
        return item
            ? pressed.length === 1 && pressed[0].dataset.selectItem === item &&
                highlighted.length === 1 && highlighted[0].dataset.group === group
            : pressed.length === 0 && highlighted.length === 0;
    }, [item, group]);
}

async function aligned(page, id) {
    await page.waitForFunction(id => {
        const button = document.querySelector('button[data-select-item="' + id + '"]');
        const field = document.querySelector('form .sivas-item[data-item="' + id + '"]');
        if (!button || !field || !button.checkVisibility()) return false;
        const overlay = button.getBoundingClientRect();
        const editor = field.getBoundingClientRect();
        // Browser subpixel rounding can differ between a positioned control and the grid.
        return overlay.width > 0 && overlay.height > 0 &&
            ['left', 'top', 'right', 'bottom'].every(edge => Math.abs(overlay[edge] - editor[edge]) <= 1);
    }, id);
}

const focusedSelection = page => page.evaluate(() => document.activeElement?.dataset.selectItem);

async function recordState(page) {
    return await page.evaluate(() => ({
        counters: ['active', 'accepted', 'declarations', 'registered', 'resolutions', 'notifications',
            'model-quantity', 'model-carrier', 'mounts', 'changes', 'vendor-changes', 'submits']
            .map(id => document.getElementById(id)?.innerText ?? null),
        editors: [...document.querySelectorAll('form [data-item] input')].map(input => [input.id, input.value]),
        source: document.querySelector('.inspector details pre').textContent,
        orderReads: [orderProbe.form, orderProbe.other]
    }));
}

async function LockedSelection({ page, click, wait, quantity, carrier }) {
    const buttons = page.locator('button[data-select-item]');
    const form = page.locator('fieldset[aria-label="Order fields"]');
    assert.equal(await buttons.count(), 0, 'Selection controls start outside the editing workflow');
    const before = await recordState(page);

    // Keep the existing shortcut as an entry point and verify its keyboard landing target.
    await quantity.focus();
    await page.keyboard.press('Alt+1');
    await wait('mode', 'Preview');
    await page.waitForFunction(() => document.activeElement?.matches('nav.datasets'));
    await selectionOrder(page, defaultFields);
    await selected(page, null);
    assert.ok(await form.evaluate(fieldset => fieldset.inert && fieldset.disabled));
    assert.ok(await carrier.isDisabled());
    assert.ok(await quantity.isDisabled());
    assert.ok(await page.locator('#submit').isDisabled());

    const quantityButton = selection(page, 'quantity');
    const carrierButton = selection(page, 'carrier');
    assert.equal(await quantityButton.getAttribute('type'), 'button');
    assert.equal(await carrierButton.getAttribute('type'), 'button');
    assert.equal(await quantityButton.getAttribute('aria-pressed'), 'false');
    assert.equal(await carrierButton.getAttribute('aria-pressed'), 'false');
    // The overlay intentionally hides buttons from accessibility APIs until positioned.
    await aligned(page, 'quantity');
    await aligned(page, 'carrier');
    assert.equal(await page.getByRole('button', { name: /quantity/i }).and(quantityButton).count(), 1);
    assert.equal(await page.getByRole('button', { name: /carrier/i }).and(carrierButton).count(), 1);

    await quantityButton.click();
    await selected(page, 'quantity', 'details');
    assert.equal(await focusedSelection(page), 'quantity');
    for (const id of ['deliveryDate', 'reference', 'carrier']) {
        await page.keyboard.press('Tab');
        assert.equal(await focusedSelection(page), id);
    }
    await page.keyboard.press('Enter');
    await selected(page, 'carrier', 'shipping');
    assert.equal(await focusedSelection(page), 'carrier');
    for (const id of ['reference', 'deliveryDate', 'quantity']) {
        await page.keyboard.press('Shift+Tab');
        assert.equal(await focusedSelection(page), id);
    }
    await page.keyboard.press('Space');
    await selected(page, 'quantity', 'details');
    await quantity.focus();
    assert.equal(await focusedSelection(page), 'quantity', 'The locked editor cannot take focus');
    assert.deepEqual(await recordState(page), before, 'Selection must preserve the order, preferences and counters');

    const wide = await page.locator('form [data-item=quantity]').boundingBox();
    await page.setViewportSize({ width: 390, height: 430 });
    await page.waitForFunction(wide => {
        const bounds = id => document.querySelector('form [data-item="' + id + '"]').getBoundingClientRect();
        const quantity = bounds('quantity');
        const date = bounds('deliveryDate');
        return quantity.width < wide && date.top >= quantity.bottom;
    }, wide.width);
    await aligned(page, 'quantity');
    await page.evaluate(() => window.scrollTo(0, 0));
    await carrierButton.scrollIntoViewIfNeeded();
    assert.ok(await page.evaluate(() => scrollY > 0), 'Reach Carrier by scrolling the narrow form');
    await aligned(page, 'carrier');
    await carrierButton.click();
    await selected(page, 'carrier', 'shipping');
    await page.keyboard.press('Shift+Tab');
    assert.equal(await focusedSelection(page), 'reference');
    await page.keyboard.press('Tab');
    assert.equal(await focusedSelection(page), 'carrier');
    assert.ok(await form.evaluate(fieldset => fieldset.inert && fieldset.disabled));
    assert.deepEqual(await recordState(page), before, 'Selection after wrapping and scrolling must preserve business and layout state');

    await click('cancel-layout');
    await wait('mode', 'Editing');
    await selectionOrder(page, []);
    await selected(page, null);
    await page.waitForFunction(() => {
        const fields = document.querySelector('fieldset[aria-label="Order fields"]');
        return !fields.inert && !fields.disabled;
    });
}

async function editing(ctx) {
    await ctx.wait('mode', 'Editing');
    await selectionOrder(ctx.page, []);
    await selected(ctx.page, null);
    await ctx.page.waitForFunction(() => {
        const fields = document.querySelector('fieldset[aria-label="Order fields"]');
        return !fields.inert && !fields.disabled;
    });
}

const reorderedFields = ['customerName', 'reference', 'quantity', 'deliveryDate', 'carrier', 'tracking', 'costCenter'];
const combinedFields = ['deliveryDate', 'carrier', 'customerName', 'reference', 'quantity', 'tracking', 'costCenter'];

async function SelectionTransitions(ctx) {
    const { page, carrier, click, wait, read, apply, group } = ctx;
    await apply('Reordered');
    await selectionOrder(page, reorderedFields);
    await click('save-layout');
    await editing(ctx);
    await wait('accepted', 'Reordered');

    // Keep the first request while the host prompts for a dirty business record.
    await carrier.fill('Unsaved freight');
    await page.locator('[data-dataset=Combined]').click();
    await wait('mode', 'Unsaved changes');
    await selectionOrder(page, []);
    await selected(page, null);
    assert.equal(await read('active'), 'Reordered');
    assert.equal(await carrier.inputValue(), 'Unsaved freight');
    assert.equal(await page.locator('#reset').isDisabled(), true);
    // The enabled Default preset still sends a competing request to the guard.
    await page.locator('[data-dataset=Default]').click();
    await click('discard');
    await wait('mode', 'Preview');
    await wait('active', 'Combined');
    await selectionOrder(page, combinedFields);
    assert.equal(await read('accepted'), 'Reordered');
    assert.equal(await carrier.inputValue(), 'Nord Cargo');
    await selected(page, null);

    await aligned(page, 'quantity');
    await selection(page, 'quantity').click();
    await selected(page, 'quantity', 'shipping');
    const beforeReset = Number(await read('resolutions'));
    await click('reset');
    await wait('active', 'Default');
    await wait('resolutions', beforeReset + 1);
    await wait('notifications', (beforeReset + 1) + ' / ' + (beforeReset + 1));
    await selectionOrder(page, defaultFields);
    await selected(page, 'quantity', 'details');
    await aligned(page, 'quantity');
    assert.equal(await read('accepted'), 'Reordered');

    await click('cancel-layout');
    await editing(ctx);
    await wait('active', 'Reordered');
    await group('quantity', 'details');
    assert.equal(await read('accepted'), 'Reordered');
    assert.equal(await ctx.order(), 'customerName reference quantity deliveryDate | carrier tracking | costCenter');
    await page.waitForFunction(() => document.activeElement?.id === 'personalize');

    await click('personalize');
    await wait('mode', 'Preview');
    await selectionOrder(page, reorderedFields);
    await selected(page, null);
    const beforeSave = await read('resolutions');
    await click('save-layout');
    await editing(ctx);
    assert.equal(await read('resolutions'), beforeSave);
    assert.equal(await read('accepted'), 'Reordered');
    assert.equal(await read('changes'), '0 / 0');
    assert.equal(await read('submits'), '0 / 0');
}

async function SelectionLifetime(ctx) {
    const { page, vendor, carrier, controls, click, wait, read } = ctx;
    await controls();
    await click('personalize');
    await wait('mode', 'Preview');
    await selectionOrder(page, defaultFields);
    await aligned(page, 'quantity');
    await selection(page, 'quantity').click();
    await selected(page, 'quantity', 'details');

    const staleCarrier = await selection(page, 'carrier').elementHandle();
    const previousResolution = Number(await read('resolutions'));
    await page.evaluate(() => { orderProbe.hold = true; });
    try {
        await click('reverse');
        await page.waitForFunction(() => !!orderProbe.release);
        // Deliver an activation from the old presentation while its replacement is pending.
        await staleCarrier.evaluate(button => button.dispatchEvent(new MouseEvent('click', { bubbles: true })));
        await click('revoke');
        await selected(page, null);
        await page.waitForFunction(() => {
            const button = document.querySelector('button[data-select-item=quantity]');
            return !button?.checkVisibility({ visibilityProperty: true });
        });
        assert.ok(await page.evaluate(() => !!orderProbe.release), 'Revocation takes effect before the held order reply');
    } finally {
        await page.evaluate(() => orderProbe.release?.());
    }

    const remaining = defaultFields.filter(id => id !== 'quantity');
    const reversed = ['quantity', ...remaining];
    await wait('resolutions', previousResolution + 1);
    await wait('notifications', (previousResolution + 1) + ' / ' + (previousResolution + 1));
    await selectionOrder(page, remaining);
    await selected(page, null);
    await click('revoke');
    await selectionOrder(page, reversed);
    await selected(page, null);
    await wait('notifications', (previousResolution + 2) + ' / ' + (previousResolution + 2));

    await aligned(page, 'carrier');
    await selection(page, 'carrier').click();
    await selected(page, 'carrier', 'shipping');
    const reads = await page.evaluate(() => orderProbe.form);
    const resolutions = await read('resolutions');
    const originalCarrier = await carrier.elementHandle();
    await click('vendor');
    await page.locator(vendor ? '#carrier:not(.rz-textbox)' : '#carrier.rz-textbox').waitFor();
    await page.waitForFunction(reads => orderProbe.form === reads + 1, reads);
    assert.equal(await originalCarrier.evaluate(input => input.isConnected), false);
    await selectionOrder(page, reversed);
    await aligned(page, 'carrier');
    await selected(page, 'carrier', 'shipping');
    assert.equal(await read('resolutions'), resolutions, 'Editor replacement reuses the effective layout');

    // An ordinary render preserves selection and reuses the declaration order.
    await click('readonly');
    await page.waitForFunction(() => document.querySelector('#quantity').readOnly);
    await selected(page, 'carrier', 'shipping');
    assert.equal(await page.evaluate(() => orderProbe.form), reads + 1);
    await click('readonly');
    await page.waitForFunction(() => !document.querySelector('#quantity').readOnly);
    await selected(page, 'carrier', 'shipping');

    await click('save-layout');
    await editing(ctx);
    await page.waitForFunction(() => document.activeElement?.id === 'personalize');
    const afterExit = await recordState(page);
    await page.setViewportSize({ width: 390, height: 430 });
    await page.evaluate(() => new Promise(resolve => {
        window.scrollTo(0, document.documentElement.scrollHeight);
        requestAnimationFrame(() => requestAnimationFrame(resolve));
    }));
    assert.equal(await page.locator('button[data-select-item]').count(), 0);
    assert.equal(await page.locator('.sivas-group.is-selected-group').count(), 0);
    assert.deepEqual(await recordState(page), afterExit, 'Scrolling after exit preserves the business record and layout state');

    await click('next-record');
    await wait('model-quantity', 9);
    await wait('model-carrier', 'Carrier 2');
    await editing(ctx);
    await click('personalize');
    await wait('mode', 'Preview');
    await selectionOrder(page, reversed);
    await selected(page, null);
    await aligned(page, 'carrier');
    await selection(page, 'carrier').click();
    await selected(page, 'carrier', 'shipping');
    assert.equal(await carrier.inputValue(), 'Carrier 2');
    assert.equal(await read('changes'), '0 / 0');
    assert.equal(await read('submits'), '0 / 0');
}

module.exports = { LockedSelection, SelectionTransitions, SelectionLifetime };
