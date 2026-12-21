// The race fixtures delay the existing browser guard. No test hooks are
// compiled into the framework, application, or vendor controls.
const assert = require('node:assert/strict');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const host = new URL(process.env.EXP_URL || 'http://127.0.0.1:5314');
assert.ok(['localhost', '127.0.0.1', '[::1]'].includes(host.hostname));

const initial = '2026-12-21 · North · SH-100';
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
    const ready = () => field('[data-surface]:not([inert]) [data-sivas-content]:not([disabled]):not([inert])').waitFor();
    const queued = () => field('#' + prefix + '-deferred').waitFor();
    const width = value => field('[data-item=deliveryDate][data-width="' + value + '"]').waitFor();
    const input = field('#' + prefix + '-deliveryDate');
    const trigger = kind => field('[aria-haspopup=' + (kind === 'date' ? 'dialog' : 'listbox') + '][aria-controls]').first();

    async function applied(value) {
        await field('[data-group=dispatch] [data-item=deliveryDate][data-width="' + value + '"]').waitFor();
        await field('#' + prefix + '-deferred').waitFor({ state: 'detached' });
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
        const panel = await popup.evaluateHandle(el => el.closest('body > *'));
        const cell = await choice.elementHandle();
        return { popup, choice, panel, cell };
    }
    const reference = field('#' + prefix + '-reference');
    async function consistent(draft = initial, saved = draft, changes = 0, saves = 1) {
        await ready();
        await wait('[data-draft]', draft);
        await wait('[data-saved]', saved);
        await wait('[data-changes]', changes);
        await wait('[data-saves]', saves);
        const [date, carrier, text] = draft.split(' · ');
        assert.equal(await input.inputValue(), date);
        assert.equal(await reference.inputValue(), text);
        assert.equal((await field('[data-item=carrier]').innerText()).trim().split('\n').at(-1), carrier);
    }
    return { consistent, reference, field, click, call, wait, ready, queued, width, input, applied, open };
}

const policies = { replace: '/', refuse: '/refuse', protect: '/protect' };
const updated = kind => kind === 'date' ? initial.replace('21 ·', '23 ·') : initial.replace('North', 'South');

// Check delivery to the real detached target even if a callback would be vetoed.
async function blocked({ panel, cell }) {
    assert.equal(await panel.evaluate(el => !el.isConnected || el.inert), true);
    assert.equal(await cell.evaluate(el => {
        if (!el.isConnected) return 0;
        let hits = 0;
        for (const name of ['click', 'keydown']) el.addEventListener(name, () => hits++, { once: true });
        el.click();
        el.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, key: 'Enter' }));
        return hits;
    }), 0);
}

async function usable(f, kind, expected = updated(kind)) {
    const { choice, popup } = await f.open(kind);
    await choice.click();
    await popup.waitFor({ state: 'hidden' });
    await f.wait('[data-changes]', 1);
    await f.wait('[data-draft]', expected);
}

async function dismiss(page, f, overlay) {
    await page.mouse.click(10, 10);
    await overlay.popup.waitFor({ state: 'hidden' });
    await f.field('[data-popup-notice]').waitFor({ state: 'hidden' });
}

