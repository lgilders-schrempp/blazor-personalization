// The race fixtures delay the existing browser guard. No test hooks are
// compiled into the framework, application, or vendor controls.
const assert = require('node:assert/strict');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const host = new URL(process.env.EXP_URL || 'http://127.0.0.1:5313');
assert.ok(['localhost', '127.0.0.1', '[::1]'].includes(host.hostname));

const initial = '2026-12-21 · North · SH-100';
const cases = [];
function test(name, mode, action) {
    cases.push({ name, mode, action });
}

function form(page, prefix = 'first') {
    const id = '#' + prefix + '-order';
    const field = selector => page.locator(id).locator(selector);
    const click = selector => field(selector).click();
    const call = selector => field(selector).evaluate(el => el.click());
    const wait = (selector, value) => page.waitForFunction(([selector, value]) =>
        document.querySelector(selector)?.textContent.trim() === value, [id + ' ' + selector, String(value)]);
    const ready = () => field('[data-surface]:not([inert]) [data-sivas-content]:not([disabled]):not([inert])').waitFor();
    const queued = () => field('#' + prefix + '-deferred').waitFor();
    const width = value => field('[data-item=deliveryDate][data-width="' + value + '"]').waitFor();
    const input = field('#' + prefix + '-deliveryDate');
    const trigger = kind => field('[aria-haspopup=' + (kind === 'date' ? 'dialog' : 'listbox') + '][aria-controls]').first();

    async function applied(value, usage = '1/1') {
        await field('[data-group=dispatch] [data-item=deliveryDate][data-width="' + value + '"]').waitFor();
        await field('#' + prefix + '-deferred').waitFor({ state: 'detached' });
        await wait('[data-usage]', usage);
        await wait('[data-delivered]', (45 - value) / 5);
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
    const reference = field('#' + prefix + '-reference');
    return { reference, field, click, call, wait, ready, queued, width, input, applied, open };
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
                return original(...args);
            }
            export async function release(...args) {
                await pause('release');
                return unlock(...args);
            }` }));
    await page.reload();
    await form(page).ready();
    await form(page).input.waitFor();
}

const resume = page => page.evaluate(() => window.resume());
const policies = { business: '/', interaction: '/interaction', explicit: '/explicit' };

for (const [policy, mode] of Object.entries(policies)) {
    const scenario = (name, action) => test(policy + '-' + name, mode, action);
    const explicit = policy === 'explicit';

    async function finish(f, width = 40, usage) {
        if (explicit) {
            await f.ready();
            await f.click('[data-apply]');
        }
        await f.applied(width, usage);
        await f.reference.fill('Editable again');
        assert.equal(await f.reference.inputValue(), 'Editable again');
    }

    async function opportunity(f, button = '[data-submit]') {
        await f.call('[data-v1]');
        if (policy !== 'interaction') {
            await f.queued();
            await f.call(explicit ? '[data-apply]' : button);
        }
    }

    scenario('idle', async (page, f) => {
        await opportunity(f);
        await f.applied(40);
        await f.wait('[data-saves]', policy === 'business' ? 1 : 0);
        await f.wait('[data-changes]', 0);
        await f.wait('[data-saved]', initial);
    });

    scenario('text', async (page, f) => {
        await f.reference.fill('Typed');
        for (const n of [1, 3, 2]) await f.call('[data-v' + n + ']');
        await f.queued();
        if (explicit) await f.call('[data-apply]');
        if (policy !== 'business') await f.wait('[data-status]', 'Finish editing before applying');
        await f.width(50);
        assert.equal(await f.reference.evaluate(el => el === document.activeElement), true);
        assert.equal(await f.reference.inputValue(), 'Typed');
        await f.reference.press('Tab');
        await f.wait('[data-changes]', 1);
        await f.click('[data-submit]');
        await f.wait('[data-saves]', 1);
        await finish(f, 30);
        await f.wait('[data-saved]', initial.replace('SH-100', 'Typed'));
        await f.wait('[data-changes]', 1);
    });

    for (const kind of ['date', 'list']) {
        scenario(kind, async (page, f) => {
            const { popup, choice } = await f.open(kind);
            const filter = page.locator('input[role=combobox][aria-controls="' + await popup.getAttribute('id') + '"]');
            if (kind === 'list') await filter.fill('Sou');
            await f.call('[data-v1]');
            await f.queued();
            if (explicit) await f.call('[data-apply]');
            if (policy !== 'business') await f.wait('[data-status]', 'Finish editing before applying');
            await f.width(50);
            await f.wait('[data-usage]', '0/0');
            assert.equal(await popup.isVisible(), true);
            if (kind === 'list') assert.equal(await filter.inputValue(), 'Sou');
            await choice.click();
            const updated = kind === 'date' ? initial.replace('21 ·', '23 ·') : initial.replace('North', 'South');
            await f.wait('[data-draft]', updated);
            await f.click('[data-submit]');
            await f.wait('[data-saves]', 1);
            await finish(f);
            await f.wait('[data-saved]', updated);
            await f.wait('[data-changes]', 1);
            await popup.waitFor({ state: 'hidden' });
        });
    }

    scenario('invalid', async (page, f) => {
        await f.input.fill('2026-1');
        await f.call('[data-v1]');
        await f.queued();
        await f.input.press('Tab');
        await f.click('[data-submit]');
        await f.field('[data-input-blocked]').waitFor();
        await f.wait('[data-saves]', 0);
        await f.width(50);
        assert.equal(await f.input.inputValue(), '2026-1');
        await f.input.fill('2026-12-23');
        await f.input.press('Tab');
        await f.wait('[data-draft]', initial.replace('21 ·', '23 ·'));
        await f.click('[data-submit]');
        await f.wait('[data-saves]', 1);
        await finish(f);
        await f.wait('[data-changes]', 1);
    });

    scenario('validation', async (page, f) => {
        await f.reference.fill('');
        await f.reference.press('Tab');
        await f.wait('[data-changes]', 1);
        await f.call('[data-v1]');
        await f.queued();
        await f.click('[data-submit]');
        await page.getByText('Reference required', { exact: true }).waitFor();
        await f.wait('[data-saves]', 0);
        await f.width(50);
        await f.click('[data-discard]');
        await f.wait('[data-status]', 'Discarded');
        await finish(f);
        await f.wait('[data-draft]', initial);
    });

    scenario('busy', async (page, f) => {
        await f.click('[data-pause]');
        await f.click('[data-hold]');
        await f.reference.fill('Delayed');
        await f.reference.press('Tab');
        await f.wait('[data-status]', 'Calculating');
        await f.call('[data-v1]');
        await f.queued();
        await f.wait('[data-usage]', '0/0');
        await f.click('[data-pause]');
        await f.wait('[data-status]', 'Changed');
        await f.click('[data-submit]');
        await f.wait('[data-status]', 'Saving');
        await f.call('[data-v2]');
        await f.width(50);
        await f.wait('[data-saves]', 0);
        await f.click('[data-hold]');
        await f.wait('[data-saves]', 1);
        await finish(f, 35);
        await f.wait('[data-changes]', 1);
        await f.wait('[data-saved]', initial.replace('SH-100', 'Delayed'));
    });

    scenario('next', async (page, f) => {
        await f.reference.focus();
        await f.call('[data-v1]');
        await f.queued();
        await f.click('[data-next]');
        await f.wait('[data-draft]', initial.replace('100', '101'));
        await finish(f);
        await f.wait('[data-saves]', 0);
    });

    scenario('discard', async (page, f) => {
        await f.reference.fill('Unsaved');
        await f.reference.press('Tab');
        await f.wait('[data-changes]', 1);
        await f.call('[data-v1]');
        await f.queued();
        await f.click('[data-next]');
        await f.wait('[data-status]', 'Save or discard before navigating');
        await f.width(50);
        await f.click('[data-discard]');
        await f.wait('[data-status]', 'Discarded');
        await finish(f);
        await f.wait('[data-draft]', initial);
        await f.wait('[data-saves]', 0);
    });

    for (const step of ['acquire', 'release']) {
        scenario(step, async (page, f) => {
            await instrument(page);
            await page.evaluate(step => window.hold = step, step);
            await opportunity(f);
            await page.waitForFunction(() => !!window.resume);
            assert.equal(await f.field('[data-surface]').evaluate(el => el.inert), true);
            await f.reference.evaluate(el => el.focus());
            assert.equal(await f.reference.evaluate(el => el === document.activeElement), false);
            await f.wait('[data-changes]', 0);
            await resume(page);
            await f.applied(40);
            await f.reference.fill('New edit');
            await f.reference.press('Tab');
            await f.wait('[data-changes]', 1);
            await f.wait('[data-draft]', initial.replace('SH-100', 'New edit'));
        });
    }

    scenario('refused', async (page, f) => {
        await instrument(page);
        await page.evaluate(() => window.rejectOnce = true);
        await opportunity(f);
        await f.wait('[data-usage]', '1/1');
        await f.ready();
        await f.queued();
        await f.width(50);
        await f.reference.fill('Retry');
        await f.reference.press('Tab');
        await f.wait('[data-changes]', 1);
        await f.click('[data-discard]');
        await f.wait('[data-status]', 'Discarded');
        await finish(f, 40, '2/2');
    });

    scenario('replace', async (page, f) => {
        await f.click('[data-pause]');
        await f.reference.fill('Old');
        await f.reference.press('Tab');
        await f.wait('[data-status]', 'Calculating');
        await f.call('[data-v1]');
        await f.queued();
        await f.click('[data-replace]');
        const replacement = initial.replace('100', '101');
        await f.wait('[data-draft]', replacement);
        await f.click('[data-pause]');
        await finish(f);
        await f.wait('[data-draft]', replacement);
        await f.wait('[data-saved]', replacement);
        await f.wait('[data-saves]', 0);
        await f.wait('[data-changes]', 1);
    });
}

test('interaction-blur', '/interaction', async (page, f) => {
    await f.reference.focus();
    await f.call('[data-v1]');
    await f.queued();
    await f.wait('[data-status]', 'Finish editing before applying');
    await f.reference.press('Shift+Tab');
    await f.width(50);
    await f.reference.evaluate(el => document.activeElement.blur());
    await f.applied(40);
    await f.wait('[data-changes]', 0);
});

test('interaction-composition', '/interaction', async (page, f) => {
    await f.reference.focus();
    await f.call('[data-v1]');
    await f.wait('[data-status]', 'Finish editing before applying');
    await f.reference.dispatchEvent('compositionstart');
    await f.reference.blur();
    await f.call('[data-v2]');
    await f.queued();
    await f.wait('[data-usage]', '0/0');
    await f.reference.dispatchEvent('compositionend');
    await f.applied(35);
});

test('interaction-pair', '/pair', async (page, first) => {
    const second = form(page, 'second');
    await second.ready();
    const { popup, choice } = await first.open('date');
    await first.call('[data-v1]');
    await first.queued();
    await second.call('[data-v2]');
    await second.applied(35);
    await first.width(50);
    assert.equal(await popup.isVisible(), true);
    await choice.click();
    await first.wait('[data-changes]', 1);
    await first.click('[data-discard]');
    await first.applied(40);
    await second.wait('[data-changes]', 0);
});

test('explicit-refocus', '/explicit', async (page, f) => {
    const { popup } = await f.open('list');
    await f.call('[data-v1]');
    await f.queued();
    await f.call('[data-apply]');
    await f.wait('[data-status]', 'Finish editing before applying');
    await page.keyboard.press('Escape');
    await popup.waitFor({ state: 'hidden' });
    await f.click('[data-v2]');
    await f.width(50);
    await f.wait('[data-usage]', '0/0');
    await f.click('[data-apply]');
    await f.applied(35);
});

test('interaction-latest', '/interaction', async (page, f) => {
    await instrument(page);
    await page.evaluate(() => window.hold = 'acquire');
    await f.call('[data-v1]');
    await page.waitForFunction(() => !!window.resume);
    await f.call('[data-v3]');
    await f.call('[data-pause]');
    await page.getByText('Release change', { exact: true }).waitFor();
    await resume(page);
    await f.applied(30);
});

for (const kind of ['date', 'list']) {
    test('business-retire-' + kind, '/', async (page, f) => {
        const { choice } = await f.open(kind);
        await choice.evaluate(el => window.oldChoice = el);
        await f.call('[data-v1]');
        await f.queued();
        await f.call('[data-discard]');
        await f.applied(40);
        assert.equal(await page.evaluate(() => window.oldChoice.isConnected), false);
        await f.wait('[data-changes]', 0);
        await f.wait('[data-draft]', initial);
        assert.equal(await page.evaluate(() => performance.getEntriesByType('resource')
            .some(resource => resource.name.includes('ContinuousForm.razor.js'))), false);
    });

    test('interaction-dismiss-' + kind, '/interaction', async (page, f) => {
        const { popup } = await f.open(kind);
        await f.call('[data-v1]');
        await f.queued();
        await f.wait('[data-status]', 'Finish editing before applying');
        await page.mouse.click(10, 10);
        await popup.waitFor({ state: 'hidden' });
        await f.applied(40);
        await f.wait('[data-changes]', 0);
        await f.wait('[data-status]', 'Editing');
    });
}

test('explicit-dirty', '/explicit', async (page, f) => {
    await f.reference.fill('Still dirty');
    await f.reference.press('Tab');
    await f.wait('[data-changes]', 1);
    await f.call('[data-v1]');
    await f.queued();
    await f.click('[data-apply]');
    await f.wait('[data-status]', 'Finish editing before applying');
    await f.click('[data-submit]');
    await f.wait('[data-saves]', 1);
    await f.ready();
    await f.queued();
    await f.wait('[data-usage]', '0/0');
    await f.click('[data-apply]');
    await f.applied(40);
    await f.wait('[data-saved]', initial.replace('SH-100', 'Still dirty'));
});

test('explicit-latest', '/explicit', async (page, f) => {
    await instrument(page);
    await page.evaluate(() => window.hold = 'acquire');
    await f.call('[data-v1]');
    await f.queued();
    await f.click('[data-apply]');
    await page.waitForFunction(() => !!window.resume);
    await f.call('[data-v2]');
    await f.call('[data-pause]');
    await page.getByText('Release change', { exact: true }).waitFor();
    await resume(page);
    await f.applied(35);
    await f.call('[data-v3]');
    await f.queued();
    await f.width(35);
    await f.click('[data-apply]');
    await f.applied(30, '2/2');
});

test('interaction-release-update', '/interaction', async (page, f) => {
    await instrument(page);
    await page.evaluate(() => window.hold = 'release');
    await f.call('[data-v1]');
    await page.waitForFunction(() => !!window.resume);
    await f.call('[data-v2]');
    await f.call('[data-pause]');
    await page.getByText('Release change', { exact: true }).waitFor();
    await resume(page);
    await f.applied(35, '2/2');
    await f.wait('[data-changes]', 0);
});

test('interaction-teardown', '/interaction', async (page, f) => {
    await instrument(page);
    await page.evaluate(() => window.hold = 'acquire');
    await f.call('[data-v1]');
    await page.waitForFunction(() => !!window.resume);
    await page.locator('[data-mount]').click();
    await page.locator('#first-order').waitFor({ state: 'detached' });
    await resume(page);
    await page.locator('[data-mount]').click();
    await f.ready();
    await f.width(50);
    await f.wait('[data-usage]', '0/0');
    await f.call('[data-v2]');
    await f.applied(35);
});

test('interaction-late-focus', '/interaction', async (page, f) => {
    // Delay the first application check so an edit can start during import.
    let unblock;
    const gate = new Promise(resolve => unblock = resolve);
    const script = '**/Components/ContinuousForm.razor.js';
    await page.route(script, async route => {
        await gate;
        await route.continue();
    });
    const requested = page.waitForRequest(script);
    await f.call('[data-v1]');
    await requested;
    try {
        await f.reference.fill('During startup');
    } finally { unblock(); }
    await f.wait('[data-status]', 'Finish editing before applying');
    assert.equal(await f.reference.inputValue(), 'During startup');
    await f.wait('[data-usage]', '0/0');
    await f.reference.press('Tab');
    await f.wait('[data-changes]', 1);
    await f.click('[data-submit]');
    await f.applied(40);
    await f.wait('[data-saved]', initial.replace('SH-100', 'During startup'));
});

test('interaction-replace-save', '/interaction', async (page, f) => {
    await f.click('[data-hold]');
    await f.click('[data-submit]');
    await f.wait('[data-status]', 'Saving');
    await f.call('[data-v1]');
    await f.queued();
    await f.call('[data-replace]');
    const replacement = initial.replace('100', '101');
    await f.wait('[data-draft]', replacement);
    await f.wait('[data-usage]', '0/0');
    await f.click('[data-hold]');
    await f.applied(40);
    await f.wait('[data-draft]', replacement);
    await f.wait('[data-saved]', replacement);
    await f.wait('[data-saves]', 0);
});

async function run() {
    const names = process.argv.slice(2);
    const selected = cases.filter(test => !names.length || names.includes(test.name));
    assert.ok(selected.length && (!names.length || selected.length === names.length));
    const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH, headless: true });
    let passed = 0, failed = 0;
    try {
        for (const { name, mode, action } of selected) {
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
                passed++;
                console.log('Passed', name);
            } catch (error) {
                failed++;
                console.log('FAIL', name, error.stack.split('\n').slice(0, 9).join('\n'));
            } finally { await page.close(); }
        }
        console.log('Passed:', passed, 'Failed:', failed);
        if (failed) process.exitCode = 1;
    } finally { await browser.close(); }
}

run();
