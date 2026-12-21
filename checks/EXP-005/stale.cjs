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
    if (firstCall) {
        // A later click in the same form cannot overwrite the first action's stamp.
        await field('restore').evaluate(restore => {
            const button = document.createElement('button');
            button.type = 'button';
            restore.after(button);
            button.click();
            button.remove();
        });
    }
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

async function unrelatedChange({ page, click, field, wait }, custom, partial) {
    await page.getByText('Experiment controls', { exact: true }).click();
    const units = field('checklist-quantity-1');
    const note = field('checklist-note-1');
    // 012 can send a native change on blur without changing the model value 12.
    // focus() can return while the form is still disabled during startup.
    await page.locator('#checklist-quantity-1:enabled').waitFor();
    await units.focus();
    assert.ok(await units.evaluate(input => input === document.activeElement));
    await page.keyboard.press('Control+a');
    await page.keyboard.type(partial ? '-' : '012');
    await click('personalize');
    const prompt = field(custom ? 'batch-review' : 'entry-prompt');
    await prompt.waitFor();
    await click('checklist-newer');
    await wait('checklist-staged', '1');
    assert.equal(await units.evaluate(input => input.validity.badInput), partial);
    assert.equal(await note.inputValue(), 'Late inspection');
    await click(custom ? 'review-discard' : 'discard');
    await prompt.waitFor({ state: 'detached' });
    assert.equal(await note.inputValue(), 'Late inspection');
    assert.equal(await field('checklist-staged').innerText(), '1');
    assert.equal(await field('checklist-status').innerText(), 'Ready to edit');
    assert.equal(await field('save-layout').count(), 0);

    await click('personalize');
    await click(custom ? 'review-discard' : 'discard');
    await field('save-layout').waitFor();
    assert.equal(await note.inputValue(), 'Outer cartons intact');
    assert.equal(await units.inputValue(), '12');
    assert.equal(await field('checklist-attempts').innerText(), '0');
}

async function originalBlur({ field, click, wait }) {
    await field('reference').fill('Still focused');
    await click('personalize');
    await field('entry-prompt').waitFor();
    assert.equal(await field('reference').evaluate(input => input === document.activeElement), true);
    await click('save-order');
    await wait('mode', 'Preview');
    assert.equal(await field('reference').inputValue(), 'Still focused');
    assert.equal(await field('submits').innerText(), '1 / 0');
}

run([
    ['Partial number cannot authorize another field change', '/checklist', ctx => unrelatedChange(ctx, false, true)],
    ['Custom review preserves unrelated changes', '/checklist/custom', ctx => unrelatedChange(ctx, true, true)],
    ['Equivalent number cannot authorize another field change', '/checklist', ctx => unrelatedChange(ctx, false, false)],
    ['Original blur still authorizes Save', '/', originalBlur],
    ['Another button cannot replace the Restore revision', '/order/block', ctx => delayedRestore(ctx, true)],
    ['Restore preserves edits before locking', '/order/block', ctx => delayedRestore(ctx, false)],
    ['Old discard preserves later input', '/', ctx => lateChoice(ctx, 'personalize', 'discard', true)],
    ['Old save cannot commit revised fields', '/', ctx => lateChoice(ctx, 'personalize', 'save-order', false)],
    ['Old navigation cannot replace a revised order', '/', ctx => lateChoice(ctx, 'next-record', 'discard', false)]
]);
