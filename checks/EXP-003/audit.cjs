// Each scenario reproduces a separate Layer 2 audit finding.
const assert = require('node:assert/strict');

async function RestoredSubmit({ page, vendor, read, wait, click, apply, controls, focus, quantity, carrier, messages }) {
    const enter = async (input, value, layout, id) => {
        await input.fill(value);
        await apply(layout, true);
        assert.equal(await focus(), id);
        assert.equal(await input.inputValue(), value);
        const before = await read('submits');
        await page.keyboard.press('Enter');
        await page.waitForFunction(old => document.getElementById('submits').innerText !== old, before);
    };

    await enter(quantity, '1.5', 'Combined', 'quantity');
    assert.equal(await read('submits'), '0 / 1');
    assert.equal(await read('model-quantity'), '7');
    assert.equal(await read('changes'), '0 / 0');
    await messages.first().waitFor();
    await enter(quantity, '12', 'Default', 'quantity');
    assert.equal(await read('submits'), '1 / 1');
    assert.match(await read('status'), /12 units/);
    await enter(carrier, 'New carrier', 'Combined', 'carrier');
    assert.equal(await read('submits'), '2 / 1');
    assert.match(await read('status'), /12 units · New carrier/);
    await click('submit');
    await wait('submits', '3 / 1');
    assert.equal(await read('changes'), '1 / 1');
    if (vendor) assert.equal(await read('vendor-changes'), '1');

    // Remove the focused editor without a blur, then submit after reveal without refocusing.
    await controls();
    const toggle = () => page.locator('#hide').evaluate(el => el.click());
    for (const [value, layout, counts, model] of [['1.5', 'Default', '3 / 2', '12'], ['17', 'Relocated', '4 / 2', '17']]) {
        await quantity.fill(value);
        await toggle();
        await quantity.waitFor({ state: 'detached' });
        await carrier.focus();
        await apply(layout, true);
        await toggle();
        await quantity.waitFor();
        assert.equal(await focus(), 'carrier');
        assert.equal(await quantity.inputValue(), value);
        await click('submit');
        await wait('submits', counts);
        assert.equal(await read('model-quantity'), model);
    }
    assert.equal(await read('changes'), '2 / 1');
    assert.match(await read('status'), /17 units · New carrier/);
}

async function RapidRegrant({ page, quantity, messages, wait, controls, read }) {
    await controls();
    for (const rejected of [false, true]) {
        await quantity.fill('1.5');
        if (rejected) {
            await page.keyboard.press('Tab');
            await messages.waitFor();
        }
        const original = await quantity.elementHandle();
        // Queue both host events before the first declaration order query can return.
        await page.locator('#revoke').evaluate(el => { el.click(); el.click(); });
        await page.waitForFunction(el => !el.isConnected, original);
        await quantity.waitFor();
        assert.equal(await quantity.inputValue(), '7');
        assert.equal(await messages.count(), 0);
        assert.equal(await read('changes'), '0 / 0');
    }
    await page.locator('#submit').click();
    await wait('submits', '1 / 0');
}

async function PartialNumber({ page, quantity, apply, focus, wait, read, click }) {
    await quantity.focus();
    await page.keyboard.press('Control+a');
    await page.keyboard.type('-');
    await apply('Relocated', true);
    assert.equal(await focus(), 'quantity');
    assert.equal(await quantity.inputValue(), '-');
    assert.equal(await read('changes'), '0 / 0');
    await page.keyboard.type('2');
    await page.keyboard.press('Tab');
    await wait('changes', '1 / 0');
    assert.equal(await read('model-quantity'), '-2');
    await click('submit');
    await wait('submits', '0 / 1');

    // A native number input also exposes an incomplete exponent as an empty value.
    await quantity.focus();
    await page.keyboard.press('Control+a');
    await page.keyboard.type('1e');
    await apply('Default', true);
    assert.equal(await quantity.inputValue(), '1e');
    await page.keyboard.press('Enter');
    await wait('submits', '0 / 2');
    assert.equal(await quantity.inputValue(), '1e');
    assert.equal(await read('changes'), '1 / 0');
    assert.equal(await read('model-quantity'), '-2');
}

