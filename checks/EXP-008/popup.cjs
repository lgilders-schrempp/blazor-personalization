const { assert, run } = require('./browser.cjs');
const initial = '2026-12-21';
const changed = '2026-12-23';
const item = '[data-sivas-item][data-item=deliveryDate]';
const selector = '[data-select-item=deliveryDate]';
const unlocked = '#first-order [data-sivas-content]:not([disabled]):not([inert])';

async function unchanged({ wait, field }) {
    await wait('#first-order [data-saved]', initial);
    for (const name of ['changes', 'submits', 'saves', 'writes']) {
        assert.equal(await field('#first-order [data-' + name + ']').textContent(), '0', name);
    }
}

async function pickAndDismiss({ page, date, popup, wait, open, day, click }) {
    await date.press('Alt+ArrowDown');
    await popup.waitFor();
    await page.waitForFunction(() => document.activeElement?.closest('.rz-datepicker-popup-container'));
    await page.keyboard.press('Escape');
    await popup.waitFor({ state: 'hidden' });
    await page.waitForFunction(() => document.activeElement?.id === 'first-deliveryDate');
    assert.equal(await date.inputValue(), initial);
    await open();
    await day(changed).click();
    await wait('[data-completed]', 1);
    assert.equal(await date.inputValue(), changed);
    await click('[data-submit]');
    await wait('[data-saved]', changed);
    await wait('[data-changes]', 1);
    await wait('[data-saves]', 1);
}

async function lockPortal(ctx) {
    const { call, field, click, popup, open, day, wait } = ctx;
    await open();
    await call('#first-personalize');
    await field(selector).waitFor();
    await popup.waitFor({ state: 'hidden' });
    assert.equal(await popup.evaluate(el => el.inert), true);
    // Exercise both synthetic click and keyboard delivery against the original portal.
    await day(changed).evaluate(el => {
        el.click();
        el.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, key: 'Enter' }));
    });
    await click(selector);
    await field(selector + '[aria-pressed=true]').waitFor();
    await field(selector).press('Alt+ArrowLeft');
    await field(item + '[data-width="49"]').waitFor();
    await click('#first-reset');
    await field(item + '[data-width="50"]').waitFor();
    await click('#first-cancel-layout');
    await field(unlocked).waitFor();
    await unchanged(ctx);
    await open();
    await day(changed).click();
    await wait('[data-value]', changed);
    await wait('[data-changes]', 1);
}

async function invalid(ctx) {
    const { date, click, field, page, wait } = ctx;
    await click('summary');
    await date.fill('2026-1');
    await click('#first-personalize');
    await click('#first-stay');
    await field('#first-stay').waitFor({ state: 'detached' });
    assert.equal(await date.inputValue(), '2026-1');
    assert.equal(await page.evaluate(() => document.activeElement.id), 'first-deliveryDate');
    await click('#first-personalize');
    await click('#first-save-record');
    await field('[data-input-blocked]').waitFor();
    await click('#first-stay');
    assert.equal(await date.inputValue(), '2026-1');
    await date.fill('2026-02-31');
    await date.press('Enter');
    await date.press('Tab');
    await click('[data-receive]');
    await field('#first-deferred').waitFor();
    assert.equal(await date.inputValue(), '2026-02-31');
    assert.equal(await field(item).getAttribute('data-width'), '50');
    await field('[data-date-error]').waitFor();
    await unchanged(ctx);
    await date.fill(changed);
    await date.press('Tab');
    await wait('[data-value]', changed);
    await click('[data-submit]');
    await field(item + '[data-width="40"]').waitFor();
    await wait('[data-saved]', changed);
    await wait('[data-changes]', 1);
    await field('[data-date-error]').waitFor({ state: 'hidden' });
}

async function correctFromCalendar(ctx) {
    await ctx.date.fill('2026-02-31');
    await ctx.date.press('Tab');
    await ctx.field('[data-date-error]').waitFor();
    await ctx.open();
    await ctx.day(changed).click();
    await ctx.wait('[data-changes]', 1);
    await ctx.field('[data-date-error]').waitFor({ state: 'hidden' });
    await ctx.click('[data-submit]');
    await ctx.wait('[data-saved]', changed);
    await ctx.wait('[data-saves]', 1);
}

