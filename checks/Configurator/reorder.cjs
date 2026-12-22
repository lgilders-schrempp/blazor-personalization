const assert = require('node:assert/strict');

const defaultDetails = 'customerName quantity deliveryDate reference';
const firstMove = 'customerName reference quantity deliveryDate';
const repeatedMove = 'customerName deliveryDate reference quantity';
const fullOrder = details => details + ' | carrier tracking | costCenter';
const item = (page, id) => page.locator('form .sivas-item[data-item="' + id + '"]');
const handle = (page, id) => page.locator('button[data-move-item="' + id + '"]');
const select = (page, id) => page.locator('button[data-select-item="' + id + '"]');
const insertion = page => page.locator('.selection-layer [data-insertion]');
const feedback = page => page.locator('.selection-layer [data-feedback]');

async function preview({ page, click, wait }) {
    await click('personalize');
    await wait('mode', 'Preview');
    await handle(page, 'reference').waitFor();
}

async function editing({ page, wait }) {
    await wait('mode', 'Editing');
    await page.locator('button[data-move-item]').first().waitFor({ state: 'detached' });
    await page.waitForFunction(() => {
        const fieldset = document.querySelector('fieldset[aria-label="Order fields"]');
        return !fieldset.inert && !fieldset.disabled;
    });
}

async function gesturing(page, id, active) {
    await page.waitForFunction(([id, active]) => {
        const fieldset = document.querySelector('.property-panel[data-field="' + id + '"] fieldset');
        return fieldset?.disabled === active;
    }, [id, active]);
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
    await gesturing(page, id, true);
}

async function hover(page, id, side) {
    const box = await item(page, id).boundingBox();
    assert.ok(box, id + ' is a visible drop target');
    const fraction = side === 'before' ? 0.18 : 0.82;
    await page.mouse.move(box.x + box.width * fraction, box.y + box.height / 2);
}

async function position(page, expected) {
    await insertion(page).waitFor();
    await page.waitForFunction(position =>
        document.querySelector('.selection-layer [data-feedback]')?.textContent.trim() === 'Position ' + position,
    expected);
}

async function settled(page, id) {
    await insertion(page).waitFor({ state: 'hidden' });
    await feedback(page).waitFor({ state: 'hidden' });
    await gesturing(page, id, false);
}

async function changed({ read, wait }, change) {
    const next = Number(await read('resolutions')) + 1;
    await change();
    await wait('resolutions', next);
    await wait('notifications', next + ' / ' + next);
    return next;
}

async function counts({ read }, expected) {
    assert.equal(await read('resolutions'), String(expected));
    assert.equal(await read('notifications'), expected + ' / ' + expected);
}

async function generated(page) {
    return await page.locator('#generated-json').inputValue();
}

async function unchanged({ read, quantity, carrier }) {
    assert.equal(await quantity.inputValue(), '7');
    assert.equal(await carrier.inputValue(), 'Nord Cargo');
    assert.equal(await read('changes'), '0 / 0');
    assert.equal(await read('submits'), '0 / 0');
}

async function ReorderPointer(ctx) {
    const { page, read, order, codes } = ctx;
    assert.equal(await page.locator('button[data-move-item]').count(), 0);
    await page.setViewportSize({ width: 390, height: 1000 });
    await preview(ctx);
    const first = await item(page, 'quantity').boundingBox();
    const last = await item(page, 'reference').boundingBox();
    assert.ok(last.y > first.y, 'The reorder crosses wrapped rows');

    const before = Number(await read('resolutions'));
    const original = await generated(page);
    await begin(page, 'reference');
    await hover(page, 'quantity', 'before');
    await position(page, 2);
    assert.equal(await order(), fullOrder(defaultDetails));
    assert.equal(await generated(page), original);
    await counts(ctx, before);
    await changed(ctx, () => page.mouse.up());
    await settled(page, 'reference');
    assert.equal(await order(), fullOrder(firstMove));
    const firstExport = await generated(page);

    // Inserting directly after the preceding field leaves the current order intact.
    await begin(page, 'reference');
    await hover(page, 'customerName', 'after');
    await page.mouse.up();
    await settled(page, 'reference');
    assert.equal(await order(), fullOrder(firstMove));
    assert.equal(await generated(page), firstExport);
    await counts(ctx, before + 1);

    await begin(page, 'deliveryDate');
    await hover(page, 'reference', 'before');
    await position(page, 2);
    await changed(ctx, () => page.mouse.up());
    await settled(page, 'deliveryDate');
    assert.equal(await order(), fullOrder(repeatedMove));
    assert.equal(await codes(), '', 'The second request cannot collide with the first');
    const secondExport = await generated(page);

    await begin(page, 'reference');
    await hover(page, 'customerName', 'before');
    await position(page, 1);
    await hover(page, 'quantity', 'after');
    await position(page, 4);
    await page.keyboard.press('Escape');
    await settled(page, 'reference');
    await page.mouse.up();
    assert.equal(await order(), fullOrder(repeatedMove));
    assert.equal(await generated(page), secondExport);
    await counts(ctx, before + 2);
    await unchanged(ctx);
}

