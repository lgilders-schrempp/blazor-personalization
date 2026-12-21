const { assert, run } = require('./browser.cjs');
const initial = '2026-12-21';
const changed = '2026-12-23';
const item = '[data-sivas-item][data-item=deliveryDate]';
const selector = '[data-select-item=deliveryDate]';
const editable = '#first-order [data-sivas-content]:not([disabled]):not([inert])';

async function counters({ field }, changes, submits = 0, saves = 0, writes = 0) {
    for (const [name, value] of Object.entries({ changes, submits, saves, writes })) {
        assert.equal(await field('#first-order [data-' + name + ']').textContent(), String(value), name);
    }
}

async function edit({ date }, value) {
    await date.fill(value);
    await date.press('Tab');
}

async function unlocked({ field }) {
    await field(editable).waitFor();
    await field('#first-deliveryDate:enabled').waitFor();
}

async function ordinary(ctx) {
    const { click, date, wait, field } = ctx;
    assert.equal(await date.inputValue(), initial);
    await edit(ctx, changed);
    await wait('[data-value]', changed);
    await wait('[data-completed]', 1);
    await click('[data-submit]');
    await wait('[data-saved]', changed);
    await counters(ctx, 1, 1, 1);
    await unlocked(ctx);
    await click('summary');
    await click('[data-readonly]');
    await field('#first-deliveryDate[readonly]').waitFor();
    await date.press('Alt+ArrowDown');
    await date.press('4');
    if (await ctx.trigger.count()) await ctx.trigger.click();
    await click('[data-readonly]');
    await field('#first-deliveryDate:not([readonly])').waitFor();
    await click('[data-disabled]');
    await field('#first-deliveryDate:disabled').waitFor();
    assert.equal(await ctx.popup.isVisible(), false);
    await click('[data-disabled]');
    await unlocked(ctx);
    assert.equal(await date.inputValue(), changed);
    await counters(ctx, 1, 1, 1);
}

async function invalidOrder(ctx) {
    const { click, field, wait } = ctx;
    const quantity = field('#first-quantity');
    await quantity.fill('0');
    await quantity.press('Tab');
    await edit(ctx, changed);
    await wait('[data-value]', changed);
    await click('[data-submit]');
    await wait('[data-submits]', 1);
    await unlocked(ctx);
    await counters(ctx, 1, 1);
    assert.equal(await field('[data-saved]').textContent(), initial);
    assert.ok((await field('[data-status]').textContent()).length > 0);
    await quantity.fill('5');
    await quantity.press('Tab');
    await click('[data-submit]');
    await wait('[data-saved]', changed);
    await counters(ctx, 1, 2, 1);
}

async function clear(ctx) {
    if (await ctx.trigger.count()) await ctx.click('.rz-dropdown-clear-icon');
    else await edit(ctx, '');
    await ctx.wait('[data-value]', 'Empty');
    await ctx.click('[data-submit]');
    await ctx.wait('[data-submits]', 1);
    await ctx.field(item + ' .validation-message:visible').waitFor();
}

async function validation(ctx) {
    await clear(ctx);
    await counters(ctx, 1, 1);
    await unlocked(ctx);
    await edit(ctx, changed);
    await ctx.wait('[data-value]', changed);
    await ctx.field(item + ' .validation-message:visible').waitFor({ state: 'hidden' });
    await ctx.click('[data-submit]');
    await ctx.wait('[data-saved]', changed);
    await counters(ctx, 2, 2, 1);
}

async function guardedEntry(ctx) {
    const { click, field, wait } = ctx;
    await edit(ctx, changed);
    await wait('[data-value]', changed);
    await click('#first-personalize');
    await click('#first-stay');
    await field('#first-entry-prompt').waitFor({ state: 'detached' });
    await wait('[data-value]', changed);
    await click('#first-personalize');
    await click('#first-save-record');
    await field(selector).waitFor();
    await wait('[data-saved]', changed);
    await click('#first-cancel-layout');
    await unlocked(ctx);
    await counters(ctx, 1, 0, 1);
}

async function layout(ctx) {
    const { click, field, page, date, wait } = ctx;
    await click('summary');
    await click('#first-personalize');
    await click(selector);
    await field('[data-edit=width]').fill('40');
    await field('[data-edit=width]').press('Enter');
    await field(item + '[data-width="40"]').waitFor();
    await field('[data-edit=group]').selectOption('shipping');
    const moved = '[data-group=shipping] ' + item;
    await field(moved).waitFor();
    assert.equal(await field(moved + ' label[for=first-deliveryDate]').count(), 1);
    assert.equal(await field('#first-deliveryDate').count(), 1);
    assert.ok(await date.isDisabled());
    await date.evaluate(input => input.dispatchEvent(new Event('change', { bubbles: true })));
    await page.evaluate(() => document.querySelector('form').requestSubmit());
    await click('#first-save-layout');
    await wait('[data-writes]', 1);
    await unlocked(ctx);
    const json = JSON.parse(await field('[data-json]').textContent());
    assert.deepEqual(json, { version: 1, components: { deliveryDate: { container: 'shipping', widthPercent: 40 } } });
    await counters(ctx, 0, 0, 0, 1);
    await click('#first-reset');
    await field('[data-group=details] ' + item + '[data-width="50"]').waitFor();
    await click('#first-cancel-layout');
    await unlocked(ctx);
    await field(moved + '[data-width="40"]').waitFor();
    await click('[data-receive]');
    await field('[data-group=details] ' + item + '[data-width="40"]').waitFor();
    await click('[data-replay]');
    await field(moved + '[data-width="40"]').waitFor();
    await unlocked(ctx);
    await counters(ctx, 0, 0, 0, 1);
    await clear(ctx);
    assert.equal(await field(moved + ' .validation-message:visible').count(), 1);
    await unlocked(ctx);
    await edit(ctx, changed);
    await wait('[data-value]', changed);
    await click('[data-submit]');
    await wait('[data-saved]', changed);
    await counters(ctx, 2, 2, 1, 1);
}

