const assert = require('node:assert/strict');

const defaultOrder = 'customerName quantity deliveryDate reference | carrier tracking | costCenter';
const replayOrder = 'customerName deliveryDate reference | quantity tracking carrier | costCenter';
const replayHiddenOrder = 'deliveryDate reference | quantity tracking carrier | costCenter';
const outdatedExport = { quantity: { widthPercent: 50 } };
const combined = {
    carrier: { container: 'details', order: 2 },
    customerName: { widthPercent: 50 },
    deliveryDate: { order: 1 },
    quantity: { container: 'shipping', order: 1, widthPercent: 40 }
};

const source = page => page.locator('.inspector details pre').textContent();
const generated = page => page.locator('#generated-json');

async function exported(page, components) {
    await page.waitForFunction(expected => {
        const sortKeys = value => value && typeof value === 'object' && !Array.isArray(value)
            ? Object.fromEntries(Object.keys(value).sort().map(key => [key, sortKeys(value[key])]))
            : value;
        try {
            const actual = JSON.parse(document.querySelector('#generated-json').value);
            return JSON.stringify(sortKeys(actual)) === JSON.stringify(sortKeys(expected));
        } catch {
            return false;
        }
    }, { version: 1, components });
    return await generated(page).inputValue();
}

async function editing({ page, wait }) {
    await wait('mode', 'Editing');
    await page.waitForFunction(() => {
        const fields = document.querySelector('fieldset[aria-label="Order fields"]');
        return !fields.inert && !fields.disabled;
    });
}

async function selectField(page, id) {
    await page.locator('button[data-select-item="' + id + '"]').click();
    const propertyPanel = page.locator('.property-panel[data-field="' + id + '"]');
    await propertyPanel.waitFor();
    return propertyPanel;
}

async function setWidth(panel, value) {
    const input = panel.locator('[data-edit=width]');
    await input.fill(String(value));
    await input.press('Enter');
}

async function ExportProjection(ctx) {
    const { page, carrier, quantity, controls, apply, click, wait, group, width, order } = ctx;
    await controls();
    await apply('Outdated');
    const originalOutdated = await source(page);
    assert.deepEqual(JSON.parse(originalOutdated), {
        version: 1,
        components: {
            legacyField: { order: 1 },
            quantity: { container: 'archive', order: 1, widthPercent: 50 },
            deliveryDate: { widthPercent: 80 }
        }
    });
    await exported(page, outdatedExport);
    assert.ok(await generated(page).evaluate(textarea => textarea.readOnly));
    assert.equal(await order(), defaultOrder);
    await width('quantity', 50);
    await width('deliveryDate', 50);
    await click('save-layout');
    await editing(ctx);
    await wait('accepted', 'Outdated');

    await apply('Combined');
    const originalCombined = await source(page);
    assert.deepEqual(JSON.parse(originalCombined), { version: 1, components: combined });
    await exported(page, combined);
    assert.equal(await order(), 'deliveryDate carrier customerName reference | quantity tracking | costCenter');

    await click('revoke');
    await quantity.waitFor({ state: 'detached' });
    const { quantity: revoked, ...available } = combined;
    await exported(page, available);
    await setWidth(await selectField(page, 'carrier'), 35);
    const edited = { ...available, carrier: { ...available.carrier, widthPercent: 35 } };
    await exported(page, edited);
    await width('carrier', 35);
    assert.equal(await source(page), originalCombined);

    await click('revoke');
    await group('quantity', 'shipping');
    await exported(page, { ...edited, quantity: revoked });
    assert.equal(await order(), 'deliveryDate carrier customerName reference | quantity tracking | costCenter');
    await width('quantity', 40);
    await width('carrier', 35);
    assert.equal(await source(page), originalCombined);

    await click('cancel-layout');
    await editing(ctx);
    await wait('active', 'Outdated');
    await exported(page, outdatedExport);
    assert.equal(await source(page), originalOutdated);
    assert.equal(await carrier.inputValue(), 'Nord Cargo');
}

async function replay(ctx, text, dirty) {
    const { page, click, wait, read, carrier, vendor, controls } = ctx;
    await page.reload();
    await wait('resolutions', 1);
    await carrier.waitFor();
    if (vendor) {
        await click('vendor');
        await page.locator('#carrier.rz-textbox').waitFor();
    }

    await page.getByText('Import JSON', { exact: true }).click();
    const input = page.locator('#load-json');
    await input.fill('{');
    await input.press('Tab');
    await controls();
    await click('hide-customer');
    await page.locator('#customerName').waitFor({ state: 'detached' });
    await editing(ctx);
    assert.equal(await read('active'), 'Default', 'Typing an import draft must not load it');
    await exported(page, {});

    await input.fill(text);
    if (dirty) await carrier.fill('Unsaved freight');
    await click('apply-json');
    if (dirty) {
        await wait('mode', 'Unsaved changes');
        assert.equal(await read('active'), 'Default');
        await exported(page, {});
        await click('discard');
    }
    await wait('mode', 'Preview');
    await wait('active', 'Imported');
    assert.equal(await source(page), text);
    assert.equal(await page.locator('#customerName').count(), 0);
    assert.equal(await carrier.inputValue(), 'Nord Cargo');
}

