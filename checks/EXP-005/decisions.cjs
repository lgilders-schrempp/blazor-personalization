const assert = require('node:assert/strict');
const run = require('../EXP-004/business.cjs');

const route = '/decision-checks';
const reference = 'decision-reference';
const initial = 'Dock 3';
const draft = 'North ramp';

async function editDraft({ field, wait }) {
    await field(reference).fill(draft);
    await field(reference).press('Tab');
    await wait('decision-saved', initial);
}

async function requestDecision({ field, click, wait }, counts) {
    await click('personalize');
    await field('decision-dialog').waitFor();
    await wait('decision-counts', counts);
    assert.equal(await field('entry-prompt').count(), 0);
    assert.equal(await field('save-layout').count(), 0);
}

async function expectEditing({ page, field }, expected) {
    await page.waitForFunction(id => {
        const input = document.getElementById(id);
        const region = input?.closest('fieldset.business');
        return region && !region.disabled && !region.inert;
    }, reference);
    assert.equal(await field('save-layout').count(), 0);
    assert.equal(await field(reference).inputValue(), expected);
}

async function cleanEntry(ctx) {
    const { click, field, wait } = ctx;
    await click('personalize');
    await field('save-layout').waitFor();
    await wait('decision-counts', '0 / 0 / 0 / 0');
    assert.equal(await field('decision-dialog').count(), 0);
    assert.equal(await field(reference).isDisabled(), true);
    await click('cancel-layout');
    await expectEditing(ctx, initial);
}

async function confirmedSave(ctx) {
    const { click, field, wait } = ctx;
    await editDraft(ctx);
    await requestDecision(ctx, '1 / 0 / 0 / 0');

    // Keep the application decision pending across ordinary business actions and Reset.
    assert.equal(await field(reference).isDisabled(), false);
    await click('decision-submit');
    await click('decision-restore');
    assert.equal(await field('reset').isDisabled(), true);
    // A stale event already on its way must still be rejected by the owner.
    await field('reset').dispatchEvent('click');
    await wait('decision-counts', '1 / 0 / 0 / 0');
    await expectEditing(ctx, draft);

    await click('decision-save');
    await field('save-layout').waitFor();
    await wait('decision-counts', '1 / 1 / 1 / 0');
    await wait('decision-saved', draft);
    await click('cancel-layout');
    await expectEditing(ctx, draft);
}

async function confirmedDiscard(ctx) {
    const { click, field, wait } = ctx;
    await editDraft(ctx);
    await requestDecision(ctx, '1 / 0 / 0 / 0');
    await click('decision-discard');
    await field('save-layout').waitFor();
    await wait('decision-counts', '1 / 1 / 0 / 1');
    assert.equal(await field(reference).inputValue(), initial);
    await click('cancel-layout');
    await expectEditing(ctx, initial);
}

async function declinedAndRetried(ctx) {
    const { click, field, wait } = ctx;
    await editDraft(ctx);
    await requestDecision(ctx, '1 / 0 / 0 / 0');
    await click('decision-decline');
    await wait('decision-counts', '1 / 1 / 0 / 0');
    await expectEditing(ctx, draft);
    await click('decision-retry');
    await wait('decision-retries', '1');
    await wait('decision-counts', '1 / 1 / 0 / 0');
    await expectEditing(ctx, draft);

    await field(reference).fill('Ramp 5');
    await click('decision-submit');
    await wait('decision-counts', '1 / 1 / 1 / 0');
    await wait('decision-saved', 'Ramp 5');
    await expectEditing(ctx, 'Ramp 5');
}

async function missingAcceptance(ctx) {
    const { click, field, wait } = ctx;
    await editDraft(ctx);
    await requestDecision(ctx, '1 / 0 / 0 / 0');
    await click('decision-stage');
    await wait('decision-counts', '1 / 1 / 1 / 0');
    await wait('decision-saved', initial);
    await expectEditing(ctx, draft);

    await requestDecision(ctx, '2 / 1 / 1 / 0');
    await click('decision-save');
    await field('save-layout').waitFor();
    await wait('decision-counts', '2 / 2 / 2 / 0');
    await wait('decision-saved', draft);
}

async function replacement(ctx) {
    const { click, field, wait } = ctx;
    await editDraft(ctx);
    await requestDecision(ctx, '1 / 0 / 0 / 0');
    await click('decision-replace');
    await wait('decision-record', 'B');
    await expectEditing(ctx, 'Dock 7');
    await click('decision-replace');
    await wait('decision-record', 'A');
    await field(reference).fill('Replacement draft');
    await field(reference).press('Tab');

    await click('decision-save');
    await wait('decision-counts', '1 / 1 / 0 / 0');
    await wait('decision-saved', initial);
    await expectEditing(ctx, 'Replacement draft');
    await requestDecision(ctx, '2 / 1 / 0 / 0');
    await click('decision-save');
    await field('save-layout').waitFor();
    await wait('decision-counts', '2 / 2 / 1 / 0');
    await wait('decision-saved', 'Replacement draft');
}