// The same application callback must veto both entry routes, including
// native inputs whose binding does not wait for an asynchronous handler.
async function pendingChange(ctx) {
    const { click, field, wait } = ctx;
    await click('summary');
    await click('[data-pause]');
    await edit(ctx, changed);
    await field('[data-finish]:enabled').waitFor();
    await wait('[data-value]', changed);
    await click('[data-submit]');
    await field('[data-input-blocked]').waitFor();
    await counters(ctx, 1);
    await click('[data-receive]');
    await field('#first-deferred').waitFor();
    await click('#first-personalize');
    await field('[data-input-blocked]').waitFor({ state: 'detached' });
    await click('#first-save-record');
    await field('[data-input-blocked]').waitFor();
    assert.equal(await field('#first-cancel-layout').count(), 0);
    assert.equal(await field(item).getAttribute('data-width'), '50');
    await wait('[data-saved]', initial);
    await wait('[data-completed]', 0);
    await counters(ctx, 1);
    await click('[data-finish]');
    await wait('[data-completed]', 1);
    await click('#first-stay');
    await field('#first-entry-prompt').waitFor({ state: 'detached' });
    await unlocked(ctx);
    await counters(ctx, 1);
    await click('[data-submit]');
    await wait('[data-saved]', changed);
    await field(item + '[data-width="40"]').waitFor();
    await counters(ctx, 1, 1, 1);
}

async function nativeReplacement(ctx) {
    const { click, field, wait } = ctx;
    await click('summary');
    await click('[data-pause]');
    await edit(ctx, changed);
    await field('[data-finish]:enabled').waitFor();
    await click('[data-replace]');
    await wait('[data-value]', '2026-12-22');
    await click('#first-personalize');
    await click('#first-cancel-layout');
    await unlocked(ctx);
    await click('[data-finish]');
    await field('[data-finish]:disabled').waitFor();
    await click('[data-submit]');
    await wait('[data-saves]', 1);
    await wait('[data-saved]', '2026-12-22');
    await wait('[data-completed]', 0);
}

async function queued(ctx) {
    const { click, field, wait } = ctx;
    await click('summary');
    await edit(ctx, changed);
    await wait('[data-value]', changed);
    await click('[data-receive]');
    await field('#first-deferred').waitFor();
    await click('#first-personalize');
    await field('#first-stay').waitFor();
    await click('[data-toggle]');
    await field('#first-stay').waitFor({ state: 'detached' });
    assert.equal(await field(item).getAttribute('data-width'), '50');
    assert.equal(await ctx.date.inputValue(), changed);
    await click('[data-submit]');
    await field(item + '[data-width="40"]').waitFor();
    await wait('[data-saved]', changed);
    await counters(ctx, 1, 1, 1);
}

// Both RCL editors keep their bindings with no configurator mounted.
async function sharedEditors(ctx) {
    const { click, field, open, day, wait } = ctx;
    await click('summary');
    await click('[data-toggle]');
    await field('#first-personalize').waitFor({ state: 'detached' });
    const carrier = field('#first-carrier.rz-textbox');
    const error = field('[data-item=carrier] .validation-message');
    await carrier.fill('');
    await carrier.press('Tab');
    await error.waitFor();
    await carrier.fill('West Freight');
    await carrier.press('Tab');
    await error.waitFor({ state: 'hidden' });
    await click('[data-receive]');
    await field('#first-deferred').waitFor();
    await open();
    await day(changed).click();
    await wait('[data-completed]', 1);
    await click('[data-submit]');
    await wait('[data-saved]', changed);
    await field(item + '[data-width="40"]').waitFor();
    await unlocked(ctx);
    assert.equal(await carrier.inputValue(), 'West Freight');
    await counters(ctx, 1, 1, 1);
}

const cases = [['sharedEditors', '/', sharedEditors], ['nativeReplacement', '/native', nativeReplacement]];
for (const path of ['/native', '/']) {
    for (const test of [ordinary, validation, invalidOrder, guardedEntry, layout, queued, pendingChange]) {
        cases.push([(path === '/' ? 'radzen-' : 'native-') + test.name, path, test]);
    }
}
run(cases);