for (const [policy, mode] of Object.entries(policies)) {
    const scenario = (name, action) => test(policy + '-' + name, mode, action);
    const refuse = policy === 'refuse';

    for (const kind of ['date', 'list']) {
        for (const route of ['submit', 'api', 'discard']) {
            scenario(kind + '-' + route, async (page, f) => {
                await f.click('[data-hold]');
                const overlay = await f.open(kind);
                const discard = route === 'discard';
                const request = () => f.call('[data-' + route + ']');
                if (refuse) {
                    await f.field('[data-popup-notice]').waitFor();
                    await request();
                    if (discard) await f.wait('[data-status]', 'Close the popup first');
                    else await f.field('[data-input-blocked]').waitFor();
                    await f.ready();
                    await f.wait('[data-attempts]', 0);
                    assert.ok(await overlay.popup.isVisible());
                    await dismiss(page, f, overlay);
                }
                await request();
                await f.wait('[data-status]', discard ? 'Discarding' : 'Saving');
                assert.ok(await f.field('[data-sivas-business]').evaluate(el => el.inert));
                if (!refuse) await blocked(overlay);
                if (policy === 'replace') {
                    await f.wait('[data-date]', '2026-12-21');
                    await f.wait('[data-carrier]', 'North');
                }
                await f.call('[data-hold]');
                await f.wait('[data-status]', discard ? 'Discarded' : 'Saved');
                await f.consistent(initial, initial, 0, discard ? 0 : 1);
                await f.wait('[data-attempts]', 1);
                await usable(f, kind);
            });
        }
    }

    for (const outcome of ['Failure', 'Cancel']) {
        scenario(outcome.toLowerCase(), async (page, f) => {
            await f.field('[data-outcome]').selectOption(outcome);
            await f.click('[data-hold]');
            await usable(f, 'list');
            if (!refuse) await f.open('date');
            else await f.field('[data-popup-notice]').waitFor({ state: 'hidden' });
            await f.call('[data-submit]');
            await f.wait('[data-status]', 'Saving');
            await f.call('[data-layout]');
            await f.queued();
            await f.call('[data-hold]');
            await f.wait('[data-status]', outcome === 'Failure' ? 'Rejected' : 'Cancelled');
            await f.consistent(updated('list'), initial, 1, 0);
            await f.width(50);
            await f.field('[data-outcome]').selectOption('Success');
            await f.click('[data-submit]');
            await f.applied(40);
            await f.consistent(updated('list'), updated('list'), 1);
            await f.wait('[data-attempts]', 2);
        });
    }

    scenario('keyboard', async (page, f) => {
        await f.reference.fill('Keyboard');
        await f.reference.press('Enter');
        await f.wait('[data-saves]', 1);
        await f.consistent(initial.replace('SH-100', 'Keyboard'), undefined, 1);
    });

    scenario('navigation', async (page, f) => {
        await usable(f, 'date');
        await f.click('[data-next]');
        await f.wait('[data-status]', 'Navigation blocked');
        await f.consistent(updated('date'), initial, 1, 0);
        await f.click('[data-discard]');
        await f.wait('[data-status]', 'Discarded');
        await f.ready();
        await f.click('[data-next]');
        await f.wait('[data-status]', 'Replaced');
        await f.consistent(initial.replace('100', '101'), undefined, 1, 0);
    });

    scenario('invalid', async (page, f) => {
        await f.input.fill('2026-1');
        await f.input.press('Tab');
        await f.click('[data-submit]');
        await f.field('[data-input-blocked]').waitFor();
        await f.wait('[data-attempts]', 0);
        assert.equal(await f.input.inputValue(), '2026-1');
        await f.click('[data-discard]');
        await f.wait('[data-status]', 'Discarded');
        await f.consistent(initial, initial, 0, 0);
    });

    scenario('replacement', async (page, f) => {
        await f.click('[data-hold]');
        await f.click('[data-submit]');
        await f.wait('[data-status]', 'Saving');
        await f.call('[data-replace]');
        await f.wait('[data-status]', 'Replaced');
        await f.call('[data-hold]');
        await f.consistent(initial.replace('100', '101'), undefined, 0, 0);
        await usable(f, 'list', updated('list').replace('100', '101'));
    });

    scenario('incoming', async (page, f) => {
        await f.click('[data-hold]');
        if (!refuse) await f.open('list');
        await f.call('[data-submit]');
        await f.wait('[data-status]', 'Saving');
        await f.call('[data-layout]');
        await f.queued();
        await f.width(50);
        await f.call('[data-hold]');
        await f.applied(40);
        await f.consistent();
        await usable(f, 'date');
    });
}

// Instrument only the browser test. A synchronous event after tryLock
// beats both the managed callback and MutationObserver delivery.
async function instrument(page, f) {
    await page.route(url => url.pathname.endsWith('/SivasPersonalization.razor.js') && !url.search, route =>
        route.fulfill({ contentType: 'text/javascript', body: `
            export * from './SivasPersonalization.razor.js?original';
            import { tryLock as original, release as unlock } from './SivasPersonalization.razor.js?original';
            function select(step) {
                if (window.step !== step) return;
                window.step = null;
                window.hits = 0;
                window.choice.addEventListener('click', () => window.hits++, { once: true });
                window.choice.click();
            }
            export function tryLock(...args) {
                const granted = original(...args);
                if (granted && args[2] === 'save') select('acquire');
                return granted;
            }
            export function release(...args) {
                select('release');
                return unlock(...args);
            }` }));
    await page.reload();
    await f.ready();
    await f.input.waitFor();
}