async function ExportReplay(ctx) {
    const { page, order, click, wait, read, controls, width, group } = ctx;
    await controls();
    await click('personalize');
    await wait('mode', 'Preview');
    const original = await source(page);
    await exported(page, {});
    const quantity = await selectField(page, 'quantity');

    for (const value of [40, 75, 40]) {
        await setWidth(quantity, value);
        await exported(page, value === 75 ? {} : { quantity: { widthPercent: 40 } });
        await width('quantity', value);
    }
    assert.equal(await source(page), original);
    await quantity.locator('[data-edit=group]').selectOption('shipping');
    await group('quantity', 'shipping');
    await exported(page, { quantity: { container: 'shipping', widthPercent: 40 } });
    await quantity.locator('[data-edit=position]').selectOption('1');
    await exported(page, { quantity: { container: 'shipping', order: 1, widthPercent: 40 } });
    await setWidth(quantity, 35);
    await setWidth(await selectField(page, 'customerName'), 55);
    const requests = {
        customerName: { widthPercent: 55 },
        quantity: { container: 'shipping', order: 1, widthPercent: 35 }
    };
    await exported(page, requests);
    assert.equal(await order(), replayOrder);
    await click('hide-customer');
    await page.locator('#customerName').waitFor({ state: 'detached' });
    const first = await exported(page, requests);
    const link = page.locator('a[download="order-layout.json"]');
    assert.equal(decodeURIComponent((await link.getAttribute('href')).split(',')[1]), first);
    const pending = page.waitForEvent('download');
    await link.click();
    const download = await pending;
    assert.equal(download.suggestedFilename(), 'order-layout.json');
    assert.equal(await download.failure(), null);
    assert.equal(await order(), replayHiddenOrder);
    await click('save-layout');
    await editing(ctx);
    await wait('accepted', 'Custom');
    await exported(page, requests);

    await replay(ctx, first, true);
    const second = await exported(page, requests);
    assert.equal(await order(), replayHiddenOrder);
    await width('quantity', 35);
    await width('carrier', 50);

    await replay(ctx, second, false);
    await exported(page, requests);
    assert.equal(await order(), replayHiddenOrder);
    await click('hide-customer');
    await page.locator('#customerName').waitFor();
    assert.equal(await order(), replayOrder);
    await width('customerName', 55);
    await width('quantity', 35);
    await click('save-layout');
    await editing(ctx);
    await wait('accepted', 'Imported');

    await click('reset');
    await wait('mode', 'Preview');
    await exported(page, {});
    assert.equal(await order(), defaultOrder);
    await click('cancel-layout');
    await editing(ctx);
    await wait('active', 'Imported');
    await exported(page, requests);
    assert.equal(await order(), replayOrder);
    assert.equal(await source(page), second);

    await click('reset');
    await wait('mode', 'Preview');
    await exported(page, {});
    await click('save-layout');
    await editing(ctx);
    await wait('accepted', 'Default');
    await exported(page, {});
    assert.equal(await order(), defaultOrder);
    await width('quantity', 75);
    await width('customerName', 100);
    assert.equal(await read('changes'), '0 / 0');
    assert.equal(await read('submits'), '0 / 0');
}

async function PositionResetReplay(ctx) {
    const { page, click, wait, order, read } = ctx;
    await click('personalize');
    await wait('mode', 'Preview');
    async function position(id, slot) {
        const panel = await selectField(page, id);
        const next = Number(await read('resolutions')) + 1;
        if (slot) await panel.locator('[data-edit=position]').selectOption(String(slot));
        else await panel.locator('[data-reset=position]').click();
        await wait('resolutions', next);
    }

    await position('deliveryDate', 1);
    await position('quantity', 2);
    await position('reference', 2);
    await exported(page, { deliveryDate: { order: 1 }, quantity: { order: 3 }, reference: { order: 2 } });
    await position('reference', null);
    assert.equal(await order(), 'deliveryDate customerName quantity reference | carrier tracking | costCenter');
    await click('save-layout');
    await editing(ctx);
    assert.deepEqual(JSON.parse(await generated(page).inputValue()), {
        version: 1, components: { deliveryDate: { order: 1 } }
    });

    await click('personalize');
    await wait('mode', 'Preview');
    await position('deliveryDate', null);
    await exported(page, {});
    assert.equal(await order(), defaultOrder);
}

async function ImportIsolation(ctx) {
    const { page, click, wait, read } = ctx;
    const preset = await source(page);
    await page.getByText('Import JSON', { exact: true }).click();
    await page.locator('#load-json').fill(preset);
    await click('apply-json');
    await wait('active', 'Imported');
    assert.equal(await read('accepted'), 'Default');
    await click('cancel-layout');
    await editing(ctx);
    assert.equal(await read('active'), 'Default');
    assert.equal(await source(page), preset);
    assert.equal(await read('changes'), '0 / 0');
    assert.equal(await read('submits'), '0 / 0');
}

module.exports = [ExportProjection, ExportReplay, PositionResetReplay, ImportIsolation];
