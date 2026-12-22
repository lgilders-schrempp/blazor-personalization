const assert = require('node:assert/strict');

const defaultOrder = 'customerName quantity deliveryDate reference | carrier tracking | costCenter';
const movedOrder = 'customerName deliveryDate reference | carrier tracking quantity | costCenter';
const mixedOrder = 'customerName reference deliveryDate | carrier tracking quantity | costCenter';

async function MixedSession({ page, click, wait, read, order, width, apply, controls, vendor, quantity, carrier }) {
    const generated = page.locator('#generated-json');
    const select = id => page.locator('button[data-select-item="' + id + '"]');
    const panel = id => page.locator('.property-panel[data-field="' + id + '"]');

    async function change(action) {
        const count = Number(await read('resolutions')) + 1;
        await action();
        await wait('notifications', count + ' / ' + count);
    }

    async function setWidth(id, percent) {
        await select(id).click();
        const input = panel(id).locator('[data-edit=width]');
        await input.fill(String(percent));
        await change(() => input.press('Enter'));
    }

    async function checkMixed(referenceWidth) {
        assert.equal(await order(), mixedOrder);
        await width('quantity', 50);
        await width('reference', referenceWidth);
        await width('deliveryDate', 50);
        await width('carrier', 50);
        assert.deepEqual(JSON.parse(await generated.inputValue()), {
            version: 1,
            components: {
                quantity: { container: 'shipping' },
                reference: { order: 2, widthPercent: referenceWidth }
            }
        });
    }

    await controls();
    await page.getByText('Import JSON', { exact: true }).click();

    for (const [exit, accepted, referenceWidth] of [
        ['cancel-layout', 'Default', 35],
        ['save-layout', 'Custom', 40]
    ]) {
        await click('personalize');
        await wait('mode', 'Preview');
        assert.equal(await order(), defaultOrder);
        await setWidth('quantity', 39);
        await change(() => page.locator('button[data-resize-item=quantity]').press('ArrowRight'));
        await width('quantity', 40);
        await change(() => panel('quantity').locator('[data-edit=group]').selectOption('shipping'));
        assert.equal(await order(), movedOrder);
        await width('quantity', 40);

        await setWidth('reference', referenceWidth);
        await change(() => select('reference').press('Alt+ArrowUp'));
        assert.equal(await order(), mixedOrder);
        await select('quantity').click();
        await change(() => panel('quantity').locator('[data-reset=width]').click());
        await checkMixed(referenceWidth);
        const exported = await generated.inputValue();

        await click(exit);
        await wait('mode', 'Editing');
        await wait('accepted', accepted);
        if (accepted === 'Default') {
            assert.equal(await order(), defaultOrder);
            await width('quantity', 75);
            assert.equal(await page.locator('[data-item=reference]').getAttribute('data-width'), null);
        } else {
            await checkMixed(referenceWidth);
            // Change the preview so loading the saved export must reproduce the edits.
            await apply('Default');
            assert.equal(await order(), defaultOrder);
        }

        await page.locator('#load-json').fill(exported);
        await click('apply-json');
        await wait('mode', 'Preview');
        await wait('active', 'Imported');
        assert.equal(await page.locator('.inspector details pre').textContent(), exported);
        await checkMixed(referenceWidth);
        await click('cancel-layout');
        await wait('mode', 'Editing');
        await wait('accepted', accepted);
        assert.equal(await order(), accepted === 'Default' ? defaultOrder : mixedOrder);

        assert.equal(await quantity.inputValue(), '7');
        assert.equal(await carrier.inputValue(), 'Nord Cargo');
        assert.equal(await read('model-quantity'), '7');
        assert.equal(await read('model-carrier'), 'Nord Cargo');
        assert.equal(await read('changes'), '0 / 0');
        assert.equal(await read('submits'), '0 / 0');
        if (vendor) assert.equal(await read('vendor-changes'), '0');
    }
}

module.exports = [MixedSession];
