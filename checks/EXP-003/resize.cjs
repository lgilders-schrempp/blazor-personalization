const assert = require('node:assert/strict');

const item = (page, id) => page.locator('form .sivas-item[data-item="' + id + '"]');
const handle = (page, id) => page.locator('button[data-resize-item="' + id + '"]');
const selection = (page, id) => page.locator('button[data-select-item="' + id + '"]');
const handles = page => page.locator('button[data-resize-item]');
const feedback = page => page.locator('.selection-layer output[data-feedback]');
const panel = (page, id) => page.locator('.property-panel[data-field="' + id + '"]');

async function preview({ page, click, wait }) {
    await click('personalize');
    await wait('mode', 'Preview');
    await handle(page, 'quantity').waitFor();
}

async function editing({ page, wait }) {
    await wait('mode', 'Editing');
    await handles(page).first().waitFor({ state: 'detached' });
    await page.waitForFunction(() => {
        const fields = document.querySelector('fieldset[aria-label="Order fields"]');
        return !fields.inert && !fields.disabled;
    });
}

async function begin(page, id, scroll = true) {
    const edge = handle(page, id);
    if (scroll) await edge.scrollIntoViewIfNeeded();
    const box = await edge.boundingBox();
    assert.ok(box, id + ' has a resize zone');
    const x = box.x + box.width / 2;
    const y = box.y + box.height / 2;
    const field = await item(page, id).evaluate(el => {
        const rect = el.getBoundingClientRect();
        const scale = el.parentElement.getBoundingClientRect().width;
        return { width: rect.width * 100 / scale, scale, right: rect.right, top: rect.top, height: rect.height };
    });
    assert.equal(box.width, 8);
    assert.ok(Math.abs(box.x + box.width - field.right) < 1, id + ' resize zone ends at the right edge');
    assert.ok(Math.abs(box.y - field.top) < 1 && Math.abs(box.height - field.height) < 1,
        id + ' resize zone spans the field height');
    await page.mouse.move(x, y);
    await page.mouse.down();
    return { x, y, ...field };
}

async function move(page, start, target) {
    await page.mouse.move(start.x + start.scale * (target - Math.round(start.width)) / 100, start.y);
}

async function showFeedback(page, percent) {
    await page.waitForFunction(percent => {
        const output = document.querySelector('.selection-layer output[data-feedback]');
        return output && !output.hidden && output.textContent.trim() === percent + '%';
    }, percent);
}

async function liveWidth(page, id, percent) {
    await page.waitForFunction(([id, percent]) => {
        const el = document.querySelector('form .sivas-item[data-item="' + id + '"]');
        if (!el) return false;
        const actual = el.getBoundingClientRect().width * 100 / el.parentElement.getBoundingClientRect().width;
        return Math.abs(actual - percent) < 0.15;
    }, [id, percent]);
}

async function committed(page, id, percent, count) {
    await page.waitForFunction(([id, percent, count]) => {
        const el = document.querySelector('form .sivas-item[data-item="' + id + '"]');
        const output = document.querySelector('.selection-layer output[data-feedback]');
        if (!el?.hasAttribute('data-width') || Number(el.dataset.width) !== percent || !output?.hidden)
            return false;
        const actual = el.getBoundingClientRect().width * 100 / el.parentElement.getBoundingClientRect().width;
        return Math.abs(actual - percent) < 0.15 &&
            document.getElementById('resolutions')?.innerText === String(count) &&
            document.getElementById('notifications')?.innerText === count + ' / ' + count;
    }, [id, percent, count]);
}

async function nextResolution({ read, wait }, change) {
    const next = Number(await read('resolutions')) + 1;
    await change();
    await wait('resolutions', next);
    await wait('notifications', next + ' / ' + next);
    return next;
}

async function unchanged({ read, quantity, carrier }) {
    assert.equal(await quantity.inputValue(), '7');
    assert.equal(await carrier.inputValue(), 'Nord Cargo');
    assert.equal(await read('changes'), '0 / 0');
    assert.equal(await read('submits'), '0 / 0');
}