async function reselect(ctx) {
    const { date, click, field, page, open, day, popup, wait } = ctx;
    for (const keyboard of [false, true]) {
        await date.fill('2026-02-31');
        await date.press('Tab');
        await field('[data-date-error]').waitFor();
        await click('[data-submit]');
        await date.press('Alt+ArrowDown');
        await page.waitForFunction(() => document.activeElement?.closest('.rz-datepicker-popup-container'));
        await page.keyboard.press('Escape');
        await popup.waitFor({ state: 'hidden' });
        assert.equal(await date.inputValue(), '2026-02-31');
        await open();
        if (keyboard) await day(initial).press('Enter');
        else await day(initial).click();
        await popup.waitFor({ state: 'hidden' });
        await field('[data-date-error]').waitFor({ state: 'hidden' });
        assert.equal(await date.inputValue(), initial);
        assert.equal(await field('[data-sivas-unsettled]').count(), 0);
        await unchanged(ctx);
    }
    await click('[data-submit]');
    await wait('[data-saves]', 1);
    await wait('[data-changes]', 0);
}

async function unavailable(ctx) {
    // Simulate an incompatible vendor DOM contract on the next mount.
    const { page, click, field, wait } = ctx;
    await page.route('**/DateInput.razor.js', route => route.fulfill({
        contentType: 'text/javascript',
        body: "export function connect() { throw new Error('Unsupported calendar'); }"
    }));
    await page.reload();
    await field('[data-date-unavailable]').waitFor();
    await field('#first-deliveryDate:disabled').waitFor();
    await click('#first-personalize');
    await field('[data-editor-unavailable]').waitFor();
    assert.equal(await field('#first-entry-prompt').count(), 0);
    await click('[data-submit]');
    await field('[data-input-blocked]').waitFor();
    assert.equal(await field(selector).count(), 0);
    await wait('[data-value]', initial);
    await unchanged(ctx);
}

async function discard(ctx) {
    const { date, click, field } = ctx;
    await date.fill('2026-0');
    await click('#first-personalize');
    await click('#first-discard');
    await field(selector).waitFor();
    await click('#first-cancel-layout');
    await field(unlocked).waitFor();
    assert.equal(await date.inputValue(), initial);
    await unchanged(ctx);
}

async function pause({ click, open, day, field, wait }) {
    await click('summary');
    await click('[data-pause]');
    await open();
    await day(changed).click();
    await wait('[data-value]', changed);
    await field('[data-finish]:enabled').waitFor();
    await field('[data-date-editor][data-sivas-unsettled]').waitFor();
}

async function pending(ctx) {
    const { click, field, wait } = ctx;
    await pause(ctx);
    await click('#first-personalize');
    await click('#first-save-record');
    await field('[data-input-blocked]').waitFor();
    assert.equal(await field(selector).count(), 0);
    await wait('[data-saves]', 0);
    await click('[data-finish]');
    await wait('[data-completed]', 1);
    await field('[data-date-editor]:not([data-sivas-unsettled])').waitFor();
    await click('#first-stay');
    await click('#first-personalize');
    await click('#first-save-record');
    await field(selector).waitFor();
    await wait('[data-saved]', changed);
    await wait('[data-saves]', 1);
    await wait('[data-changes]', 1);
}

async function retired(ctx, replacement) {
    const { click, field, wait, date } = ctx;
    await pause(ctx);
    await click('[data-receive]');
    await field('#first-deferred').waitFor();
    await click('#first-personalize');
    await field('#first-stay').waitFor();
    await click(replacement ? '[data-replace]' : '[data-toggle]');
    await field('#first-stay').waitFor({ state: 'detached' });
    await click('[data-finish]');
    await field('[data-finish]:disabled').waitFor();
    await field(unlocked).waitFor();
    assert.equal(await field(selector).count(), 0);
    if (replacement) {
        await wait('[data-value]', '2026-12-22');
        await field(item + '[data-width="40"]').waitFor();
        await wait('[data-completed]', 0);
        await click('#first-personalize');
        await field(selector).waitFor();
        assert.equal(await date.inputValue(), '2026-12-22');
    } else {
        await wait('[data-completed]', 1);
        assert.equal(await date.inputValue(), changed);
        assert.equal(await field(item).getAttribute('data-width'), '50');
        await click('[data-submit]');
        await field(item + '[data-width="40"]').waitFor();
        await wait('[data-saved]', changed);
    }
    await wait('[data-writes]', 0);
}

