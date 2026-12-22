const assert = require('node:assert/strict');
const { home, metrics, frame, capture, expectNodes, placed } = require('./common.cjs');
const movedIds = ['customer', 'quantity', 'memo', 'arrival'];

async function identity({ page, mode, events, adapter }) {
    const old = await metrics(page);
    const changed = mode === 'nested' ? movedIds : [];
    const start = events.length;
    let prior = await capture(page);
    for (const [command, cross] of [['enter', false], ['cross', true], ['cancel', false],
        ['cross', true], ['accept', true], ['reset', false], ['accept', false],
        ['deliver', true], ['deliver', false]]) {
        await page.click('#' + command);
        await placed(page, cross);
        const same = command === 'enter' || command === 'accept';
        await expectNodes(page, prior, same ? [] : changed);
        prior = await capture(page);
        const state = await metrics(page);
        for (const prop of ['record', 'context', 'customer', 'quantity', 'date', 'count', 'saved'])
            assert.equal(state[prop], old[prop], command + ' ' + prop);
    }

    const trace = events.slice(start);
    const types = adapter === 'native' ? ['InputText', 'InputDate'] : ['RadzenTextBox', 'RadzenDatePicker', 'DateInput'];
    for (const type of [...types, 'InputNumber', 'Stateful']) {
        for (const action of ['Initializing', 'Disposing'])
            assert.equal(trace.filter(e => e.type === type && e.action === action).length,
                mode === 'nested' ? 6 : 0, type + ' ' + action);
    }
    assert.ok(!trace.some(e => e.type.startsWith('Sivas')), 'Declaration wrapper recreated');
    // Prove the surviving binding targets the right field and edit context.
    await page.click('#deliver');
    await placed(page, true);
    await page.fill('#customer', '');
    await page.press('#customer', 'Tab');
    await page.locator('[data-item=customer] .validation-message').waitFor();
    await page.click('#submit');
    assert.equal((await metrics(page)).saved, '0');
    await page.fill('#customer', 'Updated');
    await page.press('#customer', 'Tab');
    await page.locator('[data-count="2"][data-customer=Updated]').waitFor();
    await page.click('#submit');
    await page.locator('[data-saved="1"][data-errors="0"]').waitFor();
    assert.equal((await metrics(page)).context, old.context);
    return { creations: trace.filter(e => e.action === 'Initializing').length };
}

async function drafts({ page, mode }) {
    const token = await page.getAttribute('#memo', 'data-instance');
    await page.fill('#memo', 'Editor-local');
    await page.fill('#quantity', '1.5');
    await page.press('#quantity', 'Tab');
    await page.locator('[data-item=quantity] .validation-message').waitFor();
    await page.click('#deliver');
    await placed(page, true);
    const preserved = mode !== 'nested';
    assert.equal(await page.inputValue('#memo'), preserved ? 'Editor-local' : '');
    assert.equal(await page.getAttribute('#memo', 'data-instance') === token, preserved);
    assert.equal(await page.inputValue('#quantity'), preserved ? '1.5' : '7');
    assert.equal(await page.locator('[data-item=quantity] .validation-message').count(), Number(preserved));
    assert.equal((await metrics(page)).quantity, '7');
    assert.equal((await metrics(page)).modified, 'True');
    await page.fill('#quantity', '23');
    await page.press('#quantity', 'Tab');
    await page.click('#submit');
    await page.locator('[data-quantity="23"][data-saved="1"][data-errors="0"]').waitFor();
    return { preserved };
}

