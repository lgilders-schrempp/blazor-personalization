const assert = require('node:assert/strict');
const run = require('../EXP-004/business.cjs');

const width = (page, value) => page.locator('[data-item="customer"][data-width="' + value + '"]').waitFor();
const focused = (page, id) => page.waitForFunction(id => document.activeElement?.id === id, id);
const idle = page => page.waitForSelector('.business:not([inert]):not([disabled])');

async function lateCommands({ page, click, field, wait }) {
    await click('enter');
    await click('capture');
    await click('cancel');
    await idle(page);
    await click('enter');
    await click('edit');
    await width(page, 55);
    await click('late');
    await wait('replays', '1');
    assert.equal(await field('writes').innerText(), '0');
    assert.equal(await field('save').isVisible(), true);
    assert.equal(await field('customer').isDisabled(), true);
    await width(page, 55);
    await click('save');
    await wait('writes', '1');
    await idle(page);
    assert.equal(JSON.parse(await field('json').innerText()).components.customer.widthPercent, 55);
}

// The subscriber calls Save synchronously, before the original render can return.
async function withdrawal({ page, click, field, wait }, action) {
    await click('enter');
    await click('edit');
    await width(page, 55);
    await click('arm');
    await click(action);
    await wait('withdrawals', '1');
    if (action === 'unmount') {
        await field('customer').waitFor({ state: 'detached' });
    } else {
        await idle(page);
        await width(page, 75);
        if (action === 'replace') {
            await click('compact-enter');
            await wait('compact-width', '75');
            await click('compact-cancel');
            await idle(page);
        }
    }
    assert.equal(await field('writes').innerText(), '0');
    assert.equal(await field('json').innerText(), '');
}

// The third revision matches the accepted layout, but not the local preview.
async function matchingDelivery({ page, click, field, wait }, action) {
    for (const value of [40, 35]) {
        await idle(page);
        await click('receive');
        await width(page, value);
    }
    await idle(page);
    await click('enter');
    await click('edit');
    await width(page, 55);
    await click('receive');
    await wait('deliveries', '3');
    await field('deferred').waitFor();
    await click(action);
    await idle(page);
    await width(page, 35);
    await field('deferred').waitFor({ state: 'detached' });
    assert.equal(await field('writes').innerText(), action === 'save' ? '1' : '0');
    if (action === 'save')
        assert.equal(JSON.parse(await field('json').innerText()).components.customer.widthPercent, 55);
}

async function deferredVeto({ page, click, field, wait }, veto) {
    await click('enter');
    await click('edit');
    await width(page, 55);
    await click('receive');
    await field('deferred').waitFor();
    await field('veto').selectOption(veto);
    await click('remove');
    await width(page, 75);
    await page.waitForFunction(() => !document.querySelector('.business').inert);
    assert.equal(await field('deferred').isVisible(), true);
    await click('receive');
    await wait('deliveries', '2');
    await width(page, 75);
    await field('veto').selectOption('');
    await width(page, 35);
    await idle(page);
    assert.equal(await field('deferred').count(), 0);
    assert.equal(await field('writes').innerText(), '0');
}

async function compactKeyboard({ page, field, wait }) {
    for (const [prefix, exit] of [['left', 'cancel'], ['right', 'save']]) {
        const id = prefix + '-compact-';
        await page.locator('#' + id + 'enter:enabled').press('Enter');
        await page.waitForFunction(prefix =>
            document.activeElement?.matches('#' + prefix + '-order [role="status"]'), prefix);
        await page.keyboard.press('Tab');
        await focused(page, id + 'half');
        await page.keyboard.press('Enter');
        await wait(id + 'width', '50');
        await field(id + exit).press('Enter');
        await focused(page, id + 'enter');
        await wait(prefix + '-writes', exit === 'save' ? '1' : '0');
    }
}

async function independentEditors({ page, field, click, wait }) {
    await click('left-compact-enter');
    await click('right-compact-enter');
    await wait('right-compact-width', '75');
    const ids = await page.locator('[id]').evaluateAll(nodes => nodes.map(n => n.id));
    assert.equal(new Set(ids).size, ids.length);
    await click('left-compact-half');
    await wait('left-compact-width', '50');
    await click('toggle-customer');
    await field('left-compact-half').waitFor({ state: 'detached' });
    await click('left-compact-replay');
    await wait('left-compact-result', 'The layout changed. Select the field again.');
    assert.equal(await field('left-compact-result').isVisible(), true);
    assert.equal(await field('right-compact-width').innerText(), '75');
    await click('left-compact-cancel');
    await focused(page, 'left-compact-enter');
    assert.equal(await field('right-compact-save').isVisible(), true);
}