async function arm(page, f, kind, step) {
    await instrument(page, f);
    const overlay = await f.open(kind);
    await overlay.cell.evaluate((el, step) => {
        window.choice = el;
        window.step = step;
    }, step);
    await f.call('[data-submit]');
    await page.waitForFunction(() => window.step === null);
    return page.evaluate(() => window.hits);
}

for (const kind of ['date', 'list']) {
    test('replace-' + kind + '-gap', '/', async (page, f) => {
        // Count actual DOM delivery. Callback order can vary with server latency.
        assert.equal(await arm(page, f, kind, 'acquire'), 1);
        await page.waitForFunction(() => document.querySelector('[data-changes]').textContent === '1' ||
            document.querySelector('[data-saves]').textContent === '1');
        await f.ready();
        console.log('After early selection', kind, await f.field('[data-status]').innerText(),
            await f.input.inputValue(), (await f.field('[data-item=carrier]').innerText()).split('\n').at(-1),
            await f.field('[data-draft]').innerText(), await f.field('[data-saved]').innerText());
    }, true);

    for (const step of ['acquire', 'release']) {
        test('protect-' + kind + '-' + step, '/protect', async (page, f) => {
            assert.equal(await arm(page, f, kind, step), 0);
            await f.wait('[data-status]', 'Saved');
            await f.consistent();
            await usable(f, kind);
        });
    }

    test('protect-' + kind + '-keyboard', '/protect', async (page, f) => {
        await f.click('[data-hold]');
        const overlay = await f.open(kind);
        // Focusing the submit button via script keeps outside-click dismissal out of the test.
        await f.field('[data-submit]').press('Enter');
        await f.wait('[data-status]', 'Saving');
        await blocked(overlay);
        await f.call('[data-hold]');
        await f.wait('[data-status]', 'Saved');
        await f.consistent();
    });

    test('refuse-' + kind + '-navigation', '/refuse', async (page, f) => {
        const overlay = await f.open(kind);
        await f.field('[data-popup-notice]').waitFor();
        await f.call('[data-next]');
        await f.wait('[data-status]', 'Navigation blocked');
        assert.equal(await overlay.popup.isVisible(), true);
        await dismiss(page, f, overlay);
        await f.click('[data-next]');
        await f.wait('[data-status]', 'Replaced');
        await f.consistent(initial.replace('100', '101'), undefined, 0, 0);
    });

    test('protect-' + kind + '-remove', '/protect', async (page, f) => {
        await f.click('[data-hold]');
        const overlay = await f.open(kind);
        await f.call('[data-submit]');
        await f.wait('[data-status]', 'Saving');
        await blocked(overlay);
        await page.locator('[data-mount]').click();
        await page.locator('#first-order').waitFor({ state: 'detached' });
        await page.waitForFunction(panel => !panel.isConnected, overlay.panel);
        await page.locator('[data-mount]').click();
        await f.consistent(initial, initial, 0, 0);
        await usable(f, kind);
    });
}

test('protect-independent', '/pair', async (page, first) => {
    const second = form(page, 'second');
    await second.ready();
    await first.click('[data-hold]');
    const overlay = await second.open('list');
    await first.call('[data-api]');
    await first.wait('[data-status]', 'Saving');
    assert.equal(await overlay.panel.evaluate(el => el.inert), false);
    await overlay.choice.click();
    await second.wait('[data-changes]', 1);
    await first.call('[data-hold]');
    await first.wait('[data-status]', 'Saved');
    await first.consistent();
    await second.consistent(updated('list'), initial, 1, 0);
});

test('protect-on-demand', '/lazy', async (page, f) => {
    await f.click('[data-hold]');
    const overlay = await f.open('date');
    await f.call('[data-submit]');
    await f.wait('[data-status]', 'Saving');
    await blocked(overlay);
    await f.call('[data-hold]');
    await f.wait('[data-status]', 'Saved');
    await f.consistent();
    await usable(f, 'date');
});

