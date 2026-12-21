const assert = require('node:assert/strict');
const run = require('../EXP-004/business.cjs');

const waitWidth = (page, prefix, width) =>
    page.locator('#' + prefix + '-order [data-item="customer"][data-width="' + width + '"]').waitFor();

const unlocked = (page, prefix) => page.waitForFunction(prefix => {
    const region = document.querySelector('#' + prefix + '-order .business');
    return region && !region.disabled && !region.inert;
}, prefix);

async function layoutOnly({ page, click, field, wait }) {
    await unlocked(page, 'plain');
    await waitWidth(page, 'plain', 75);
    assert.equal(await page.locator('#plain-order .actions button, .selection-layer, [id$="personalize"]').count(), 0);
    await click('plain-receive');
    await waitWidth(page, 'plain', 40);
    await unlocked(page, 'plain');
    await field('plain-customer').fill('Revised order');
    await click('plain-submit');
    await wait('plain-saved', 'Revised order');
    await waitWidth(page, 'custom', 75);
    assert.equal(await field('plain-writes').innerText(), '0');
    const assets = await page.evaluate(() => performance.getEntriesByType('resource').map(e => e.name));
    assert.deepEqual(assets.filter(name => /Configurator|SelectionLayer|Radzen/i.test(name)), []);
}

async function deferredInput({ page, click, field, wait }) {
    await unlocked(page, 'plain');
    await field('plain-customer').fill('Pending edit');
    // Keep focus in the editor so the guard sees the edit before Blazor receives change.
    await click('plain-receive');
    await field('plain-deferred').waitFor();
    assert.equal(await field('plain-customer').inputValue(), 'Pending edit');
    assert.equal(await page.locator('#plain-order [role="alert"]').count(), 0);
    await waitWidth(page, 'plain', 75);
    await field('plain-customer').press('Tab');
    await click('plain-submit');
    await wait('plain-saved', 'Pending edit');
    await waitWidth(page, 'plain', 40);
    await unlocked(page, 'plain');
    assert.equal(await field('plain-writes').innerText(), '0');
}

async function replacement({ page, click, field, wait }) {
    await unlocked(page, 'custom');
    await field('custom-customer').fill('Unconfirmed order');
    await click('custom-compact-enter');
    await field('custom-entry-prompt').waitFor();
    assert.equal(await field('custom-compact-half').count(), 0);
    await click('custom-stay');
    await click('custom-compact-enter');
    await click('custom-save-record');
    await wait('custom-saved', 'Unconfirmed order');
    await wait('custom-compact-width', '75');
    assert.equal(await field('custom-customer').isDisabled(), true);
    await click('custom-compact-half');
    await wait('custom-compact-width', '50');
    await waitWidth(page, 'custom', 50);
    await click('custom-compact-replay');
    await wait('custom-compact-result', 'The layout changed. Select the field again.');
    await waitWidth(page, 'custom', 50);
    await click('custom-compact-cancel');
    await unlocked(page, 'custom');
    await waitWidth(page, 'custom', 75);
    assert.equal(await field('custom-writes').innerText(), '0');
    await click('custom-compact-enter');
    await click('custom-compact-reset');
    await wait('custom-compact-width', '100');
    await click('custom-compact-half');
    await wait('custom-compact-width', '50');
    await click('custom-compact-save');
    await wait('custom-writes', '1');
    await unlocked(page, 'custom');
    assert.deepEqual(JSON.parse(await field('custom-json').innerText()),
        { version: 1, components: { customer: { widthPercent: 50 } } });
    await waitWidth(page, 'plain', 75);
    assert.equal(await field('plain-writes').innerText(), '0');
}

