// The race fixtures delay the existing browser guard. No test hooks are
// compiled into the framework, application, or vendor controls.
const assert = require('node:assert/strict');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const host = new URL(process.env.EXP_URL || 'http://127.0.0.1:5312');
assert.ok(['localhost', '127.0.0.1', '[::1]'].includes(host.hostname));

const initial = '2026-12-21 · North';
const cases = [];
function test(name, mode, action, diagnostic = false) {
    cases.push({ name, mode, action, diagnostic });
}

function form(page, prefix = 'first') {
    const id = '#' + prefix + '-order';
    const field = selector => page.locator(id).locator(selector);
    const click = selector => field(selector).click();
    const call = selector => field(selector).evaluate(el => el.click());
    const wait = (selector, value) => page.waitForFunction(([selector, value]) =>
        document.querySelector(selector)?.textContent.trim() === value, [id + ' ' + selector, String(value)]);
    const ready = () => field('[data-sivas-content]:not([disabled]):not([inert])').waitFor();
    const queued = () => field('#' + prefix + '-deferred').waitFor();
    const width = value => field('[data-item=deliveryDate][data-width="' + value + '"]').waitFor();
    const input = field('#' + prefix + '-deliveryDate');
    const trigger = kind => field('[aria-haspopup=' + (kind === 'date' ? 'dialog' : 'listbox') + '][aria-controls]').first();

    async function applied(value, usage = '1/1') {
        await field('[data-group=dispatch] [data-item=deliveryDate][data-width="' + value + '"]').waitFor();
        await field('#' + prefix + '-deferred').waitFor({ state: 'detached' });
        await wait('[data-usage]', usage);
        await ready();
    }

    async function open(kind) {
        const button = trigger(kind);
        await button.click();
        const popup = page.locator('[id="' + await button.getAttribute('aria-controls') + '"]');
        await popup.waitFor();
        assert.equal(await popup.evaluate(el => !el.closest('[data-sivas-content]')), true);
        const choice = kind === 'date' ? popup.locator('[id$="-day-2026-12-23"]') :
            popup.getByRole('option', { name: 'South', exact: true });
        await choice.waitFor();
        return { popup, choice };
    }
    return { field, click, call, wait, ready, queued, width, input, applied, open };
}

// Pause after the application readiness decision but before the browser
// takes the lock, or after presentation and before the browser releases it.
async function instrument(page) {
    await page.route(url => url.pathname.endsWith('/SivasPersonalization.razor.js') && !url.search, route =>
        route.fulfill({ contentType: 'text/javascript', body: `
            export * from './SivasPersonalization.razor.js?original';
            import { tryLock as original, release as unlock } from './SivasPersonalization.razor.js?original';
            async function pause(step) {
                if (window.hold !== step) return;
                window.hold = null;
                await new Promise(resolve => window.resume = resolve);
                window.resume = null;
            }
            export async function tryLock(...args) {
                if (args[2] === 'clean') {
                    await pause('acquire');
                    if (window.rejectOnce) {
                        window.rejectOnce = false;
                        return false;
                    }
                }
                const granted = original(...args);
                if (granted && window.selected && args[2] === 'clean') {
                    window.selected.click();
                    window.selected = null;
                }
                return granted;
            }
            export async function release(...args) {
                await pause('release');
                return unlock(...args);
            }` }));
    await page.reload();
    await form(page).ready();
    await form(page).input.waitFor();
}

async function suspend(page, f, step) {
    await instrument(page);
    await f.click('[data-discard]');
    await f.wait('[data-stage]', 'Review');
    await f.ready();
    await page.evaluate(step => window.hold = step, step);
    await f.call('[data-v1]');
    await page.waitForFunction(() => !!window.resume);
}
const resume = page => page.evaluate(() => window.resume());

for (const kind of ['date', 'list']) {
    const changed = kind === 'date' ? '2026-12-23 · North' : '2026-12-21 · South';

    test(kind + '-editing', '/', async (page, f) => {
        const { popup, choice } = await f.open(kind);
        await f.call('[data-v1]');
        await f.queued();
        await f.width(50);
        await f.wait('[data-usage]', '0/0');
        await f.wait('[data-changes]', 0);
        await f.wait('[data-draft]', initial);
        assert.equal(await popup.isVisible(), true);
        await choice.click();
        await f.wait('[data-draft]', changed);
        await f.click('[data-submit]');
        await f.applied(40);
        await f.wait('[data-stage]', 'Review');
        await f.wait('[data-saved]', changed);
        await f.wait('[data-saves]', 1);
        await f.wait('[data-changes]', 1);
        await f.click('[data-edit]');
        await f.input.waitFor();
        await f.width(40);
        await f.wait('[data-draft]', changed);
        await f.open(kind);
    });

    test(kind + '-editorHold', '/editor', async (page, f) => {
        const { choice } = await f.open(kind);
        await f.call('[data-v1]');
        await f.queued();
        await f.width(50);
        await choice.click();
        await f.wait('[data-draft]', changed);
        await f.click('[data-discard]');
        await f.applied(40, '0/0');
        await f.wait('[data-draft]', initial);
        await f.wait('[data-changes]', 1);
    });

    test(kind + '-controlRace', '/control', async (page, f) => {
        await instrument(page);
        const { choice } = await f.open(kind);
        await choice.evaluate(el => window.selected = el);
        await f.call('[data-v1]');
        await f.wait('[data-changes]', 1);
        await f.wait('[data-draft]', changed);
        await f.wait('[data-saved]', initial);
    }, true);
}