async function independent(ctx) {
    const { click, call, field, open, trigger, popup, day, wait } = ctx;
    await field('#second-deliveryDate:enabled').waitFor();
    await open();
    const id = await trigger.getAttribute('aria-controls');
    const second = field('#second-order .rz-datepicker-trigger');
    assert.notEqual(id, await second.getAttribute('aria-controls'));
    await call('#second-personalize');
    await field('#second-order ' + selector).waitFor();
    assert.equal(await popup.evaluate(e => e.inert), false);
    await day(changed).click();
    await wait('#first-order [data-value]', changed);
    await wait('#second-order [data-changes]', 0);
    await call('#second-cancel-layout');
    await field('#second-personalize:enabled').waitFor();
    await open();
    await call('#mount');
    await field('#first-order').waitFor({ state: 'detached' });
    await field('[id="' + id + '"]').waitFor({ state: 'detached' });
    await second.click();
    await day('2026-12-24').click();
    await wait('#second-order [data-value]', '2026-12-24');
    await wait('#second-order [data-changes]', 1);
    await click('#mount');
    await field('#first-deliveryDate:enabled').waitFor();
    await unchanged(ctx);
}

async function replacement(ctx) {
    const { click, call, field, open, trigger, popup, wait } = ctx;
    await click('summary');
    await open();
    const old = await trigger.getAttribute('aria-controls');
    await call('[data-replace]');
    await wait('[data-value]', '2026-12-22');
    await field('[id="' + old + '"]').waitFor({ state: 'detached' });
    await open();
    assert.notEqual(old, await popup.getAttribute('id'));
    await ctx.day(changed).click();
    await wait('[data-changes]', 1);
    await wait('[data-value]', changed);
}

async function acquisition(ctx) {
    const { page, open, call, day, popup, field, click } = ctx;
    // Pause the return trip after the browser locks the form. The server has
    // not rendered the disabled fieldset or the configurator yet.
    await page.route(url => url.pathname.endsWith('/SivasPersonalization.razor.js') && !url.search, route =>
        route.fulfill({ contentType: 'text/javascript', body: `
            export * from './SivasPersonalization.razor.js?original';
            import { tryLock as original } from './SivasPersonalization.razor.js?original';
            export async function tryLock(...args) {
                const locked = original(...args);
                if (locked && window.holdLock) {
                    window.holdLock = false;
                    await new Promise(resolve => window.resumeLock = resolve);
                }
                return locked;
            }` }));
    await page.reload();
    await field('#first-personalize:enabled').waitFor();
    await field('#first-deliveryDate:enabled').waitFor();
    await open();
    await page.evaluate(() => window.holdLock = true);
    await call('#first-personalize');
    await page.waitForFunction(() => window.resumeLock != null);
    assert.ok(await field('[data-sivas-content]').evaluate(e => e.inert && !e.disabled));
    assert.ok(await popup.evaluate(e => e.inert));
    await day(changed).evaluate(e => e.click());
    await page.evaluate(() => window.resumeLock());
    await field(selector).waitFor();
    await click('#first-cancel-layout');
    await field(unlocked).waitFor();
    await unchanged(ctx);
}

async function reparent(ctx) {
    const { field, page, click, open, popup, trigger, date, wait } = ctx;
    await open();
    const old = await trigger.getAttribute('aria-controls');
    await click('#first-personalize');
    await click(selector);
    await field('[data-edit=group]').selectOption('shipping');
    await field('[data-group=shipping] ' + item).waitFor();
    await click('#first-save-layout');
    await wait('[data-writes]', 1);
    await field(unlocked).waitFor();
    await field('#first-deliveryDate:enabled').waitFor();
    await date.press('Alt+ArrowDown');
    await popup.waitFor();
    assert.equal(await popup.count(), 1);
    assert.equal(await popup.getAttribute('id'), await trigger.getAttribute('aria-controls'));
    if (old !== await popup.getAttribute('id')) assert.equal(await field('[id="' + old + '"]').count(), 0);
    await page.waitForFunction(() => document.activeElement?.closest('.rz-datepicker-popup-container'));
    await ctx.day(changed).click();
    await wait('[data-changes]', 1);
    await click('[data-submit]');
    await wait('[data-saved]', changed);
    await wait('[data-saves]', 1);
}

run([
    ['acquisition', '/', acquisition],
    ['reparent', '/', reparent],
    ['pickAndDismiss', '/', pickAndDismiss],
    ['lockPortal', '/', lockPortal],
    ['invalid', '/', invalid],
    ['correctFromCalendar', '/', correctFromCalendar],
    ['reselect', '/', reselect],
    ['unavailable', '/', unavailable],
    ['discard', '/', discard],
    ['pending', '/', pending],
    ['replacePending', '/', ctx => retired(ctx, true)],
    ['withdrawPending', '/', ctx => retired(ctx, false)],
    ['independent', '/pair', independent],
    ['replaceOpen', '/', replacement]
]);
