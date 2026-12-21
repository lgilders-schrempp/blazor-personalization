// The same partial value must obey the application's selected policy in
// a plain EditForm and a personalized one. No adapter decides completeness.
const { assert, run } = require('./browser.cjs');

async function compare({ page, date, click, field, wait }, strict) {
    const name = strict ? 'strict' : 'default';
    const result = strict ? '2026-12-21/0' : '2026-01-01/1';
    const displayed = strict ? '2026-1' : '2026-01-01';
    async function enter(input) {
        await input.fill('2026-1');
        await input.press('Tab');
        if (strict) await field('[data-date-error]').waitFor();
        else await page.waitForFunction(id => document.getElementById(id)?.value === '2026-01-01',
            await input.getAttribute('id'));
        assert.equal(await input.inputValue(), displayed);
        assert.equal(await input.evaluate(el => el.validity.customError), strict);
    }

    await enter(date);
    await wait('[data-value]', result.split('/')[0]);
    await wait('[data-changes]', result.split('/')[1]);
    await click('[data-submit]');
    if (strict) {
        await field('[data-input-blocked]').waitFor();
        await wait('[data-saves]', 0);
        await click('#first-personalize');
        await click('#first-stay');
        assert.equal(await date.inputValue(), displayed);
    } else {
        await wait('[data-saves]', 1);
        await wait('[data-saved]', displayed);
        assert.equal(await field('[data-date-error]').count(), 0);
    }

    await page.goto(new URL('/date-policies', page.url()).href);
    assert.equal(await field('[data-sivas-business]').count(), 0);
    await enter(field('#' + name));
    await wait('#' + name + '-result', result);
}

run([
    ['vendorNormalization', '/default', ctx => compare(ctx, false)],
    ['applicationRejection', '/', ctx => compare(ctx, true)]
]);