test('refuse-filter', '/refuse', async (page, f) => {
    const { popup, choice } = await f.open('list');
    const filter = page.locator('input[role=combobox][aria-controls="' + await popup.getAttribute('id') + '"]');
    await filter.fill('Sou');
    await f.call('[data-api]');
    await f.field('[data-input-blocked]').waitFor();
    assert.equal(await filter.inputValue(), 'Sou');
    await choice.click();
    await f.wait('[data-changes]', 1);
    await f.field('[data-popup-notice]').waitFor({ state: 'hidden' });
    await f.click('[data-submit]');
    await f.wait('[data-status]', 'Saved');
    await f.consistent(updated('list'), updated('list'), 1);
});

// Delay attachment using a role-based fixture so the first click and the
// DOM insertion share a JS turn. The real on-demand calendar is checked above.
for (const [policy, mode] of [['protect', '/protect'], ['refuse', '/refuse']]) {
    const refused = policy === 'refuse';
    test(policy + '-late-panel', mode, async (page, f) => {
        await f.click('[data-hold]');
        await f.click('[data-submit]');
        await f.wait('[data-status]', 'Saving');
        const hits = await f.field('[data-sivas-business]').evaluate(root => {
            const trigger = document.createElement('button');
            trigger.setAttribute('aria-haspopup', 'dialog');
            trigger.setAttribute('aria-controls', 'delayed-panel');
            root.append(trigger);
            const panel = document.createElement('div');
            panel.id = 'delayed-panel';
            panel.role = 'dialog';
            document.body.append(panel);
            let clicks = 0;
            panel.addEventListener('click', () => clicks++);
            panel.click();
            return clicks;
        });
        assert.equal(hits, refused ? 1 : 0);
        const panel = page.locator('#delayed-panel');
        assert.equal(await panel.evaluate(el => el.inert), !refused);
        await panel.evaluate(el => {
            document.querySelector('[aria-controls="delayed-panel"]').remove();
            el.remove();
        });
        await f.call('[data-hold]');
        await f.wait('[data-status]', 'Saved');
        await f.consistent();
    }, refused);
}

// The existing EXP-009 baseline mounts the shipped EXP-008 calendar.
test('calendar-baseline', '/', async (page, f) => {
    const baseline = new URL('/baseline', process.env.BASELINE_URL || 'http://127.0.0.1:5311');
    assert.ok(['localhost', '127.0.0.1', '[::1]'].includes(baseline.hostname));
    await page.goto(baseline.href);
    await f.field('#first-deliveryDate:enabled').waitFor();
    await f.click('[data-hold]');
    const overlay = await f.open('date');
    await f.call('[data-submit]');
    await f.wait('[data-saving]', 'Saving');
    await blocked(overlay);
    await f.call('[data-hold]');
    await f.wait('[data-saving]', 'Idle');
    await f.wait('[data-submits]', 1);
    await f.wait('[data-changes]', 0);
    await f.wait('[data-saved]', '2026-12-21 · North');
    await f.wait('[data-draft]', '2026-12-21 · North');
    assert.equal(await f.input.inputValue(), '2026-12-21');
});

for (const [policy, mode] of Object.entries(policies)) {
    test(policy + '-assets', mode, async (page, f) => {
        await f.open('date');
        const paths = await page.evaluate(() => performance.getEntriesByType('resource')
            .map(resource => new URL(resource.name).pathname));
        assert.ok(!paths.some(path => /Configurator|Sivas\.Personalization\.Radzen|DateInput|PopupActions/.test(path)));
        assert.equal(paths.some(path => path.endsWith('/BusinessForm.razor.js')), policy !== 'replace');
    });

    test(policy + '-rejected-discard', mode, async (page, f) => {
        await f.field('[data-outcome]').selectOption('Failure');
        await usable(f, 'date');
        if (policy === 'refuse') await f.field('[data-popup-notice]').waitFor({ state: 'hidden' });
        await f.click('[data-discard]');
        await f.wait('[data-status]', 'Rejected');
        await f.consistent(updated('date'), initial, 1, 0);
        await f.field('[data-outcome]').selectOption('Success');
        await f.click('[data-discard]');
        await f.wait('[data-status]', 'Discarded');
        await f.consistent(initial, initial, 1, 0);
    });

    if (policy === 'replace') continue;
    test(policy + '-startup', mode, async (page, f) => {
        await page.route(url => url.pathname.endsWith('/BusinessForm.razor.js') && !url.search, route =>
            route.fulfill({ contentType: 'text/javascript', body: `
                import { connect as original } from './BusinessForm.razor.js?original';
                let first = true;
                export function connect(...args) {
                    if (first) {
                        first = false;
                        throw new Error('Simulated startup failure');
                    }
                    return original(...args);
                }` }));
        await page.reload();
        await f.field('[data-retry]').waitFor();
        assert.equal(await f.input.isEnabled(), false);
        await f.call('[data-api]');
        await f.click('[data-retry]');
        await f.ready();
        await f.consistent(initial, initial, 0, 0);
        await f.click('[data-submit]');
        await f.wait('[data-status]', 'Saved');
        await f.consistent();
        await f.wait('[data-attempts]', 1);
    });
}