async function keyboardEdit(ctx, locator, key, expected) {
    await changed(ctx, () => locator.press(key));
    assert.equal(await ctx.order(), fullOrder(expected));
}

async function followFocus({ page, focus }, sequence, key) {
    await page.locator('#' + sequence[0]).focus();
    assert.equal(await focus(), sequence[0]);
    for (let i = 1; i < sequence.length; i++) {
        await page.keyboard.press(key);
        // Chromium can traverse the segments of the date input before leaving it.
        for (let segment = 0; sequence[i - 1] === 'deliveryDate' && segment < 4 &&
                await focus() === 'deliveryDate'; segment++) {
            await page.keyboard.press(key);
        }
        assert.equal(await focus(), sequence[i]);
    }
}

async function ReorderKeyboardReplay(ctx) {
    const { page, read, wait, click, order, carrier, vendor } = ctx;
    await preview(ctx);
    await keyboardEdit(ctx, select(page, 'reference'), 'Alt+ArrowUp', 'customerName quantity reference deliveryDate');
    await keyboardEdit(ctx, handle(page, 'reference'), 'ArrowUp', firstMove);
    await keyboardEdit(ctx, select(page, 'deliveryDate'), 'Alt+ArrowUp', 'customerName reference deliveryDate quantity');
    await keyboardEdit(ctx, handle(page, 'deliveryDate'), 'ArrowUp', repeatedMove);

    const text = await generated(page);
    const json = JSON.parse(text);
    assert.equal(json.version, 1);
    assert.ok(Object.keys(json.components).length > 0);
    for (const [id, request] of Object.entries(json.components)) {
        assert.ok(defaultDetails.split(' ').includes(id));
        assert.deepEqual(Object.keys(request), ['order']);
    }
    await click('save-layout');
    await editing(ctx);
    assert.equal(await read('accepted'), 'Custom');
    assert.equal(await order(), fullOrder(repeatedMove));

    await page.reload();
    await wait('resolutions', 1);
    await carrier.waitFor();
    if (vendor) {
        await click('vendor');
        await page.locator('#carrier.rz-textbox').waitFor();
    }
    await page.getByText('Import JSON', { exact: true }).click();
    await page.locator('#load-json').fill(text);
    await click('apply-json');
    await wait('mode', 'Preview');
    await wait('active', 'Imported');
    assert.equal(await order(), fullOrder(repeatedMove));
    assert.deepEqual(JSON.parse(await generated(page)), json);
    await click('save-layout');
    await editing(ctx);

    const visible = await page.locator('form [data-group=details] [data-item]').evaluateAll(items =>
        items.map(el => {
            const rect = el.getBoundingClientRect();
            return { id: el.dataset.item, x: rect.x, y: rect.y };
        }).sort((a, b) => Math.abs(a.y - b.y) < 1 ? a.x - b.x : a.y - b.y).map(el => el.id));
    assert.deepEqual(visible, repeatedMove.split(' '));
    const sequence = [...repeatedMove.split(' '), 'carrier', 'tracking', 'costCenter'];
    await followFocus(ctx, sequence, 'Tab');
    await followFocus(ctx, [...sequence].reverse(), 'Shift+Tab');
    await unchanged(ctx);
}

