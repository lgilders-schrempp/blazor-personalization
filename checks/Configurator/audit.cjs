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

async function IndependentConfigurators({ page, click }) {
    await click('mount-configurators');
    const left = page.locator('[data-configurator-fixture=Left]');
    const right = page.locator('[data-configurator-fixture=Right]');
    const button = (screen, id) => screen.locator('button[data-select-item="' + id + '"]');
    const pressed = screen => screen.locator('button[data-select-item][aria-pressed=true]');
    const highlighted = screen => screen.locator('.sivas-group.is-selected-group');
    const fields = ['shared-first', 'shared-second'];

    async function selected(screen, id) {
        await screen.locator('button[data-select-item="' + id + '"][aria-pressed=true]').waitFor();
        await screen.locator('.is-selected-group[data-group="' + id + '-group"]').waitFor();
        assert.equal(await pressed(screen).count(), 1);
        assert.equal(await highlighted(screen).count(), 1);
    }

    for (const screen of [left, right]) {
        await button(screen, fields[1]).waitFor();
        assert.deepEqual(await screen.locator('button[data-select-item]').evaluateAll(nodes =>
            nodes.map(node => node.dataset.selectItem)), fields);
        assert.equal(await pressed(screen).count(), 0);
        assert.equal(await highlighted(screen).count(), 0);
        assert.ok(await screen.locator('fieldset').evaluate(fieldset => fieldset.disabled && fieldset.inert));
    }

    await button(left, fields[0]).click();
    await selected(left, fields[0]);
    assert.equal(await pressed(right).count(), 0);
    assert.equal(await highlighted(right).count(), 0);

    // Both screens can select the same ID independently, then select different IDs.
    await button(right, fields[0]).click();
    await selected(right, fields[0]);
    await selected(left, fields[0]);
    await button(right, fields[1]).click();
    await selected(right, fields[1]);
    await selected(left, fields[0]);

    await left.locator('[data-exit-fixture]').click();
    await left.locator('button[data-select-item]').first().waitFor({ state: 'detached' });
    await highlighted(left).waitFor({ state: 'detached' });
    await selected(right, fields[1]);
    await button(right, fields[0]).click();
    await selected(right, fields[0]);
    assert.equal(await left.locator('button[data-select-item]').count(), 0);
    assert.deepEqual(await page.locator('[data-fixture-resolutions]').allInnerTexts(), ['1', '1']);
}

async function UnnamedDestinations({ page, click }) {
    await click('mount-unnamed-destinations');
    const fixture = page.locator('[data-unnamed-destinations]');
    const group = title => fixture.locator('.sivas-group').filter({ has: page.locator('h2', { hasText: title }) });
    const home = group('Original unnamed group');
    const named = group('Named destination');
    const other = group('Other unnamed group');
    const field = '[data-item=unnamed-destination-field]';
    const handle = fixture.locator('button[data-move-item=unnamed-destination-field]');
    const controls = fixture.locator('.property-panel[data-field=unnamed-destination-field] fieldset');
    const generated = async () => JSON.parse(await fixture.locator('[data-unnamed-export]').textContent());

    async function movePointer(locator) {
        await locator.scrollIntoViewIfNeeded();
        const box = await locator.boundingBox();
        assert.ok(box, 'The draggable field or destination is visible');
        await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    }

    async function beginDrag(target) {
        // The business field can be ready before the overlay has measured its button.
        await handle.waitFor();
        await movePointer(handle);
        await page.mouse.down();
        await movePointer(target.locator('h2'));
        await controls.and(page.locator('[disabled]')).waitFor();
    }

    async function releaseDrag() {
        await page.mouse.up();
        await controls.and(page.locator(':not([disabled])')).waitFor();
        assert.equal(await fixture.locator(field).count(), 1);
    }

    await home.locator(field).waitFor();
    await beginDrag(named);
    await named.and(page.locator('.is-allowed-target')).waitFor();
    await releaseDrag();
    await named.locator(field).waitFor();
    const moved = { version: 1, components: { 'unnamed-destination-field': { container: 'named-destination' } } };
    assert.deepEqual(await generated(), moved);

    await beginDrag(other);
    await other.and(page.locator('.is-denied-target, .is-allowed-target')).waitFor();
    const otherTarget = await other.evaluate(group => ({
        allowed: group.classList.contains('is-allowed-target'),
        denied: group.classList.contains('is-denied-target')
    }));
    await releaseDrag();
    assert.equal(await named.locator(field).count(), 1, 'Dropping on another unnamed group must leave the field in its current group');
    assert.deepEqual(otherTarget, { allowed: false, denied: true });
    assert.deepEqual(await generated(), moved);

    await beginDrag(home);
    await home.and(page.locator('.is-allowed-target')).waitFor();
    await releaseDrag();
    await home.locator(field).waitFor();
    assert.equal(await other.locator(field).count(), 0);
    assert.deepEqual(await generated(), { version: 1, components: {} });
}

module.exports = {
    editorChecks: [RapidRegrant],
    registrationChecks: [RetainedSection, NestedDeclarations, StableSiblingOrder, OrderedCallbacks, EmptyDocumentTransition, EditableHostGuard, IndependentConfigurators, UnnamedDestinations]
};