async function newerUnblurredEdit(ctx) {
    const { click, field, wait } = ctx;
    await editDraft(ctx);
    await requestDecision(ctx, '1 / 0 / 0 / 0');
    await field(reference).fill('Entered after the decision');
    await click('decision-discard');
    await wait('decision-counts', '1 / 1 / 0 / 0');
    await expectEditing(ctx, 'Entered after the decision');
    assert.equal(await field(reference).evaluate(input => document.activeElement === input), true);
    await click('decision-submit');
    await wait('decision-counts', '1 / 1 / 1 / 0');
    await wait('decision-saved', 'Entered after the decision');
}

async function partialNumber(ctx) {
    const { click, field, wait } = ctx;
    await field('decision-units').fill('');
    await field('decision-units').press('-');
    assert.equal(await field('decision-units').evaluate(input => input.validity.badInput), true);
    await requestDecision(ctx, '1 / 0 / 0 / 0');
    await click('decision-save');
    await wait('decision-counts', '1 / 1 / 0 / 0');
    await wait('decision-saved-units', '12');
    await expectEditing(ctx, initial);
    assert.equal(await field('decision-units').evaluate(input => input.validity.badInput), true);

    await requestDecision(ctx, '2 / 1 / 0 / 0');
    await click('decision-discard');
    await field('save-layout').waitFor();
    await wait('decision-counts', '2 / 2 / 0 / 1');
    assert.equal(await field('decision-units').inputValue(), '12');
}

async function uncorrectedBrowserInput(ctx) {
    const { click, field, wait } = ctx;
    await field('decision-units').fill('');
    await field('decision-units').press('-');
    await requestDecision(ctx, '1 / 0 / 0 / 0');
    await click('decision-unrestored');
    await wait('decision-counts', '1 / 1 / 0 / 0');
    await expectEditing(ctx, initial);
    assert.equal(await field('decision-units').evaluate(input => input.validity.badInput), true);
    await requestDecision(ctx, '2 / 1 / 0 / 0');
    await click('decision-discard');
    await field('save-layout').waitFor();
    assert.equal(await field('decision-units').inputValue(), '12');
}

async function disposedEditor(ctx) {
    const { click, field, wait } = ctx;
    await editDraft(ctx);
    await requestDecision(ctx, '1 / 0 / 0 / 0');
    await click('decision-toggle');
    await field(reference).waitFor({ state: 'detached' });
    await click('decision-save');
    await wait('decision-counts', '1 / 1 / 0 / 0');
    await wait('decision-saved', initial);
    await click('decision-toggle');
    await expectEditing(ctx, draft);
    await requestDecision(ctx, '2 / 1 / 0 / 0');
    await click('decision-discard');
    await field('save-layout').waitFor();
    await wait('decision-counts', '2 / 2 / 0 / 1');
}

async function refreshedDraft(ctx, standard) {
    const { click, field, wait } = ctx;
    if (standard) await click('decision-standard');
    await editDraft(ctx);
    await click('personalize');
    const prompt = field(standard ? 'entry-prompt' : 'decision-dialog');
    await prompt.waitFor();
    await click('decision-refresh');
    await ctx.page.waitForFunction(id => document.getElementById(id)?.value === 'Refreshed draft', reference);
    await expectEditing(ctx, 'Refreshed draft');
    assert.equal(await field('decision-record').innerText(), 'A');
    if (standard) {
        assert.equal(await prompt.count(), 0, 'A draft replacement retires the old prompt');
    } else {
        // A custom dialog can still deliver a late answer after its request expires.
        await click('decision-discard');
        await prompt.waitFor({ state: 'detached' });
    }
    assert.equal(await field('decision-counts').innerText(), standard ? '0 / 0 / 0 / 0' : '1 / 1 / 0 / 0');
    await expectEditing(ctx, 'Refreshed draft');
    await click('personalize');
    await click(standard ? 'discard' : 'decision-discard');
    await field('save-layout').waitFor();
    assert.equal(await field(reference).inputValue(), initial);
    assert.equal(await field('decision-counts').innerText(), standard ? '0 / 0 / 0 / 1' : '2 / 2 / 0 / 1');
}

run([
    ['Draft replacement retires the standard prompt', ctx => refreshedDraft(ctx, true)],
    ['Draft replacement expires a custom decision', ctx => refreshedDraft(ctx, false)],
    ['An acknowledgement cannot override a partial browser value', uncorrectedBrowserInput],
    ['Clean entry bypasses the resolver', cleanEntry],
    ['Confirmed Save excludes competing actions', confirmedSave],
    ['Confirmed Discard restores the same record', confirmedDiscard],
    ['Declined and expired decisions leave ordinary editing available', declinedAndRetried],
    ['Unacknowledged Save cannot start a preview', missingAcceptance],
    ['Late Save cannot affect a replacement record', replacement],
    ['Late Discard preserves an unblurred edit', newerUnblurredEdit],
    ['Partial number blocks Save and permits Discard', partialNumber],
    ['Late Save cannot affect a disposed editor', disposedEditor]
].map(([name, test]) => [name, route, test]));