test('editorHoldBlocksSave', '/editor', async (page, f) => {
    await f.click('[data-v1]');
    await f.queued();
    await f.click('[data-submit]');
    await f.field('[data-input-blocked]').waitFor();
    await f.wait('[data-saves]', 0);
    await f.wait('[data-stage]', 'Editing');
    await f.width(50);
}, true);

test('checkOnlyRace', '/check', async (page, f) => {
    await suspend(page, f, 'acquire');
    await f.call('[data-edit]');
    await f.wait('[data-stage]', 'Editing');
    await f.input.waitFor();
    await resume(page);
    await f.applied(40);
    await f.wait('[data-stage]', 'Editing');
}, true);

for (const step of ['acquire', 'release']) {
    test('reserve-' + step, '/', async (page, f) => {
        await suspend(page, f, step);
        await f.wait('[data-usage]', '1/0');
        await f.width(step === 'acquire' ? 50 : 40);
        await f.call('[data-edit]');
        await f.wait('[data-status]', 'Edit deferred');
        await f.wait('[data-stage]', 'Review');
        assert.equal(await f.input.count(), 0);
        await resume(page);
        await f.applied(40);
        await f.wait('[data-saves]', 0);
        await f.wait('[data-changes]', 0);
        await f.click('[data-edit]');
        await f.input.waitFor();
        await f.wait('[data-draft]', initial);
    });
}

test('latestOnly', '/', async (page, f) => {
    await f.click('[data-v2]');
    await f.queued();
    await f.click('[data-v3]');
    await f.click('[data-v1]');
    await f.width(50);
    await f.click('[data-submit]');
    await f.applied(30);
    await f.click('[data-v2]');
    await f.click('[data-edit]');
    await f.input.waitFor();
    await f.width(30);
    await f.wait('[data-usage]', '1/1');
    await f.wait('[data-changes]', 0);
});

test('supersededInFlight', '/', async (page, f) => {
    await suspend(page, f, 'acquire');
    // Wait for the next request to have been processed by the renderer.
    await f.call('[data-v2]');
    await f.call('[data-edit]');
    await f.wait('[data-status]', 'Edit deferred');
    await resume(page);
    await f.applied(35);
});

test('arrivesDuringRelease', '/', async (page, f) => {
    await suspend(page, f, 'release');
    await f.width(40);
    await f.call('[data-v2]');
    await f.queued();
    await f.wait('[data-usage]', '1/0');
    await resume(page);
    await f.applied(35, '2/2');
    await f.wait('[data-changes]', 0);
});

test('saveAndContinue', '/', async (page, f) => {
    await f.field('[data-stay]').check();
    await f.click('[data-v1]');
    await f.queued();
    await f.click('[data-submit]');
    await f.wait('[data-saves]', 1);
    await f.ready();
    await f.wait('[data-stage]', 'Editing');
    await f.width(50);
    await f.queued();
    await f.wait('[data-usage]', '0/0');
    await f.field('[data-stay]').uncheck();
    await f.click('[data-submit]');
    await f.applied(40);
    await f.wait('[data-saves]', 2);
});

test('validation', '/', async (page, f) => {
    const input = f.field('#first-reference');
    await input.fill('');
    await input.press('Tab');
    await f.click('[data-submit]');
    await f.wait('.validation-message', 'Reference required');
    await f.click('[data-v1]');
    await f.queued();
    await f.wait('[data-saves]', 0);
    await f.width(50);
    await f.wait('.validation-message', 'Reference required');
    assert.equal(await input.inputValue(), '');
    await input.fill('SH-305');
    await input.press('Tab');
    await f.click('[data-submit]');
    await f.applied(40);
    await f.wait('[data-saves]', 1);
    await f.click('[data-edit]');
    assert.equal(await input.inputValue(), 'SH-305');
});