// This host includes the default add-on. Both copies use the consumer's declaration.
async function mixedForms({ page, click, field }) {
    await unlocked(page, 'first');
    assert.equal(await field('first-personalize').count(), 0);
    await click('second-personalize');
    await field('second-save-layout').waitFor();
    assert.equal(await field('second-customer').isDisabled(), true);
    assert.equal(await field('first-customer').isEnabled(), true);
    await field('first-customer').fill('Buffered');
    const original = await field('first-customer').elementHandle();
    await click('toggle');
    await field('first-personalize').waitFor();
    assert.equal(await original.evaluate(el => el.isConnected && document.activeElement === el), true);
    await click('first-personalize');
    await field('first-entry-prompt').waitFor();
    await click('toggle');
    await field('first-entry-prompt').waitFor({ state: 'detached' });
    assert.equal(await field('first-customer').inputValue(), 'Buffered');
    assert.equal(await field('second-save-layout').isVisible(), true);
    await click('second-cancel-layout');
    await unlocked(page, 'second');
    assert.equal(await field('first-writes').innerText(), '0');
}

async function revokePreview({ page, click, field }) {
    await unlocked(page, 'first');
    await click('toggle');
    await click('first-personalize');
    await page.locator('#first-order [data-select-item="customer"]').click();
    const width = page.locator('#first-order [data-edit="width"]');
    await width.fill('60');
    await width.press('Enter');
    await waitWidth(page, 'first', 60);
    await click('first-receive');
    await field('first-deferred').waitFor();
    await click('toggle');
    await unlocked(page, 'first');
    await waitWidth(page, 'first', 40);
    assert.equal(await field('first-writes').innerText(), '0');
    assert.equal(await page.locator('#first-order .selection-layer, #first-personalize').count(), 0);
    await click('toggle');
    await click('first-personalize');
    await waitWidth(page, 'first', 40);
    await click('first-cancel-layout');
    await unlocked(page, 'first');
}

// Remove the editor between the browser's positive response and delivery to the owner.
async function revokeDuringCheck({ page, click, field, wait }, confirming) {
    await page.route(url => url.pathname.endsWith('/SivasPersonalization.razor.js') && !url.search,
        route => route.fulfill({ contentType: 'text/javascript', body: `
            import * as guard from './SivasPersonalization.razor.js?original';
            export * from './SivasPersonalization.razor.js?original';
            async function hold(result, stage) {
                if (result && window.pauseStage === stage) {
                    window.pauseStage = null;
                    await new Promise(resolve => window.resumeCheck = resolve);
                }
                return result;
            }
            export const tryLock = (...args) => hold(guard.tryLock(...args), 'entry');
            export const confirmed = (...args) => hold(guard.confirmed(...args), 'confirmation');
        ` }));
    await page.reload();
    await unlocked(page, 'first');
    await click('toggle');
    await page.evaluate(stage => window.pauseStage = stage, confirming ? 'confirmation' : 'entry');
    if (confirming) {
        await field('first-customer').fill('Business save');
        await field('first-customer').press('Tab');
    }
    await click('first-personalize');
    if (confirming) await click('first-save-record');
    await page.waitForFunction(() => !!window.resumeCheck);
    await click('toggle');
    await field('first-personalize').waitFor({ state: 'detached' });
    // The preview toolbar can already be absent during a pending operation.
    // Wait for a second turn on this form to prove the new definition was applied.
    await click('first-receive');
    await field('first-deferred').waitFor();
    await page.evaluate(() => window.resumeCheck());
    await waitWidth(page, 'first', 40);
    await unlocked(page, 'first');
    await wait('first-saved', confirming ? 'Business save' : 'Alpine Works');
    assert.equal(await field('first-writes').innerText(), '0');
    await click('toggle');
    await click('first-personalize');
    await field('first-save-layout').waitFor();
    await click('first-cancel-layout');
    await unlocked(page, 'first');
}

const combined = process.argv.includes('--combined');
const cases = combined ? [mixedForms, revokePreview,
    function revokeEntry(ctx) { return revokeDuringCheck(ctx, false); },
    function revokeConfirmation(ctx) { return revokeDuringCheck(ctx, true); }]
    : [layoutOnly, deferredInput, replacement];
const selected = process.argv.slice(2).filter(arg => arg !== '--combined');
run(cases.filter(test => !selected.length || selected.includes(test.name))
    .map(test => [test.name, combined ? '/optional' : '/', test]));