test('protect-owner', '/protect', async (page, f) => {
    await f.click('[data-hold]');
    const overlay = await f.open('date');
    await f.call('[data-api]');
    await f.wait('[data-status]', 'Saving');
    await blocked(overlay);
    // Another application feature asserts its own inert state before release.
    await overlay.panel.evaluate(el => el.setAttribute('inert', ''));
    await f.call('[data-hold]');
    await f.wait('[data-status]', 'Saved');
    await f.consistent();
    assert.equal(await overlay.panel.evaluate(el => el.inert), true);
    await overlay.panel.evaluate(el => el.inert = false);
    await usable(f, 'date');
});

test('protect-overlap', '/protect', async (page, f) => {
    await f.click('[data-hold]');
    await f.open('date');
    await f.call('[data-api]');
    await f.wait('[data-status]', 'Saving');
    await f.call('[data-api]');
    await f.call('[data-discard]');
    await f.wait('[data-attempts]', 1);
    await f.call('[data-hold]');
    await f.wait('[data-status]', 'Saved');
    await f.consistent();
    await f.wait('[data-attempts]', 1);
});

for (const [policy, mode] of Object.entries(policies)) {
    const replace = policy === 'replace';
    test(policy + '-incomplete-discard', mode, async (page, f) => {
        await f.field('[data-outcome]').selectOption('Failure');
        await f.click('[data-hold]');
        await f.input.fill('2026-1');
        await f.input.press('Tab');
        await f.field('[data-date-error]').waitFor();
        await f.click('[data-discard]');
        await f.wait('[data-status]', 'Discarding');
        if (replace) await f.input.waitFor({ state: 'detached' });
        await f.call('[data-hold]');
        await f.wait('[data-status]', 'Rejected');
        await f.ready();
        await f.input.waitFor();
        assert.equal(await f.input.inputValue(), replace ? '2026-12-21' : '2026-1');
        assert.equal(await f.input.evaluate(el => el.validity.customError), !replace);
        await f.wait('[data-saves]', 0);
        await f.wait('[data-saved]', initial);
        await f.wait('[data-draft]', initial);
    }, replace);

    if (policy === 'refuse') continue;
    test(policy + '-rejected-filter', mode, async (page, f) => {
        await f.field('[data-outcome]').selectOption('Failure');
        await f.click('[data-hold]');
        const { popup } = await f.open('list');
        const filter = page.locator('input[role=combobox]:visible');
        await filter.fill('Sou');
        await f.call('[data-submit]');
        await f.wait('[data-status]', 'Saving');
        await popup.waitFor({ state: 'hidden' });
        await f.call('[data-hold]');
        await f.wait('[data-status]', 'Rejected');
        await f.consistent(initial, initial, 0, 0);
        await f.open('list');
        assert.equal(await filter.inputValue(), replace ? '' : 'Sou');
    }, replace);
}

for (const kind of ['date', 'list']) {
    test('protect-reattach-' + kind, '/protect', async (page, f) => {
        await f.click('[data-hold]');
        const overlay = await f.open(kind);
        // Park the actual vendor panel, then return it during Save and send
        // a selection in the same browser turn as the reattachment.
        await overlay.panel.evaluate(el => el.remove());
        await f.call('[data-submit]');
        await f.wait('[data-status]', 'Saving');
        const count = await overlay.panel.evaluate((panel, choice) => {
            let hits = 0;
            choice.addEventListener('click', () => hits++, { once: true });
            document.body.append(panel);
            choice.click();
            return hits;
        }, overlay.cell);
        assert.equal(count, 0);
        await blocked(overlay);
        await f.call('[data-hold]');
        await f.wait('[data-status]', 'Saved');
        await f.consistent();
        await usable(f, kind);
    });
}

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