async function ReorderRestrictions(ctx) {
    const { page, controls, order, click } = ctx;
    await controls();
    await preview(ctx);
    await begin(page, 'deliveryDate');
    await hover(page, 'customerName', 'before');
    await position(page, 1);
    const fixed = await changed(ctx, () => page.locator('#rule').evaluate(rule => {
        rule.value = 'no-order';
        rule.dispatchEvent(new Event('change', { bubbles: true }));
    }));
    await settled(page, 'deliveryDate');
    await page.mouse.up();
    assert.equal(await order(), fullOrder(defaultDetails));
    assert.equal(await handle(page, 'quantity').getAttribute('data-positions'), '');
    assert.equal(await handle(page, 'tracking').count(), 0);
    await select(page, 'quantity').press('Alt+ArrowUp');
    await handle(page, 'quantity').press('ArrowDown');
    await begin(page, 'quantity');
    await hover(page, 'customerName', 'before');
    await page.mouse.up();
    await settled(page, 'quantity');
    assert.equal(await order(), fullOrder(defaultDetails));
    await counts(ctx, fixed);

    await begin(page, 'deliveryDate');
    await hover(page, 'customerName', 'before');
    await position(page, 1);
    await hover(page, 'quantity', 'before');
    await insertion(page).waitFor({ state: 'hidden' });
    await page.mouse.up();
    await settled(page, 'deliveryDate');
    assert.equal(await order(), fullOrder(defaultDetails));
    await counts(ctx, fixed);

    await begin(page, 'deliveryDate');
    await hover(page, 'customerName', 'before');
    await position(page, 1);
    await changed(ctx, () => page.mouse.up());
    await settled(page, 'deliveryDate');
    assert.equal(await order(), fullOrder('deliveryDate quantity customerName reference'));
    assert.equal(await item(page, 'quantity').getAttribute('data-order'), '2');
    await keyboardEdit(ctx, select(page, 'deliveryDate'), 'Alt+ArrowDown', defaultDetails);
    assert.equal(await item(page, 'quantity').getAttribute('data-order'), '2');

    await changed(ctx, () => page.selectOption('#rule', ''));
    await changed(ctx, () => click('hide-customer'));
    await page.locator('#customerName').waitFor({ state: 'detached' });
    await begin(page, 'reference');
    await hover(page, 'quantity', 'before');
    await position(page, 2);
    await changed(ctx, () => page.mouse.up());
    await settled(page, 'reference');
    assert.equal(await order(), fullOrder('reference quantity deliveryDate'));
    assert.equal(await item(page, 'reference').getAttribute('data-order'), '2');
    const json = JSON.parse(await generated(page));
    assert.deepEqual(json, { version: 1, components: { reference: { order: 2 } } });
    await changed(ctx, () => click('hide-customer'));
    assert.equal(await order(), fullOrder(firstMove));
    assert.deepEqual(JSON.parse(await generated(page)), json);
    await unchanged(ctx);
}

async function ResponsiveRelocation(ctx) {
    const { page, apply, click, order } = ctx;
    const items = page.locator('form [data-item]');
    const originals = new Map();
    for (const item of await items.elementHandles()) {
        originals.set(await item.getAttribute('data-item'), item);
    }
    assert.equal(originals.size, 7);

    await apply('Combined');
    await click('save-layout');
    await editing(ctx);
    const placement = 'deliveryDate carrier customerName reference | quantity tracking | costCenter';
    assert.equal(await order(), placement);
    for (const [id, original] of originals) {
        const moved = id === 'carrier' || id === 'quantity';
        assert.equal(await original.evaluate(item => item.isConnected), !moved, id + ' placement identity');
        assert.equal(await items.and(page.locator('[data-item="' + id + '"]')).count(), 1);
    }

    const groups = page.locator('form [data-group]');
    const sequence = placement.split(' | ').flatMap(group => group.split(' '));
    for (const viewport of [390, 640, 641, 1440]) {
        await page.setViewportSize({ width: viewport, height: 980 });
        const layout = await groups.evaluateAll(nodes => nodes.map(group => {
            const bounds = group.getBoundingClientRect();
            const fields = [...group.querySelectorAll('[data-item]')].map(item => {
                const input = item.querySelector('input');
                const label = item.querySelector('label');
                const box = item.getBoundingClientRect();
                const editor = input?.getBoundingClientRect();
                return {
                    id: item.dataset.item, x: box.x, y: box.y,
                    fits: label?.control === input && editor?.width > 0 &&
                        editor.left >= box.left - 1 && editor.right <= box.right + 1
                };
            });
            fields.sort((a, b) => Math.abs(a.y - b.y) < 1 ? a.x - b.x : a.y - b.y);
            return { x: bounds.x, y: bounds.y, fields };
        }));

        assert.deepEqual(layout.flatMap(g => g.fields.map(f => f.id)), sequence);
        assert.ok(layout.every(g => g.fields.every(f => f.fits)));
        const [details, shipping] = layout;
        if (viewport <= 640) assert.ok(details.x === shipping.x && details.y < shipping.y);
        else assert.ok(details.x < shipping.x && details.y === shipping.y);
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
        assert.equal(await page.locator('form [tabindex]').evaluateAll(nodes => nodes.some(el => el.tabIndex > 0)), false);
        await followFocus(ctx, sequence, 'Tab');
        await followFocus(ctx, [...sequence].reverse(), 'Shift+Tab');
    }
}

module.exports = [ReorderPointer, ReorderKeyboardReplay, ReorderRestrictions, ResponsiveRelocation];
