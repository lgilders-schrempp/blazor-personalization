const { assert, run } = require('./browser.cjs');
const initial = '2026-12-21';
const changed = '2026-12-23';
const item = '[data-sivas-item][data-item=deliveryDate]';
const unlocked = '#first-order [data-sivas-content]:not([disabled]):not([inert])';

async function noSave({ field }) {
    for (const name of ['submits', 'saves', 'writes']) {
        assert.equal(await field('#first-order [data-' + name + ']').textContent(), '0', name);
    }
    assert.equal(await field('#first-cancel-layout').count(), 0);
    assert.equal(await field('#first-order [data-saved]').textContent(), initial);
}

// Reproduce the gap before the browser obtains the lease. Use the real click,
// real guard and paused application callback. The popup is outside the form.
async function preLockSelection(ctx) {
    const { page, click, field, open, day, wait } = ctx;
    await page.route(url => url.pathname.endsWith('/SivasPersonalization.razor.js') && !url.search, route =>
        route.fulfill({ contentType: 'text/javascript', body: `
            export * from './SivasPersonalization.razor.js?original';
            import { tryLock as original } from './SivasPersonalization.razor.js?original';
            export function tryLock(...args) {
                if (args[2] === 'save' && window.selectedDay) {
                    window.selectedDay.click();
                    window.selectedDay = null;
                }
                return original(...args);
            }` }));
    await page.reload();
    await field('#first-personalize:enabled').waitFor();
    await field('#first-deliveryDate:enabled').waitFor();
    await click('summary');
    await click('[data-pause]');
    await open();
    await day(changed).evaluate(cell => {
        window.selectedDay = cell;
        document.querySelector('form').requestSubmit();
    });
    await field('[data-finish]:enabled').waitFor();
    await wait('[data-value]', changed);
    await field('[data-input-blocked]').waitFor();
    await field(unlocked).waitFor();
    await noSave(ctx);
    await wait('[data-completed]', 0);
    await click('[data-finish]');
    await wait('[data-completed]', 1);
    await field('#first-deliveryDate:enabled').waitFor();
    await click('[data-submit]');
    await wait('[data-saved]', changed);
    await wait('[data-saves]', 1);
    await wait('[data-changes]', 1);
}

// Delay exactly one mount. A replacement draft must not resume a confirmed
// request while its input is disabled and the adapter outcome is unknown.
async function holdAttachment({ page, field }, mount = 1) {
    await page.route(url => url.pathname.endsWith('/DateInput.razor.js') && !url.search, route =>
        route.fulfill({ contentType: 'text/javascript', body: `
            import { connect as original } from './DateInput.razor.js?original';
            let count = 0;
            export async function connect(host) {
                if (++count === ${mount}) {
                    const success = await new Promise(resolve => window.finishAttachment = resolve);
                    if (!success) throw new Error('Unsupported calendar');
                }
                return original(host);
            }` }));
    await page.reload();
    await field('#first-personalize:enabled').waitFor();
    if (mount === 1) await page.waitForFunction(() => window.finishAttachment != null);
    else await field('#first-deliveryDate:enabled').waitFor();
}

async function connecting(ctx, success) {
    const { page, field, click } = ctx;
    await holdAttachment(ctx);
    await field('#first-deliveryDate:disabled').waitFor();
    await click('[data-submit]');
    await field('[data-input-blocked]').waitFor();
    await noSave(ctx);
    await click('#first-personalize');
    await field('[data-editor-unavailable]').waitFor();
    assert.equal(await field('#first-stay').count(), 0);
    await noSave(ctx);
    await click('summary');
    await click('[data-receive]');
    await field('#first-deferred').waitFor();
    assert.equal(await field(item).getAttribute('data-width'), '50');
    await page.evaluate(ok => window.finishAttachment(ok), success);
    if (success) {
        await field('#first-deliveryDate:enabled').waitFor();
        await field(item + '[data-width="40"]').waitFor();
        await field('#first-deferred').waitFor({ state: 'detached' });
        await click('#first-personalize');
        await field('#first-cancel-layout').waitFor();
    } else {
        await field('[data-date-unavailable]').waitFor();
        await click('[data-submit]');
        await field('[data-input-blocked]').waitFor();
        await field('#first-deferred').waitFor();
        assert.equal(await field(item).getAttribute('data-width'), '50');
        await noSave(ctx);
    }
}

async function discardAttachment(ctx, success) {
    const { page, date, click, field } = ctx;
    await holdAttachment(ctx, 2);
    await date.fill('2026-0');
    await click('#first-personalize');
    await click('#first-discard');
    await page.waitForFunction(() => window.finishAttachment != null);
    await field('#first-deliveryDate:disabled').waitFor();
    assert.ok(await field('[data-sivas-content]').evaluate(e => e.inert));
    await noSave(ctx);
    await page.evaluate(ok => window.finishAttachment(ok), success);
    if (!success) {
        await field('[data-date-unavailable]').waitFor();
        await field(unlocked).waitFor();
        await field('#first-deliveryDate:disabled').waitFor();
        await noSave(ctx);
        await click('[data-submit]');
        await field('[data-input-blocked]').waitFor();
        await noSave(ctx);
        return;
    }
    await click('#first-cancel-layout');
    await field(unlocked).waitFor();
    assert.equal(await date.inputValue(), initial);
    await noSave(ctx);
}