// A focus-neutral, programmatic delivery exposes browser events caused by
// the DOM permutation itself. No button or Playwright focus action intervenes.
async function focus({ page, mode }, shield) {
    await page.fill('#customer', 'Draft');
    await page.locator('#customer').evaluate((input, shield) => {
        input.setSelectionRange(1, 4);
        const trace = [];
        input.trace = trace;
        input.capture = new AbortController();
        for (const type of ['focus', 'change', 'blur', 'focusout']) {
            window.addEventListener(type, event => {
                if (event.target !== input) return;
                trace.push(type);
                if (shield && type !== 'focus') event.stopImmediatePropagation();
            }, { capture: true, signal: input.capture.signal });
        }
    }, shield);
    const original = await page.locator('#customer').elementHandle();
    assert.equal((await metrics(page)).customer, 'Atlas');
    await page.locator('#deliver').evaluate(el => el.click());
    await placed(page, true);
    const key = mode !== 'nested';
    const writes = Number(key && !shield);
    if (writes) await page.locator('[data-count="1"]').waitFor();
    const browser = await page.locator('#customer').evaluate(el => ({
        focused: document.activeElement === el, value: el.value,
        selection: [el.selectionStart, el.selectionEnd]
    }));
    assert.equal(browser.focused, key);
    assert.equal(browser.value, key ? 'Draft' : 'Atlas');
    if (key) assert.deepEqual(browser.selection, [1, 4]);
    const trace = await original.evaluate(e => { e.capture.abort(); return e.trace; });
    assert.ok(trace.includes('change') && trace.includes('blur'));
    // End the capture window before a real Tab. Suppressing a change can
    // leave the visible value ahead of the model even after a later blur.
    if (key) await page.keyboard.press('Tab');
    await page.click('#extra');
    await page.locator('[data-group=extra]').waitFor();
    const state = await metrics(page);
    assert.equal(state.count, String(writes));
    assert.equal(state.customer, writes ? 'Draft' : 'Atlas');
    const afterBlur = await page.inputValue('#customer');
    assert.equal(afterBlur, key ? 'Draft' : 'Atlas');
    assert.equal(afterBlur !== state.customer, key && shield);
    await page.fill('#customer', 'Corrected');
    await page.press('#customer', 'Tab');
    await page.locator('[data-customer=Corrected]').waitFor();
    assert.equal((await metrics(page)).count, String(writes + 1));
    return { trace, writes, ...browser, afterBlur, modelAfterBlur: state.customer };
}

async function replacement({ page }) {
    const old = await capture(page);
    const context = (await metrics(page)).context;
    await page.click('#revoke');
    await page.locator('#memo').waitFor({ state: 'detached' });
    await page.click('#revoke');
    await page.locator('#memo').waitFor();
    await expectNodes(page, old, ['memo']);
    const first = await capture(page);
    await page.click('#switch');
    await page.waitForFunction(old => !old.isConnected, first.arrival);
    await page.locator('#arrival:enabled').waitFor();
    await expectNodes(page, first, ['customer', 'arrival']);
    const second = await capture(page);
    await page.click('#replace');
    await page.waitForFunction(old => !old.isConnected, second.customer);
    await page.locator('#arrival:enabled').waitFor();
    assert.notEqual((await metrics(page)).context, context);
    await expectNodes(page, second, home);
}

async function asyncChange({ page }) {
    await page.click('#hold');
    await page.fill('#customer', 'Pending');
    await page.press('#customer', 'Tab');
    await page.locator('[data-status=held]').waitFor();
    await page.click('#cross');
    await page.locator('[data-status=blocked]').waitFor();
    await placed(page, false);
    await page.click('#release');
    await page.locator('[data-status=completed]').waitFor();
    await placed(page, false);
    await page.click('#cross');
    await placed(page, true);
    assert.equal((await metrics(page)).count, '1');
    assert.equal((await metrics(page)).customer, 'Pending');
}

async function untracked({ page, mode }) {
    const prior = await capture(page);
    await page.click('#hold');
    await page.fill('#memo', 'In flight');
    await page.locator('[data-status=held]').waitFor();
    await page.click('#deliver');
    await placed(page, true);
    await page.click('#release');
    await page.locator('[data-status=completed]').waitFor();
    const retained = mode !== 'nested';
    await page.locator('#memo[data-completed="' + Number(retained) + '"]').waitFor();
    await expectNodes(page, prior, retained ? [] : movedIds);
    assert.equal(await page.inputValue('#memo'), retained ? 'In flight' : '');
    return { completionOnActiveEditor: retained };
}

async function churn({ page, events, mode }) {
    const cycles = 20;
    const start = events.length;
    const original = await capture(page);
    await page.evaluate(() => {
        const board = document.querySelector('[data-sivas-section]');
        board.mutations = 0;
        new MutationObserver(list => { board.mutations += list.length; })
            .observe(board, { subtree: true, childList: true });
    });
    for (let i = 0; i < cycles; i++) {
        await page.click('#deliver');
        await placed(page, i % 2 === 0);
    }
    const counts = events.slice(start);
    const creates = counts.filter(e => e.action === 'Initializing').length;
    const disposes = counts.filter(e => e.action === 'Disposing').length;
    assert.equal(creates, disposes);
    assert.equal(creates === 0, mode !== 'nested');
    await expectNodes(page, original, mode === 'nested' ? movedIds : []);
    const mutations = await page.locator('[data-sivas-section]').evaluate(el => el.mutations);
    assert.ok(mutations > 0);
    return { moves: cycles, creates, disposes, mutations };
}

module.exports = { identity, drafts, editorState: x => focus(x, false),
    captureControl: x => focus(x, true), replacement, asyncChange, untracked, churn };
