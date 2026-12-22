const assert = require('node:assert/strict');

const defaultOrder = 'customerName quantity deliveryDate reference | carrier tracking | costCenter';
const exportBox = page => page.locator('#generated-json');
const download = page => page.locator('.export a[download]');
const panel = (page, id) => page.locator('.property-panel[data-field="' + id + '"]');

async function choose(page, id) {
    await page.locator('button[data-select-item="' + id + '"]').click();
    const properties = panel(page, id);
    await properties.waitFor();
    return properties;
}

async function changed({ read, wait }, change) {
    const next = Number(await read('resolutions')) + 1;
    await change();
    await wait('resolutions', next);
    await wait('notifications', next + ' / ' + next);
    return next;
}

async function requests(page) {
    const json = JSON.parse(await exportBox(page).inputValue());
    assert.equal(json.version, 1);
    return json.components;
}

async function advertisedDestination(page, id) {
    return await page.locator('button[data-move-item][data-destinations]').evaluateAll((buttons, id) =>
        buttons.some(button => button.checkVisibility({ visibilityProperty: true }) &&
            JSON.parse(button.dataset.destinations).some(index =>
                JSON.parse(button.closest('[data-movement]').dataset.movement).targets[index].group === id)), id);
}

function downloadedRequests(href) {
    assert.ok(href.startsWith('data:application/json;'));
    return JSON.parse(decodeURIComponent(href.slice(href.indexOf(',') + 1))).components;
}

async function PendingAccessPruning(ctx) {
    const { page, controls, click, apply, group, read, wait, width, quantity } = ctx;
    await controls();
    await click('empty-group');
    const extra = page.locator('form [data-group=extra]');
    await extra.waitFor();
    assert.equal(await extra.locator('[data-item]').count(), 0);
    await apply('Combined');
    const saved = await requests(page);
    assert.deepEqual(saved.quantity, { container: 'shipping', order: 1, widthPercent: 40 });
    assert.deepEqual(downloadedRequests(await download(page).getAttribute('href')), saved);
    const properties = await choose(page, 'quantity');
    assert.equal(await properties.locator('[data-edit=group] option[value=extra]').count(), 1);
    assert.ok(await advertisedDestination(page, 'extra'));

    const before = Number(await read('resolutions'));
    await page.evaluate(() => { orderProbe.hold = true; });
    try {
        await click('reverse');
        await page.waitForFunction(() => !!orderProbe.release);
        await click('deny-extra');
        await click('external');
        await wait('incoming', 'Relocated');
        assert.equal(await read('active'), 'Combined');
        await extra.waitFor({ state: 'hidden' });
        await page.waitForFunction(() => {
            const picker = document.querySelector('.property-panel [data-edit=group]');
            return !picker?.checkVisibility({ visibilityProperty: true }) || !picker.querySelector('option[value=extra]');
        });
        assert.equal(await advertisedDestination(page, 'extra'), false);

        await click('revoke');
        await quantity.waitFor({ state: 'hidden' });
        await page.waitForFunction(() => {
            const hasQuantity = text => !!text && /"quantity"\s*:/.test(text);
            const box = document.querySelector('#generated-json');
            const href = document.querySelector('.export a[download]')?.getAttribute('href');
            return !hasQuantity(box?.value) && !hasQuantity(href && decodeURIComponent(href));
        });
        assert.ok(await page.evaluate(() => !!orderProbe.release), 'Revoked IDs are withdrawn while the marker reply is held');
        assert.equal(await read('resolutions'), String(before));
    } finally {
        await page.evaluate(() => orderProbe.release?.());
    }

    await wait('notifications', (before + 1) + ' / ' + (before + 1));
    const { quantity: excluded, ...authorized } = saved;
    assert.deepEqual(await requests(page), authorized);
    assert.deepEqual(downloadedRequests(await download(page).getAttribute('href')), authorized);

    await changed(ctx, () => click('revoke'));
    await group('quantity', 'shipping');
    await width('quantity', 40);
    assert.deepEqual((await requests(page)).quantity, excluded);
    assert.deepEqual(await requests(page), saved);
    assert.deepEqual(downloadedRequests(await download(page).getAttribute('href')), saved);
}

async function RemountRestoresExport({ page, click, apply, read, vendor }) {
    await apply('Combined');
    const before = await read('resolutions');
    const original = await requests(page);
    await choose(page, 'carrier');
    await page.evaluate(() => { orderProbe.hold = true; });
    try {
        await click('vendor');
        await page.waitForFunction(() => !!orderProbe.release);
        await download(page).waitFor({ state: 'detached' });
        assert.equal(await exportBox(page).inputValue(), '');
        assert.equal(await read('resolutions'), before);
    } finally {
        await page.evaluate(() => orderProbe.release?.());
    }
    await page.locator(vendor ? '#carrier:not(.rz-textbox)' : '#carrier.rz-textbox').waitFor();
    await download(page).waitFor();
    await panel(page, 'carrier').waitFor();
    assert.deepEqual(await requests(page), original);
    assert.deepEqual(downloadedRequests(await download(page).getAttribute('href')), original);
    assert.equal(await read('resolutions'), before);
    assert.equal(await read('notifications'), before + ' / ' + before);
}

