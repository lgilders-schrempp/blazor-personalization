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

run([
    ['Old discard preserves later input', '/', ctx => lateChoice(ctx, 'personalize', 'discard', true)],
    ['Old save cannot commit revised fields', '/', ctx => lateChoice(ctx, 'personalize', 'save-order', false)],
    ['Old navigation cannot replace a revised order', '/', ctx => lateChoice(ctx, 'next-record', 'discard', false)]
]);