async function BackwardSelection({ page, carrier, apply }) {
    const selection = () => carrier.evaluate(el => [el.selectionStart, el.selectionEnd, el.selectionDirection]);
    await carrier.focus();
    await page.keyboard.press('End');
    await page.keyboard.press('Shift+ArrowLeft');
    await page.keyboard.press('Shift+ArrowLeft');
    assert.deepEqual(await selection(), [8, 10, 'backward']);
    await apply('Combined', true);
    assert.deepEqual(await selection(), [8, 10, 'backward']);
    await page.keyboard.press('Shift+ArrowLeft');
    assert.deepEqual(await selection(), [7, 10, 'backward']);
}

async function RetainedSection({ page, click, wait, width, read }) {
    await page.locator('#c').waitFor();
    await click('switch');
    await page.locator('[data-item=a][data-width="50"]').waitFor();
    await width('c', 40);
    assert.equal(await read('diagnostics'), '');
    await click('revoke');
    await wait('allowed', 'False');
    await page.locator('#c').waitFor({ state: 'detached' });
    await click('rerender');
    await wait('iteration', 1);
    assert.equal(await page.locator('#c').count(), 0);
}

async function NestedDeclarations({ page, click, read }) {
    for (const kind of ['group', 'section']) {
        await click('try-' + kind);
        const error = '#' + kind + '-error';
        const leaked = '[data-item=nested-' + kind + ']';
        await page.locator(error + ',' + leaked).first().waitFor();
        assert.equal(await page.locator(leaked).count(), 0, 'Unauthorized nested ' + kind);
        assert.match(await read(kind + '-error'), /cannot be nested/i);
    }
}

async function StableSiblingOrder({ page, click, wait, read }) {
    const items = () => page.locator('[data-group=first] [data-item]').evaluateAll(nodes => nodes.map(n => n.dataset.item));
    await wait('count', 1);
    assert.deepEqual(await items(), ['a', 'b']);
    await click('rerender');
    await wait('iteration', 1);
    await click('rerender');
    await wait('iteration', 2);
    assert.deepEqual(await items(), ['a', 'b']);
    assert.equal(await read('count'), '1');
    await click('insert');
    await wait('count', 2);
    assert.deepEqual(await items(), ['a', 'middle', 'b']);
    await click('insert');
    await wait('count', 3);
    assert.deepEqual(await items(), ['a', 'b']);
    await click('toggle-b');
    await wait('count', 4);
    assert.deepEqual(await items(), ['a']);
    await click('toggle-b');
    await wait('count', 5);
    assert.deepEqual(await items(), ['a', 'b']);

    const keyed = () => page.locator('[data-group=keyed] [data-item]').evaluateAll(nodes => nodes.map(n => n.dataset.item));
    assert.deepEqual(await keyed(), ['left', 'right']);
    await click('swap');
    await wait('count', 6);
    assert.deepEqual(await keyed(), ['right', 'left']);
}

async function OrderedCallbacks({ page, click, read }) {
    const trace = part => page.waitForFunction(text => document.getElementById('trace')?.innerText.includes(text), part);
    await trace('screen');
    await click('delay');
    await trace('start');
    await click('latest');
    await page.locator('[data-item=q][data-width="40"]').waitFor();
    await click('release');
    await trace('released');
    await trace('screen40');
    assert.match((await read('trace')).trim(), /start released local30 screen30 local40 screen40$/);
    await page.reload();
    await trace('screen');
    await click('delay');
    await trace('start');
    await click('dispose');
    await page.locator('[data-item=q]').waitFor({ state: 'detached' });
    await click('release');
    await trace('released');
    assert.match((await read('trace')).trim(), /start released$/);
}

module.exports = {
    editorChecks: [RestoredSubmit, PartialNumber, BackwardSelection, RapidRegrant],
    registrationChecks: [RetainedSection, NestedDeclarations, StableSiblingOrder, OrderedCallbacks]
};
