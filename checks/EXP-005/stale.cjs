const assert = require('node:assert/strict');
const run = require('../EXP-004/business.cjs');

async function lateChoice({ page, click, field, wait }, trigger, choice, buffered) {
    await field('reference').fill('First edit');
    await field('reference').press('Tab');
    await click(trigger);
    await field('entry-prompt').waitFor();
    await field('reference').fill('Later edit');
    if (!buffered) await field('reference').press('Tab');
    await click(choice);
    await field('entry-prompt').waitFor({ state: 'detached' });
    await page.waitForFunction(() => !document.querySelector('[data-sivas-record]').inert);
    assert.equal(await field('reference').inputValue(), 'Later edit');
    assert.equal(await field('submits').innerText(), '0 / 0');
    assert.equal(await field('mode').innerText(), 'Editing');
    assert.equal(await page.locator('.inspector').getAttribute('data-record'), '1');
    await click('personalize');
    await click('save-order');
    await wait('mode', 'Preview');
    assert.equal(await field('submits').innerText(), '1 / 0');
    assert.equal(await field('reference').inputValue(), 'Later edit');
}

// Pause either the first browser round trip or the final lock itself.
async function delayedRestore({ page, click, field, wait }, firstCall) {
    await page.route(url => url.pathname.endsWith('/SivasPersonalization.razor.js') && !url.search,
        route => route.fulfill({ contentType: 'text/javascript', body: `
            import * as guard from './SivasPersonalization.razor.js?original';
            export * from './SivasPersonalization.razor.js?original';
            async function pause() {
                if (window.holdRestore) {
                    window.holdRestore = false;
                    await new Promise(resolve => window.resumeRestore = resolve);
                }
            }
            export async function editStamp(...args) {
                if (window.delayStamp) await pause();
                return guard.editStamp(...args);
            }
            export async function tryLock(...args) {
                await pause();
                return window.lockResult = guard.tryLock(...args);
            }` }));
    await page.reload();
    await wait('resolutions', '1');
    await field('reference').fill('Edited order');
    await field('reference').press('Tab');
    await page.waitForFunction(() => document.querySelector('.inspector').dataset.reference === 'Edited order');
    await page.evaluate(delay => {
        window.holdRestore = true;
        window.delayStamp = delay;
    }, firstCall);
    await click('restore');
    await page.waitForFunction(() => !!window.resumeRestore);
    await field('reference').fill('Typed after Restore');
    await page.evaluate(() => window.resumeRestore());
    await page.waitForFunction(() => window.lockResult !== undefined);
    assert.equal(await page.evaluate(() => window.lockResult), false);
    await page.getByText('Experiment controls', { exact: true }).click();
    await click('external-echo');
    await wait('external-deliveries', '1');
    assert.equal(await field('reference').inputValue(), 'Typed after Restore');
    assert.equal(await field('status').innerText(), 'Ready to edit');

    await click('restore');
    await wait('status', 'Changes discarded');
    assert.equal(await field('reference').inputValue(), 'PO-7812');
    assert.equal(await field('submits').innerText(), '0 / 0');
}

run([
    ['Restore preserves edits before its first round trip', '/order/block', ctx => delayedRestore(ctx, true)],
    ['Restore preserves edits before locking', '/order/block', ctx => delayedRestore(ctx, false)],
    ['Old discard preserves later input', '/', ctx => lateChoice(ctx, 'personalize', 'discard', true)],
    ['Old save cannot commit revised fields', '/', ctx => lateChoice(ctx, 'personalize', 'save-order', false)],
    ['Old navigation cannot replace a revised order', '/', ctx => lateChoice(ctx, 'next-record', 'discard', false)]
]);
