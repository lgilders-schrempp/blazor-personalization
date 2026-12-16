// Registration and access regressions that apply independently of draft transfer.
const assert = require('node:assert/strict');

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

async function EmptyDocumentTransition({ click, wait, read }) {
    await wait('count', 1);
    let iteration = 0;
    for (const [action, diagnostic, count, empty] of [
        ['read-null', 'InvalidDocument', 2, 'no'],
        ['read-null', 'InvalidDocument', 2, 'no'],
        ['use-empty', '', 3, 'yes']
    ]) {
        await click(action);
        // A separate render observes the screen even if no resolution was published.
        await click('rerender');
        await wait('iteration', ++iteration);
        assert.equal(await read('diagnostics'), diagnostic);
        assert.equal(await read('count'), String(count));
        assert.equal(await read('displays-empty'), empty);
    }
}

async function EditableHostGuard({ page, click, read }) {
    await click('mount-form');
    for (const kind of ['raw', 'session']) {
        await page.locator('#field-' + kind).fill('pending');
        await click('replace-' + kind);
        await page.locator('#' + kind + '-error').waitFor();
        assert.match(await read(kind + '-error'), /LayoutSession/);
        assert.equal(await page.locator('[data-item=field][data-width="50"]').count(), 0);
    }
}

module.exports = {
    editorChecks: [RapidRegrant],
    registrationChecks: [RetainedSection, NestedDeclarations, StableSiblingOrder, OrderedCallbacks, EmptyDocumentTransition, EditableHostGuard]
};