async function pauseCarrier({ click, field, wait }, stage) {
    await click('#first-order summary');
    await field('#first-order [data-text-pause]').selectOption(stage);
    await field('#first-carrier').fill('Held freight');
    await field('#first-carrier').press('Tab');
    await field('#first-order [data-text-finish]:enabled').waitFor();
    await wait('#first-order [data-text-events]', stage === 'binding' ? '1 / 0' : '1 / 1');
}

async function textPending(ctx, stage) {
    const { click, field, wait } = ctx;
    await pauseCarrier(ctx, stage);
    await click('[data-submit]');
    await field('[data-input-blocked]').waitFor();
    await click('[data-receive]');
    await field('#first-deferred').waitFor();
    await click('#first-personalize');
    await click('#first-save-record');
    await field('[data-input-blocked]').waitFor();
    await noSave(ctx);
    await click('#first-stay');
    await click('[data-text-finish]');
    await wait('[data-text-events]', '1 / 1');
    await field('[data-text-finish]:disabled').waitFor();
    await click('[data-submit]');
    await wait('[data-saved-carrier]', 'Held freight');
    await wait('[data-saves]', 1);
    await field(item + '[data-width="40"]').waitFor();
    await wait('[data-text-events]', '1 / 1');
}

async function replaceText(ctx) {
    const { click, wait, open, day, field } = ctx;
    await pauseCarrier(ctx, 'binding');
    await click('[data-replace]');
    await wait('[data-value]', '2026-12-22');
    await field('#first-deliveryDate:enabled').waitFor();
    await click('#first-personalize');
    await click('#first-cancel-layout');
    await field(unlocked).waitFor();
    await click('[data-pause]');
    await open();
    await day(changed).click();
    await field('[data-finish]:enabled').waitFor();
    await click('[data-text-finish]');
    await field('[data-text-finish]:disabled').waitFor();
    await click('[data-submit]');
    await field('[data-input-blocked]').waitFor();
    await wait('[data-saves]', 0);
    await wait('[data-text-events]', '1 / 0');
    await click('[data-finish]');
    await wait('[data-completed]', 1);
    await click('[data-submit]');
    await wait('[data-saved]', changed);
    await wait('[data-saved-carrier]', 'Nord Cargo');
    await wait('[data-saves]', 1);
}

async function fixedLabels({ field, page, click }) {
    const ids = [];
    for (const prefix of ['first', 'second']) {
        const scope = '#' + prefix + '-order ';
        await click(scope + 'summary');
        await click(scope + '[data-fixed]');
        for (const name of ['Fixed text', 'Fixed date']) {
            const label = field(scope + 'label').filter({ hasText: name });
            await label.waitFor();
            const id = await label.evaluate(e => e.control?.id);
            assert.ok(id?.startsWith(prefix + '-'), name);
            assert.equal(await field('#' + id).count(), 1);
            assert.equal(await label.evaluate(e => e.closest('[data-sivas-item]').hasAttribute('data-item')), false);
            await field('#' + id + ':enabled').waitFor();
            await label.click();
            assert.equal(await page.evaluate(() => document.activeElement.id), id);
            ids.push(id);
        }
    }
    assert.equal(new Set(ids).size, 4);
    await click('#first-personalize');
    await click('#first-cancel-layout');
    await field(unlocked).waitFor();
    for (const id of ids)
        assert.equal(await field('label[for="' + id + '"]').evaluate(e => e.control?.id), id);
}

// Completion of one editor must leave other work on this form protected.
// The same local IDs on the second form must remain usable throughout.
async function overlappingEditors(ctx) {
    const { click, field, open, day, wait } = ctx;
    await pauseCarrier(ctx, 'change');
    await click('#first-order [data-pause]');
    await open();
    await day(changed).click();
    await field('#first-order [data-finish]:enabled').waitFor();
    await click('#second-order [data-submit]');
    await wait('#second-order [data-saves]', 1);
    await click('#first-order [data-finish]');
    await wait('#first-order [data-completed]', 1);
    await field('#first-deliveryDate:enabled').waitFor();
    await click('#first-order [data-submit]');
    await field('#first-order [data-input-blocked]').waitFor();
    await noSave(ctx);
    await click('#first-order [data-text-finish]');
    await field('#first-order [data-text-finish]:disabled').waitFor();
    await click('#first-order [data-submit]');
    await wait('#first-order [data-saved-carrier]', 'Held freight');
    await wait('#first-order [data-saved]', changed);
    await wait('#first-order [data-saves]', 1);
}

run([
    ['overlappingEditors', '/pair', overlappingEditors],
    ['failedDiscardAttachment', '/', ctx => discardAttachment(ctx, false)],
    ['preLockSelection', '/', preLockSelection],
    ['connecting', '/', ctx => connecting(ctx, true)],
    ['failedConnection', '/', ctx => connecting(ctx, false)],
    ['discardAttachment', '/', ctx => discardAttachment(ctx, true)],
    ['textBinding', '/', ctx => textPending(ctx, 'binding')],
    ['textChange', '/', ctx => textPending(ctx, 'change')],
    ['replaceText', '/', replaceText],
    ['fixedLabels', '/pair', fixedLabels]
]);