async function ResetFieldRepairsOrigin(ctx) {
    const { page, click, wait, order, group, codes } = ctx;
    await click('personalize');
    await wait('mode', 'Preview');
    const quantity = await choose(page, 'quantity');
    await changed(ctx, () => quantity.locator('[data-edit=group]').selectOption('shipping'));
    await group('quantity', 'shipping');
    assert.equal(await order(), 'customerName deliveryDate reference | carrier tracking quantity | costCenter');

    const carrier = await choose(page, 'carrier');
    await changed(ctx, () => carrier.locator('[data-edit=position]').selectOption('3'));
    assert.equal(await order(), 'customerName deliveryDate reference | quantity tracking carrier | costCenter');
    assert.equal((await requests(page)).carrier.order, 3);

    await choose(page, 'quantity');
    await changed(ctx, () => quantity.locator('[data-reset=field]').click());
    await group('quantity', 'details');
    assert.equal(await order(), defaultOrder);
    assert.equal(await codes(), '', 'The reset repairs requests made invalid by the departure');
    assert.deepEqual(await requests(page), {});
}

async function StaleDestinationReorder(ctx) {
    const { page, apply, codes, order, width } = ctx;
    await apply('Outdated');
    const quantity = await choose(page, 'quantity');
    const position = quantity.locator('[data-edit=position]');
    assert.ok((await codes()).includes('UnknownDestination'));
    assert.ok(await position.isDisabled(), 'The obsolete destination blocks in-place ordering');
    assert.ok((await quantity.locator('[data-reason=position]').innerText()).trim());

    // A stale archive move blocks local placement without removing other legal destinations.
    const handle = page.locator('button[data-move-item=quantity]');
    assert.equal(await handle.getAttribute('data-positions'), '');
    const destinations = await handle.evaluate(button => {
        const table = JSON.parse(button.closest('[data-movement]').dataset.movement);
        return JSON.parse(button.dataset.destinations).map(i => table.targets[i]);
    });
    assert.ok(destinations.some(option => option.group === 'shipping' && !option.error));
    assert.equal(await order(), defaultOrder);
    await width('quantity', 50);

    await changed(ctx, () => quantity.locator('[data-reset=group]').click());
    assert.equal((await codes()).includes('UnknownDestination'), false);
    assert.equal(await position.isDisabled(), false);
    await changed(ctx, () => position.selectOption('1'));
    assert.equal(await order(), 'quantity customerName deliveryDate reference | carrier tracking | costCenter');
    await width('quantity', 50);
    assert.deepEqual(await requests(page), { quantity: { widthPercent: 50, order: 1 } });
}

async function ExactPanelWidth(ctx) {
    const { page, apply, read, order, width } = ctx;
    await apply('Combined');
    const quantity = await choose(page, 'quantity');
    const editor = quantity.locator('[data-edit=width]');
    const alert = quantity.getByRole('alert');
    const originalOrder = await order();
    const originalExport = await requests(page);
    const before = await read('resolutions');
    const invalid = '50.000000000000000000000000000001';
    await editor.fill(invalid);
    assert.equal(await editor.inputValue(), invalid, 'The browser supplied the full decimal text');
    await editor.press('Enter');
    await alert.waitFor();
    assert.ok((await alert.innerText()).trim());
    assert.equal(await read('resolutions'), before);
    assert.equal(await read('notifications'), before + ' / ' + before);
    assert.equal(await order(), originalOrder);
    await width('quantity', 40);
    assert.deepEqual(await requests(page), originalExport);

    // Excess trailing zeros are lossless. An exact boundary is still allowed.
    await editor.fill('50.000000000000000000000000000000');
    await changed(ctx, () => editor.press('Enter'));
    await alert.waitFor({ state: 'hidden' });
    assert.equal((await requests(page)).quantity.widthPercent, 50);

    await editor.fill('49.875');
    await changed(ctx, () => editor.press('Enter'));
    await alert.waitFor({ state: 'hidden' });
    await width('quantity', 49.875);
    assert.equal(await order(), originalOrder);
    assert.deepEqual(await requests(page), {
        ...originalExport, quantity: { ...originalExport.quantity, widthPercent: 49.875 }
    });
}

module.exports = [
    PendingAccessPruning, RemountRestoresExport, ResetFieldRepairsOrigin, StaleDestinationReorder, ExactPanelWidth
];
