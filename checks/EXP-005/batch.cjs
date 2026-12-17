const assert = require('node:assert/strict');
const run = require('../EXP-004/business.cjs');

const note = 'checklist-note-1';
const saved = 'checklist-saved-1';
const original = 'Outer cartons intact';
const revised = 'Seal checked';

async function review({ page, click, field, wait }) {
    await page.getByText('Experiment controls', { exact: true }).click();
    await field(note).fill(revised);
    await field(note).press('Tab');
    await wait('checklist-staged', '1');
    await click('personalize');
    await field('batch-review').waitFor();
    await wait('review-count', '1');
    assert.equal(await field('entry-prompt').count(), 0);
    assert.equal(await field('save-layout').count(), 0);
    assert.equal(await field('checklist-attempts').innerText(), '0');
}

async function stayAndRestore(ctx) {
    const { click, wait, field } = ctx;
    await review(ctx);
    await click('review-keep');
    await field('batch-review').waitFor({ state: 'detached' });
    assert.equal(await field(note).inputValue(), revised);
    await click('reset');
    await wait('review-count', '2');
    await click('review-discard');
    await field('save-layout').waitFor();
    await wait('checklist-staged', '0');
    assert.equal(await field(note).inputValue(), original);
    assert.equal(await field('checklist-attempts').innerText(), '0');
}

async function parentCommit(ctx, result) {
    const { page, click, field, wait } = ctx;
    await review(ctx);
    await click('checklist-pause-save');
    if (result === 'reject') await click('checklist-fail-save');
    await click('review-save');
    await field('checklist-complete-save').waitFor();
    await wait('checklist-attempts', '1');
    assert.equal(await field('save-layout').count(), 0);
    assert.equal(await field(saved).getAttribute('data-note'), original);
    assert.equal(await field(note).isDisabled(), true);
    if (result === 'late') await click('checklist-newer');
    await click('checklist-complete-save');
    await field('checklist-complete-save').waitFor({ state: 'detached' });
    await wait('checklist-batches', result === 'reject' ? '0' : '1');
    assert.equal(await field(saved).getAttribute('data-note'), result === 'reject' ? original : revised);
    if (result === 'confirm') {
        await field('save-layout').waitFor();
        await wait('checklist-staged', '0');
        await click('cancel-layout');
    } else {
        await wait('checklist-staged', '1');
        assert.equal(await field(note).inputValue(), result === 'late' ? 'Late inspection' : revised);
    }
    await page.waitForFunction(() => {
        const region = document.querySelector('fieldset.business');
        return !region.inert && !region.disabled;
    });
    assert.equal(await field('save-layout').count(), 0);
    assert.equal(await field('review-count').innerText(), '1');
    assert.equal(await field('checklist-attempts').innerText(), '1');
}

async function deferredDuringReview(ctx, duringPreview) {
    const { click, field, wait, page } = ctx;
    // Count actual preview transitions and visible widths across the keyed form replacement.
    await field(note).waitFor();
    await page.evaluate(() => {
        let preview = false;
        const observed = window.layoutChanges = { entries: 0, widths: [] };
        const sample = () => {
            const active = !!document.getElementById('save-layout');
            if (active && !preview) observed.entries++;
            preview = active;
            const width = document.querySelector('[data-item="checklist-note-1"]')?.dataset.width;
            if (width && observed.widths.at(-1) !== width) observed.widths.push(width);
        };
        sample();
        new MutationObserver(sample).observe(document.body, {
            subtree: true, childList: true, attributes: true, attributeFilter: ['data-width']
        });
    });
    const deliver = async () => {
        await click('checklist-narrow');
        await click('checklist-external');
        await wait('checklist-deliveries', '2');
        await field('deferred').waitFor();
        assert.equal(await page.locator('[data-item="' + note + '"]').getAttribute('data-width'), '50');
    };
    await review(ctx);
    if (!duringPreview) await deliver();
    await click('review-save');
    await field('save-layout').waitFor();
    if (duringPreview) await deliver();
    await click(duringPreview ? 'save-layout' : 'cancel-layout');
    await page.locator('[data-item="' + note + '"][data-width="75"]').waitFor();
    await page.waitForFunction(() => !document.querySelector('fieldset.business').inert);
    await wait('checklist-batches', '1');
    assert.equal(await field('review-count').innerText(), '1');
    assert.equal(await field('checklist-attempts').innerText(), '1');
    assert.deepEqual(await page.evaluate(() => window.layoutChanges), { entries: 1, widths: ['50', '75'] });
}

run([
    ['Custom review can decline or restore without submitting', stayAndRestore],
    ['Custom review waits for a successful parent commit', ctx => parentCommit(ctx, 'confirm')],
    ['Custom review preserves a rejected batch', ctx => parentCommit(ctx, 'reject')],
    ['Newer staged changes prevent preview after confirmation', ctx => parentCommit(ctx, 'late')],
    ['Latest delivery during custom review waits for Cancel', ctx => deferredDuringReview(ctx, false)],
    ['Latest delivery during custom preview waits for Save', ctx => deferredDuringReview(ctx, true)]
].map(([name, test]) => [name, '/checklist/custom', test]));