test('pausedBinding', '/', async (page, f) => {
    await f.click('[data-pause]');
    const { choice } = await f.open('list');
    await choice.click();
    await f.wait('[data-status]', 'Calculating');
    await f.click('[data-v1]');
    await f.queued();
    await f.click('[data-submit]');
    await f.field('[data-input-blocked]').waitFor();
    await f.wait('[data-saves]', 0);
    await f.click('[data-pause]');
    await f.wait('[data-status]', 'Changed');
    await f.wait('[data-saves]', 0);
    await f.width(50);
    await f.click('[data-submit]');
    await f.applied(40);
    await f.wait('[data-saved]', '2026-12-21 · South');
    await f.wait('[data-changes]', 1);
});

test('replacePausedBinding', '/', async (page, f) => {
    await f.click('[data-pause]');
    const { choice } = await f.open('date');
    await choice.click();
    await f.wait('[data-status]', 'Calculating');
    await f.click('[data-v1]');
    await f.queued();
    await f.click('[data-replace]');
    await f.wait('[data-status]', 'Replaced');
    await f.click('[data-pause]');
    await f.ready();
    await f.wait('[data-draft]', initial);
    await f.width(50);
    await f.click('[data-submit]');
    await f.applied(40);
    await f.wait('[data-saved]', initial);
    await f.wait('[data-saves]', 1);
});

test('rejectAndRetry', '/', async (page, f) => {
    await instrument(page);
    await f.click('[data-discard]');
    await f.wait('[data-stage]', 'Review');
    await f.ready();
    await page.evaluate(() => window.rejectOnce = true);
    await f.click('[data-v1]');
    await f.wait('[data-usage]', '1/1');
    await f.queued();
    await f.width(50);
    await f.click('[data-wake]');
    await f.applied(40, '2/2');
});

test('replaceInFlight', '/', async (page, f) => {
    await suspend(page, f, 'acquire');
    await f.call('[data-replace]');
    await f.wait('[data-status]', 'Replaced');
    await resume(page);
    await f.wait('[data-usage]', '1/1');
    await f.ready();
    await f.width(50);
    await f.queued();
    await f.wait('[data-draft]', initial);
    await f.click('[data-submit]');
    await f.applied(40, '2/2');
});

test('removeInFlight', '/', async (page, f) => {
    await suspend(page, f, 'acquire');
    await page.locator('[data-mount]').click();
    await page.locator('#first-order').waitFor({ state: 'detached' });
    await page.locator('[data-total]:text-is("1")').waitFor();
    await resume(page);
    await page.locator('[data-mount]').click();
    await f.ready();
    await f.width(50);
    await f.wait('[data-usage]', '0/0');
    await f.wait('[data-draft]', initial);
    assert.equal(await page.locator('[data-total]').textContent(), '1');
});

test('independentForms', '/pair', async (page, first) => {
    const second = form(page, 'second');
    await second.ready();
    await first.click('[data-v2]');
    await second.click('[data-v3]');
    await second.click('[data-discard]');
    await second.applied(30);
    await first.queued();
    await first.width(50);
    await first.wait('[data-usage]', '0/0');
    await first.click('[data-submit]');
    await first.applied(35);
    await second.wait('[data-saves]', 0);
    await second.width(30);
});

test('noAddOns', '/', async (page, f) => {
    await f.open('list');
    await page.keyboard.press('Escape');
    await f.open('date');
    await f.call('[data-v1]');
    await f.queued();
    await f.click('[data-discard]');
    await f.applied(40);
    const paths = await page.evaluate(() => performance.getEntriesByType('resource').map(e => new URL(e.name).pathname));
    assert.ok(paths.some(p => /\/_content\/Radzen\.Blazor\/Radzen\.Blazor(?:\.[\w-]+)?\.js$/.test(p)));
    assert.ok(!paths.some(p => /Configurator|Sivas\.Personalization\.Radzen|DateInput|PopupActions/.test(p)));
});

async function run() {
    const names = process.argv.slice(2);
    const selected = cases.filter(test => !names.length || names.includes(test.name));
    assert.ok(selected.length && (!names.length || selected.length === names.length));
    const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH, headless: true });
    let passed = 0, failed = 0, reproduced = 0;
    try {
        for (const { name, mode, action, diagnostic } of selected) {
            const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
            page.setDefaultTimeout(6200);
            const errors = [];
            page.on('pageerror', e => errors.push(e.name));
            page.on('console', m => { if (m.type() === 'error') errors.push('Browser console error'); });
            try {
                await page.goto(new URL(mode, host).href);
                const first = form(page);
                await first.ready();
                await first.input.waitFor();
                await action(page, first);
                assert.deepEqual(errors, []);
                if (diagnostic) reproduced++;
                else passed++;
                console.log(diagnostic ? 'Reproduced' : 'Passed', name);
            } catch (error) {
                failed++;
                console.log('FAIL', name, error.stack.split('\n').slice(0, 9).join('\n'));
            } finally { await page.close(); }
        }
        console.log('Passed:', passed, 'Failed:', failed, 'Reproduced:', reproduced);
        if (failed) process.exitCode = 1;
    } finally { await browser.close(); }
}

run();