async function ResizePointer(ctx) {
    const { page, click, read, wait, order, width } = ctx;
    assert.equal(await handles(page).count(), 0);
    await preview(ctx);
    const originalOrder = await order();
    const initial = Number(await read('resolutions'));
    assert.equal(await handle(page, 'tracking').count(), 0);
    assert.equal(await handle(page, 'quantity').getAttribute('tabindex'), '-1');
    await selection(page, 'quantity').focus();
    await page.keyboard.press('Tab');
    assert.equal(await page.evaluate(() => document.activeElement?.dataset.selectItem), 'deliveryDate');

    const sameRow = () => item(page, 'quantity').evaluate(quantity => Math.abs(
        quantity.getBoundingClientRect().top -
        quantity.parentElement.querySelector('[data-item=deliveryDate]').getBoundingClientRect().top) < 1);
    assert.equal(await sameRow(), false);
    await move(page, await begin(page, 'quantity'), 40);
    await showFeedback(page, 40);
    await liveWidth(page, 'quantity', 40);
    assert.equal(await item(page, 'quantity').getAttribute('data-width'), '75');
    assert.equal(await read('resolutions'), String(initial));
    assert.equal(await read('notifications'), initial + ' / ' + initial);
    assert.equal(await sameRow(), true, 'The adjacent editor fits alongside the narrowed field');
    await width('deliveryDate', 50);
    await page.mouse.up();
    await committed(page, 'quantity', 40, initial + 1);
    assert.equal(await order(), originalOrder);
    assert.equal(await panel(page, 'quantity').locator('[data-effective=width]').innerText(), '40%');

    await handle(page, 'quantity').press('ArrowRight');
    await committed(page, 'quantity', 41, initial + 2);
    await selection(page, 'quantity').press('Alt+ArrowLeft');
    await committed(page, 'quantity', 40, initial + 3);
    await page.setViewportSize({ width: 1024, height: 900 });
    await liveWidth(page, 'quantity', 40);
    await width('deliveryDate', 50);

    await click('cancel-layout');
    await editing(ctx);
    await width('quantity', 75);
    await preview(ctx);
    const carrierCount = Number(await read('resolutions')) + 1;
    await move(page, await begin(page, 'carrier'), 40);
    await showFeedback(page, 40);
    await page.mouse.up();
    await committed(page, 'carrier', 40, carrierCount);
    await click('save-layout');
    await editing(ctx);
    await wait('accepted', 'Custom');
    const text = await page.locator('#generated-json').inputValue();
    assert.deepEqual(JSON.parse(text), { version: 1, components: { carrier: { widthPercent: 40 } } });
    await page.getByText('Import JSON', { exact: true }).click();
    await page.locator('#load-json').fill(text);
    await click('apply-json');
    await wait('active', 'Imported');
    await wait('mode', 'Preview');
    await width('carrier', 40);
    assert.equal(await order(), originalOrder);
    await unchanged(ctx);
}

async function ResizeLimits(ctx) {
    const { page, click, read, controls, apply, group, width } = ctx;
    await controls();
    await apply('Combined');
    await group('quantity', 'shipping');
    const initial = Number(await read('resolutions'));

    // Dataset entry can publish before the driver positions the resize strip.
    await handle(page, 'quantity').waitFor();
    await move(page, await begin(page, 'quantity'), 5);
    await showFeedback(page, 25);
    await liveWidth(page, 'quantity', 25);
    await page.mouse.up();
    await committed(page, 'quantity', 25, initial + 1);
    await handle(page, 'quantity').press('ArrowLeft');
    await handle(page, 'quantity').press('ArrowRight');
    await committed(page, 'quantity', 26, initial + 2);

    await move(page, await begin(page, 'quantity'), 85);
    await showFeedback(page, 50);
    await liveWidth(page, 'quantity', 50);
    await page.mouse.up();
    await committed(page, 'quantity', 50, initial + 3);
    await selection(page, 'quantity').press('Alt+ArrowRight');
    await selection(page, 'quantity').press('Alt+ArrowLeft');
    await committed(page, 'quantity', 49, initial + 4);

    await nextResolution(ctx, () => panel(page, 'quantity').locator('[data-reset=width]').click());
    await width('quantity', 50);
    await group('quantity', 'shipping');
    const request = JSON.parse(await page.locator('#generated-json').inputValue()).components.quantity;
    assert.deepEqual(request, { container: 'shipping', order: 1 });
    await apply('Default');
    await nextResolution(ctx, () => page.selectOption('#rule', 'no-resize'));
    await handle(page, 'carrier').waitFor({ state: 'detached' });
    await selection(page, 'carrier').click();
    assert.ok(await panel(page, 'carrier').locator('[data-edit=width]').isDisabled());
    assert.ok((await panel(page, 'carrier').locator('[data-reason=width]').innerText()).trim());
    assert.equal(await handle(page, 'tracking').count(), 0);
    await unchanged(ctx);
}

async function ResizeAutomatic(ctx) {
    const { page, read, click, wait, width } = ctx;
    await preview(ctx);
    const initial = Number(await read('resolutions'));
    assert.equal(await item(page, 'reference').getAttribute('data-width'), null);
    const start = await begin(page, 'reference');
    await liveWidth(page, 'reference', start.width);
    await page.mouse.up();
    await feedback(page).waitFor({ state: 'hidden' });
    assert.equal(await item(page, 'reference').getAttribute('data-width'), null);

    const target = start.width < 65 ? 70 : 40;
    await move(page, await begin(page, 'reference'), target);
    await showFeedback(page, target);
    await liveWidth(page, 'reference', target);
    await page.keyboard.press('Escape');
    await feedback(page).waitFor({ state: 'hidden' });
    await page.mouse.up();
    await liveWidth(page, 'reference', start.width);
    assert.equal(await item(page, 'reference').getAttribute('data-width'), null);
    assert.equal(await read('resolutions'), String(initial));
    await wait('mode', 'Preview');

    await move(page, await begin(page, 'reference'), target);
    await showFeedback(page, target);
    await page.mouse.up();
    await committed(page, 'reference', target, initial + 1);
    await width('reference', target);
    await nextResolution(ctx, () => panel(page, 'reference').locator('[data-reset=width]').click());
    await liveWidth(page, 'reference', start.width);
    assert.equal(await item(page, 'reference').getAttribute('data-width'), null);
    await click('cancel-layout');
    await editing(ctx);
    await unchanged(ctx);
}