async function retireDecision({ page, click, field, wait }) {
    await page.getByText('Experiment controls', { exact: true }).click();
    await field('checklist-note-1').fill('Still staged');
    await field('checklist-note-1').press('Tab');
    await wait('checklist-staged', '1');
    await click('personalize');
    await field('batch-review').waitFor();
    assert.equal(await field('reset').isDisabled(), true);
    await click('checklist-editor');
    await field('batch-review').waitFor({ state: 'detached' });
    assert.equal(await field('checklist-attempts').innerText(), '0');
    assert.equal(await field('checklist-note-1').inputValue(), 'Still staged');
    await click('checklist-editor');
    await click('reset');
    await wait('review-count', '2');
    await click('review-save');
    await field('save-layout').waitFor();
    await wait('checklist-attempts', '1');
    assert.equal(await field('checklist-saved-1').getAttribute('data-note'), 'Still staged');
}

async function resetReadiness({ page, field, click }) {
    await idle(page);
    await field('customer').fill('Draft');
    await click('personalize');
    await field('entry-prompt').waitFor();
    assert.equal(await field('reset').isDisabled(), true);
    await click('stay');
    await field('entry-prompt').waitFor({ state: 'detached' });
    assert.equal(await field('reset').isEnabled(), true);
    await click('reset');
    await field('entry-prompt').waitFor();
    await click('discard');
    await field('cancel-layout').waitFor();
    assert.equal(await field('reset').isEnabled(), true);
}

async function overlayContract({ page, field, click }) {
    const region = page.locator('#second-order [data-sivas-region]');
    const content = region.locator(':scope > [data-sivas-content]');
    const item = content.locator('[data-sivas-section] [data-sivas-group] [data-sivas-fields] [data-sivas-item][data-item=customer]');
    await item.waitFor();
    assert.equal(await item.getAttribute('data-order'), '1');
    // Keep the published hooks but drop the presentation classes before discovery.
    await content.evaluate(root => {
        root.classList.remove('sivas-content');
        root.closest('[data-sivas-region]').classList.remove('sivas-region');
        root.querySelector('[data-sivas-group]').classList.remove('sivas-group');
        root.querySelector('[data-sivas-item]').classList.remove('sivas-item');
    });
    await click('second-personalize');
    const target = region.locator('[data-select-item=customer]');
    await target.click();
    await region.locator('[data-select-item=customer][aria-pressed=true]').waitFor();
    await target.press('Alt+ArrowRight');
    await page.waitForFunction(() =>
        document.querySelector('#second-order [data-item=customer]').dataset.width === '76');
    assert.equal(await page.locator('#first-order [data-item=customer]').getAttribute('data-width'), '75');
    await click('second-cancel-layout');
    assert.equal(await field('second-writes').innerText(), '0');
}

const combined = process.argv.includes('--combined');
const cases = combined ? [
    ['retireDecision', '/checklist/custom', retireDecision],
    ['resetReadiness', '/target', resetReadiness],
    ['overlayContract', '/optional', overlayContract]
] : [
    ...['save', 'cancel'].map(action =>
        ['matching-' + action, '/editor-checks', ctx => matchingDelivery(ctx, action)]),
    ['lateCommands', '/editor-checks', lateCommands],
    ...['remove', 'replace', 'unmount'].map(action =>
        ['withdrawal-' + action, '/editor-checks', ctx => withdrawal(ctx, action)]),
    ...['dirty', 'saving', 'invalid'].map(state =>
        ['deferred-' + state, '/editor-checks', ctx => deferredVeto(ctx, state)]),
    ['compactKeyboard', '/compact-checks', compactKeyboard],
    ['independentEditors', '/compact-checks', independentEditors]
];
const selected = process.argv.slice(2).filter(arg => arg !== '--combined');
run(cases.filter(([name]) => !selected.length || selected.includes(name)));
