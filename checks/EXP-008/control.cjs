// Diagnostic controls on the unadapted picker. These reproduce limitations,
// never acceptance criteria for the guarded application.
const { assert, run } = require('./browser.cjs');

async function popupEscapes({ field, call, wait, open, popup, day }) {
    await open();
    // A non-pointer entry does not run Radzen's outside-mousedown dismissal.
    await call('#first-personalize');
    await field('#first-cancel-layout').waitFor();
    assert.equal(await field('#first-order [data-sivas-content]').evaluate(e => e.inert), true);
    assert.ok(await popup.isVisible());
    await day('2026-12-23').click();
    await wait('[data-value]', '2026-12-23');
    await wait('[data-changes]', 1);
    await wait('[data-saves]', 0);
}

async function incomplete({ date, wait }) {
    await date.fill('2026-1');
    await date.press('Tab');
    await wait('[data-value]', '2026-01-01');
    assert.equal(await date.inputValue(), '2026-01-01');
}

run([
    ['unadapted popup changes a locked record', '/control', popupEscapes],
    ['unadapted incomplete date normalizes on blur', '/control', incomplete]
]);