async function ResizeCancellation(ctx) {
    const { page, controls, click, wait, read, quantity } = ctx;
    await controls();
    await preview(ctx);
    const rule = value => page.locator('#rule').evaluate((select, value) => {
        select.value = value;
        select.dispatchEvent(new Event('change', { bubbles: true }));
    }, value);
    const toggleAccess = () => page.locator('#revoke').evaluate(button => button.click());

    await move(page, await begin(page, 'quantity'), 40);
    await showFeedback(page, 40);
    let count = await nextResolution(ctx, () => rule('disjoint'));
    await feedback(page).waitFor({ state: 'hidden' });
    await page.mouse.up();
    await committed(page, 'quantity', 75, count);
    await nextResolution(ctx, () => rule(''));

    await move(page, await begin(page, 'quantity'), 40);
    await showFeedback(page, 40);
    await nextResolution(ctx, toggleAccess);
    await quantity.waitFor({ state: 'detached' });
    await handle(page, 'quantity').waitFor({ state: 'detached' });
    await feedback(page).waitFor({ state: 'hidden' });
    await page.mouse.up();
    count = await nextResolution(ctx, toggleAccess);
    await committed(page, 'quantity', 75, count);

    await move(page, await begin(page, 'carrier'), 35);
    await showFeedback(page, 35);
    count = await nextResolution(ctx, () => rule('no-resize'));
    await handle(page, 'carrier').waitFor({ state: 'detached' });
    await page.mouse.up();
    await committed(page, 'carrier', 50, count);
    await nextResolution(ctx, () => rule(''));

    await move(page, await begin(page, 'quantity'), 40);
    await showFeedback(page, 40);
    const panelWidth = panel(page, 'quantity').locator('[data-edit=width]');
    await page.waitForFunction(() => document.querySelector('.property-panel[data-field=quantity] [data-edit=width]')?.matches(':disabled'));
    await panelWidth.evaluate(input => {
        input.value = '35';
        input.dispatchEvent(new Event('input', { bubbles: true }));
        input.dispatchEvent(new Event('change', { bubbles: true }));
    });
    count = Number(await read('resolutions'));
    await page.mouse.up();
    await committed(page, 'quantity', 40, count + 1);

    // Exiting while the mouse is still captured cancels only the unfinished resize.
    await move(page, await begin(page, 'quantity'), 60);
    await showFeedback(page, 60);
    await page.locator('#save-layout').evaluate(button => button.click());
    await wait('mode', 'Editing');
    await page.mouse.up();
    await editing(ctx);
    await liveWidth(page, 'quantity', 40);
    await wait('resolutions', count + 1);
    await preview(ctx);
    await committed(page, 'quantity', 40, count + 1);
    await click('cancel-layout');
    await editing(ctx);
    await unchanged(ctx);
}

async function ResizeCycles(ctx) {
    const { page, read, quantity, order } = ctx;
    await preview(ctx);
    const before = Number(await read('resolutions'));
    const originalOrder = await order();
    const originalEditor = await quantity.elementHandle();
    await move(page, await begin(page, 'quantity'), 40);
    await showFeedback(page, 40);
    await page.mouse.up();
    let count = before + 1;
    await committed(page, 'quantity', 40, count);

    // Two actual pointer releases make one round trip. Check every accepted width.
    for (let cycle = 0; cycle < 100; cycle++) {
        for (const width of [60, 40]) {
            await move(page, await begin(page, 'quantity', false), width);
            await page.mouse.up();
            await committed(page, 'quantity', width, ++count);
        }
    }

    assert.equal(count, before + 201);
    assert.equal(await order(), originalOrder);
    assert.equal(await quantity.count(), 1);
    assert.equal(await handle(page, 'quantity').count(), 1);
    assert.ok(await originalEditor.evaluate(input => input.isConnected));
    assert.equal(await read('mounts'), '1');
    await feedback(page).waitFor({ state: 'hidden' });
    assert.deepEqual(JSON.parse(await page.locator('#generated-json').inputValue()),
        { version: 1, components: { quantity: { widthPercent: 40 } } });
    await unchanged(ctx);
}

module.exports = [ResizePointer, ResizeLimits, ResizeAutomatic, ResizeCancellation, ResizeCycles];
