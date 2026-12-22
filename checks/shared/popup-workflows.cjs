// The race fixtures delay the existing browser guard. No test hooks are
// compiled into the framework, application, or vendor controls.
const assert = require('node:assert/strict');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');

// Both hosts exercise the same workflow assertions. Only attachment and
// ownership diagnostics differ between the application and packaged guard.
function popupWorkflows({ standalone, configured, modulePath, startup, duplicate, adapterModule }) {
    for (const url of [standalone, configured])
        assert.ok(['localhost', '127.0.0.1', '[::1]'].includes(url.hostname));

    const initial = '2026-12-21 · North · SH-100';
    const cases = [];
    function test(name, url, action) {
        cases.push({ name, url, action });
    }

    function form(page, prefix = 'first') {
        const id = '#' + prefix + '-order';
        const field = selector => page.locator(id).locator(selector);
        const click = selector => field(selector).click();
        const call = selector => field(selector).evaluate(el => el.click());
        const wait = (selector, value) => page.waitForFunction(([selector, value]) =>
            document.querySelector(selector)?.textContent.trim() === value, [id + ' ' + selector, String(value)]);
        const ready = () => field('[data-bridge]:not([inert]) [data-sivas-content]:not([disabled]):not([inert])').waitFor();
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
        return { trigger, consistent, reference, field, click, call, wait, ready, queued, width, input, applied, open };
    }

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
        const id = await f.trigger(kind).getAttribute('aria-controls');
        if (id) await f.trigger(kind).page().locator('[id="' + id + '"]').waitFor({ state: 'hidden' });
        const { choice, popup } = await f.open(kind);
        await choice.click();
        await popup.waitFor({ state: 'hidden' });
        await f.wait('[data-changes]', 1);
        await f.wait('[data-draft]', expected);
    }

    // Dispatch at the browser lock itself, before observer delivery and before
    // the application callback. This is intentionally only test interception.
    async function instrument(page, f) {
        await page.route(url => url.pathname.endsWith('/documentGuard.js') && !url.search, route =>
            route.fulfill({ contentType: 'text/javascript', body: `
                export * from './documentGuard.js?original';
                import { tryLock as original, release as unlock } from './documentGuard.js?original';
                function select(step) {
                    if (window.step !== step) return;
                    window.step = null;
                    window.connected = window.choice.isConnected;
                    window.hits = 0;
                    // A moved date field may retire the original cell entirely.
                    // Exercise its live replacement if one exists at release.
                    const trigger = document.querySelector('[aria-haspopup=' + window.popupRole + '][aria-controls]');
                    const target = trigger && document.getElementById(trigger.getAttribute('aria-controls'));
                    const cell = window.connected ? window.choice :
                        target?.querySelector(window.popupRole === 'dialog' ? '[id$="-day-2026-12-23"]' : '[role=option]');
                    if (!cell) return;
                    cell.addEventListener('click', () => window.hits++, { once: true });
                    cell.click();
                }
                export function tryLock(...args) {
                    const granted = original(...args);
                    if (granted) select('acquire');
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

    async function attack(page, f, kind, step, action, finish) {
        await instrument(page, f);
        const overlay = await f.open(kind);
        await overlay.cell.evaluate((el, step) => {
            window.choice = el;
            window.popupRole = el.closest('[role=listbox]') ? 'listbox' : 'dialog';
            window.step = step;
        }, step);
        await action();
        if (finish) await finish(overlay);
        await page.waitForFunction(() => window.step === null);
        const result = await page.evaluate(() => [window.connected, window.hits]);
        if (step === 'acquire') assert.ok(result[0], 'Control must still be attached at acquisition');
        assert.equal(result[1], 0);
    }

    const variants = [
        { name: 'standalone', origin: standalone, path: '/', editor: false },
        { name: 'configured', origin: configured, path: '/', editor: true },
        { name: 'dynamic', origin: configured, path: '/dynamic', editor: true }
    ];

    function preview(f) {
        return f.field('[data-select-item=deliveryDate]').waitFor();
    }

    async function edit(f) {
        await preview(f);
        await f.click('[data-select-item=deliveryDate]');
        await f.field('[data-edit=width]').fill('35');
        await f.field('[data-edit=width]').press('Enter');
        await f.width(35);
        await f.field('[data-edit=group]').selectOption('dispatch');
        await f.field('[data-group=dispatch] [data-item=deliveryDate]').waitFor();
    }

    async function guardAssets(page, editor) {
        // The historical Radzen fallback imports independently of the popup guard.
        if (adapterModule) {
            await page.waitForFunction(path => performance.getEntriesByType('resource')
                .some(entry => new URL(entry.name).pathname === path), adapterModule);
        }
        const scripts = await page.evaluate(() => performance.getEntriesByType('resource')
            .map(r => new URL(r.name).pathname).filter(p => p.endsWith('.js')));
        assert.equal(scripts.filter(p => p.endsWith(modulePath)).length, 1);
        const adapters = scripts.filter(p => /DateInput|PopupActions|Sivas\.Personalization\.Radzen/.test(p));
        assert.deepEqual(adapters, adapterModule ? [adapterModule] : []);
        if (!editor) assert.ok(!scripts.some(p => /Configurator/.test(p)));
    }

    for (const { name, origin, path, editor } of variants) {
        const direct = new URL(path, origin);
        const boundary = new URL(name === 'dynamic' ? '/dynamic-boundary' : '/boundary', origin);
        const scenario = (suffix, action, url = direct) => test(name + '-' + suffix, url, action);

        scenario('assets', async (page, f) => {
            if (editor) {
                await f.click('#first-personalize');
                await preview(f);
                await f.click('#first-cancel-layout');
                await f.ready();
            } else assert.equal(await f.field('#first-personalize').count(), 0);
            await guardAssets(page, editor);
        });

        for (const kind of ['date', 'list']) {
            for (const step of ['acquire', 'release']) {
                scenario(kind + '-business-' + step, async (page, f) => {
                    await attack(page, f, kind, step, () => f.call('[data-submit]'));
                    await f.wait('[data-status]', 'Saved');
                    await f.consistent();
                    await f.wait('[data-writes]', 0);
                    await usable(f, kind);
                });

                scenario(kind + '-incoming-' + step, async (page, f) => {
                    await attack(page, f, kind, step, () => f.call('[data-layout]'));
                    await f.applied(40);
                    await f.consistent(initial, initial, 0, 0);
                    await f.wait('[data-writes]', 0);
                    await usable(f, kind);
                });

                if (editor) scenario(kind + '-preview-' + step, async (page, f) => {
                    await attack(page, f, kind, step, () => f.call('#first-personalize'), async overlay => {
                        await preview(f);
                        await blocked(overlay);
                        await f.click('#first-cancel-layout');
                    });
                    await f.consistent(initial, initial, 0, 0);
                    await f.width(50);
                    await f.wait('[data-writes]', 0);
                    await usable(f, kind);
                });
            }

            scenario(kind + '-boundary', async (page, f) => {
                const overlay = await f.open(kind);
                await f.call('[data-layout]');
                await f.queued();
                await f.width(50);
                assert.ok(await overlay.popup.isVisible());
                await overlay.choice.click();
                await f.wait('[data-draft]', updated(kind));
                await f.click('[data-submit]');
                await f.applied(40);
                await f.consistent(updated(kind), undefined, 1);
                await f.wait('[data-writes]', 0);
            }, boundary);

            scenario(kind + '-save-to-layout', async (page, f) => {
                await f.click('[data-hold]');
                const overlay = await f.open(kind);
                await f.call('[data-api]');
                await f.wait('[data-status]', 'Saving');
                await f.call('[data-layout]');
                await f.queued();
                await f.width(50);
                await blocked(overlay);
                await f.call('[data-hold]');
                await f.applied(40);
                await f.consistent();
                await f.wait('[data-attempts]', 1);
                // The form may unlock before the departing list is hidden.
                if (await overlay.panel.evaluate(el => el.isConnected && !!el.getClientRects().length))
                    await blocked(overlay);
                await overlay.popup.waitFor({ state: 'hidden' });
                await usable(f, kind);
            });

            scenario(kind + '-discard', async (page, f) => {
                await f.click('[data-hold]');
                const overlay = await f.open(kind);
                await f.call('[data-discard]');
                await f.wait('[data-status]', 'Discarding');
                await blocked(overlay);
                await f.call('[data-hold]');
                await f.wait('[data-status]', 'Discarded');
                await f.consistent(initial, initial, 0, 0);
                await usable(f, kind);
            });

            if (!editor) continue;
            scenario(kind + '-layout-save', async (page, f) => {
                const overlay = await f.open(kind);
                await f.call('#first-personalize');
                await preview(f);
                await blocked(overlay);
                await edit(f);
                await f.click('#first-save-layout');
                await f.wait('[data-writes]', 1);
                await f.consistent(initial, initial, 0, 0);
                await f.width(35);
                const saved = JSON.parse(await f.field('[data-export]').textContent());
                assert.deepEqual(saved.components.deliveryDate, { container: 'dispatch', widthPercent: 35 });
                await usable(f, kind);
            });
        }

        scenario('typing', async (page, f) => {
            await f.reference.fill('Uncommitted');
            await f.call('[data-layout]');
            await f.queued();
            await f.width(50);
            assert.equal(await f.reference.inputValue(), 'Uncommitted');
            assert.equal(await f.reference.evaluate(el => document.activeElement === el), true);
            await f.reference.press('Tab');
            await f.wait('[data-changes]', 1);
            await f.click('[data-submit]');
            await f.applied(40);
            await f.consistent(initial.replace('SH-100', 'Uncommitted'), undefined, 1);
        });

        scenario('invalid', async (page, f) => {
            await f.input.fill('2026-1');
            await f.input.press('Tab');
            await f.field('[data-date-error]').waitFor();
            await f.call('[data-layout]');
            await f.queued();
            await f.click('[data-submit]');
            await f.field('[data-input-blocked]').waitFor();
            assert.equal(await f.input.inputValue(), '2026-1');
            await f.width(50);
            await f.wait('[data-attempts]', 0);
            await f.click('[data-discard]');
            await f.applied(40);
            await f.consistent(initial, initial, 0, 0);
        });

        if (editor) {
            for (const action of ['save', 'cancel']) {
                scenario('preview-to-incoming-' + action, async (page, f) => {
                    const overlay = await f.open('list');
                    await f.call('#first-personalize');
                    await edit(f);
                    await f.call('[data-layout]');
                    await f.queued();
                    await blocked(overlay);
                    await f.click('#first-' + action + '-layout');
                    await f.applied(40);
                    await f.wait('[data-writes]', action === 'save' ? 1 : 0);
                    if (action === 'save') {
                        const local = JSON.parse(await f.field('[data-export]').textContent());
                        assert.equal(local.components.deliveryDate.widthPercent, 35);
                    }
                    await f.consistent(initial, initial, 0, 0);
                    await usable(f, 'date');
                });
            }
        }
    }

    for (const { name, origin, path, editor } of variants) {
        const direct = new URL(path, origin);
        const boundary = new URL(name === 'dynamic' ? '/dynamic-boundary' : '/boundary', origin);
        test(name + '-repeat', boundary, async (page, f) => {
            await f.call('[data-layout]');
            await f.queued();
            await f.click('[data-submit]');
            await f.applied(40);
            await f.call('[data-layout]');
            await f.click('[data-submit]');
            await f.wait('[data-saves]', 2);
            await f.consistent(initial, initial, 0, 2);
            await usable(f, 'list');
        });

        test(name + '-retry', direct, async (page, f) => {
            await f.field('[data-outcome]').selectOption('Failure');
            await f.click('[data-hold]');
            const overlay = await f.open('list');
            const search = page.locator('input[role=combobox]:visible');
            await search.fill('Sou');
            await f.call('[data-submit]');
            await f.field('[data-input-blocked]').waitFor();
            await f.wait('[data-attempts]', 0);
            assert.equal(await search.inputValue(), 'Sou');
            await search.blur();
            await f.field('[data-popup-search]').waitFor({ state: 'hidden' });
            await f.call('[data-submit]');
            await f.wait('[data-status]', 'Saving');
            await blocked(overlay);
            await overlay.popup.waitFor({ state: 'hidden' });
            await f.call('[data-hold]');
            await f.wait('[data-status]', 'Rejected');
            await f.consistent(initial, initial, 0, 0);
            const { choice } = await f.open('list');
            assert.equal(await page.locator('input[role=combobox]:visible').inputValue(), 'Sou');
            await choice.click();
            await f.wait('[data-changes]', 1);
            await f.field('[data-outcome]').selectOption('Success');
            await f.click('[data-submit]');
            await f.wait('[data-status]', 'Saved');
            await f.consistent(updated('list'), undefined, 1);
        });

        if (editor) test(name + '-dirty-entry', boundary, async (page, f) => {
            await f.reference.fill('Uncommitted');
            await f.reference.press('Tab');
            await f.wait('[data-changes]', 1);
            await f.call('[data-layout]');
            await f.queued();
            await f.click('#first-personalize');
            await f.click('#first-save-record');
            await preview(f);
            assert.equal(await f.field('[data-bridge]').evaluate(el => el.inert), false);
            await f.click('#first-cancel-layout');
            await f.queued();
            await f.ready();
            await f.width(50);
            await f.click('[data-discard]');
            await f.applied(40);
            await f.consistent(initial.replace('SH-100', 'Uncommitted'), undefined, 1);
            await f.wait('[data-writes]', 0);
        });
    }

    const dynamic = new URL('/dynamic', configured);
    async function toggle(f, enabled) {
        await f.call('[data-toggle]');
        await f.field('#first-personalize').waitFor({ state: enabled ? 'visible' : 'detached' });
    }

    for (const kind of ['date', 'list']) {
        test('withdraw-' + kind, dynamic, async (page, f) => {
            const overlay = await f.open(kind);
            await f.call('#first-personalize');
            await preview(f);
            await blocked(overlay);
            await edit(f);
            await toggle(f, false);
            await f.ready();
            await f.width(50);
            await f.wait('[data-writes]', 0);
            await f.click('[data-hold]');
            const after = await f.open(kind);
            await f.call('[data-submit]');
            await f.wait('[data-status]', 'Saving');
            await blocked(after);
            await f.call('[data-hold]');
            await f.wait('[data-status]', 'Saved');
            await f.consistent();
            await toggle(f, true);
            await f.click('#first-personalize');
            await preview(f);
            await f.click('#first-cancel-layout');
            await f.ready();
            await usable(f, kind);
        });

        test('toggle-during-save-' + kind, dynamic, async (page, f) => {
            await f.click('[data-hold]');
            const overlay = await f.open(kind);
            await f.call('[data-submit]');
            await f.wait('[data-status]', 'Saving');
            await toggle(f, false);
            await blocked(overlay);
            await toggle(f, true);
            await blocked(overlay);
            await f.call('[data-layout]');
            await f.queued();
            await f.call('[data-hold]');
            await f.applied(40);
            await f.consistent();
            await f.wait('[data-writes]', 0);
            await usable(f, kind);
        });

        test('toggle-open-' + kind, dynamic, async (page, f) => {
            await toggle(f, false);
            const overlay = await f.open(kind);
            await toggle(f, true);
            assert.equal(await overlay.popup.isVisible(), true);
            await f.call('#first-personalize');
            await preview(f);
            await blocked(overlay);
            await f.call('[data-layout]');
            await f.queued();
            await toggle(f, false);
            await f.applied(40);
            await f.consistent(initial, initial, 0, 0);
            await f.wait('[data-writes]', 0);
            await usable(f, kind);
        });

        test('late-' + kind, dynamic, async (page, f) => {
            const overlay = await f.open(kind);
            await overlay.panel.evaluate(el => el.remove());
            await f.call('#first-personalize');
            await preview(f);
            const hits = await overlay.panel.evaluate((panel, choice) => {
                let count = 0;
                choice.addEventListener('click', () => count++, { once: true });
                document.body.append(panel);
                choice.click();
                return count;
            }, overlay.cell);
            assert.equal(hits, 0);
            await blocked(overlay);
            await f.click('#first-cancel-layout');
            await f.consistent(initial, initial, 0, 0);
            await usable(f, kind);
        });
    }

    for (const [name, origin] of [['standalone', standalone], ['configured', configured]]) {
        test(name + '-pair', new URL('/pair', origin), async (page, first) => {
            const second = form(page, 'second');
            await second.ready();
            const overlay = await second.open('list');
            if (origin === standalone) {
                await first.call('[data-layout]');
                await first.applied(40);
            } else {
                await first.call('#first-personalize');
                await preview(first);
            }
            assert.equal(await overlay.panel.evaluate(el => el.inert), false);
            await overlay.choice.click();
            await second.consistent(updated('list'), initial, 1, 0);
            if (origin !== standalone) await first.click('#first-cancel-layout');
            await first.consistent(initial, initial, 0, 0);
        });

        test(name + '-startup', origin, async (page, f) => {
            await page.route(url => url.pathname.endsWith(modulePath) && !url.search, route =>
                route.fulfill({ contentType: 'text/javascript', body: `
                    import { connect as original } from '${modulePath}?original';
                    let first = true;
                    export function connect(surface) {
                        if (first) {
                            first = false;
                            throw new Error('Simulated connection failure');
                        }
                        return original(surface);
                    }` }));
            await page.reload();
            await startup(page, f, origin);
            await f.consistent(initial, initial, 0, 0);
            await usable(f, 'date');
        });

        test(name + '-duplicate-owner', origin, async (page, f) => {
            await duplicate(page, f);
            await f.click('[data-hold]');
            const overlay = await f.open('date');
            await f.call('[data-api]');
            await f.wait('[data-status]', 'Saving');
            await blocked(overlay);
            await f.call('[data-hold]');
            await f.wait('[data-status]', 'Saved');
            await f.consistent();
        });

        test(name + '-teardown', new URL('/lazy', origin), async (page, f) => {
            const overlay = await f.open('date');
            if (origin === configured) {
                await f.call('#first-personalize');
                await preview(f);
            } else {
                await f.call('[data-hold]');
                await f.call('[data-api]');
                await f.wait('[data-status]', 'Saving');
            }
            await blocked(overlay);
            await page.locator('[data-mount]').click();
            await page.locator('#first-order').waitFor({ state: 'detached' });
            await page.waitForFunction(el => !el.isConnected, overlay.panel);
            await page.locator('[data-mount]').click();
            await f.consistent(initial, initial, 0, 0);
            await usable(f, 'date');
        });
    }

    test('closing-panel', standalone, async (page, f) => {
        // A deterministic tail to a dismissal. No timer or vendor class is needed.
        await f.click('[data-hold]');
        await f.click('[data-submit]');
        await f.wait('[data-status]', 'Saving');
        await f.field('[data-sivas-business]').evaluate(root => {
            const trigger = document.createElement('button');
            trigger.setAttribute('aria-haspopup', 'dialog');
            trigger.setAttribute('aria-controls', 'closing-panel');
            trigger.setAttribute('aria-expanded', 'false');
            root.append(trigger);
            const panel = document.createElement('div');
            panel.id = 'closing-panel';
            panel.role = 'dialog';
            panel.textContent = 'Closing';
            document.body.append(panel);
        });
        const panel = page.locator('#closing-panel');
        await panel.waitFor();
        await f.call('[data-hold]');
        await f.wait('[data-status]', 'Saved');
        await f.ready();
        const result = await panel.evaluate(el => {
            let count = 0;
            el.addEventListener('click', () => count++);
            el.click();
            return [el.inert, count];
        });
        assert.deepEqual(result, [true, 0]);
        await panel.evaluate(el => el.hidden = true);
        await page.waitForFunction(() => !document.querySelector('#closing-panel').inert);
        await f.consistent();
    });

    test('one-guard-across-toggles', dynamic, async (page, f) => {
        await page.route(url => url.pathname.endsWith(modulePath) && !url.search, route =>
            route.fulfill({ contentType: 'text/javascript', body: `
                import { connect as original } from '${modulePath}?original';
                window.counts = [0, 0];
                export function connect(surface) {
                    const guard = original(surface);
                    window.counts[0]++;
                    return { dispose() { window.counts[1]++; guard.dispose(); } };
                }` }));
        await page.reload();
        await f.ready();
        for (let i = 0; i < 3; i++) {
            await toggle(f, false);
            await toggle(f, true);
        }
        await f.click('[data-replace]');
        await f.wait('[data-status]', 'Replaced');
        await f.click('#first-personalize');
        await preview(f);
        await toggle(f, false);
        await f.ready();
        assert.deepEqual(await page.evaluate(() => window.counts), [1, 0]);
        await page.locator('[data-mount]').click();
        await page.waitForFunction(() => window.counts[1] === 1);
        assert.deepEqual(await page.evaluate(() => window.counts), [1, 1]);
    });

    for (const { name, origin, path, editor } of variants) {
        const direct = new URL(path, origin);
        const boundary = new URL(name === 'dynamic' ? '/dynamic-boundary' : '/boundary', origin);
        test(name + '-incoming-filter', direct, async (page, f) => {
            const { choice } = await f.open('list');
            const filter = page.locator('input[role=combobox]:visible');
            await filter.fill('Sou');
            await f.call('[data-layout-list]');
            await f.queued();
            assert.equal(await filter.inputValue(), 'Sou');
            assert.equal(await filter.evaluate(el => document.activeElement === el), true);
            await choice.click();
            await f.wait('[data-changes]', 1);
            await f.click('[data-submit]');
            await f.field('[data-group=dispatch] [data-item=carrier][data-width="35"]').waitFor();
            await f.consistent(updated('list'), undefined, 1);
            await f.wait('[data-writes]', 0);
        });

        test(name + '-latest', boundary, async (page, f) => {
            const overlay = await f.open('list');
            await f.call('[data-layout]');
            await f.queued();
            await f.call('[data-layout-list]');
            await f.call('[data-submit]');
            await f.field('[data-group=dispatch] [data-item=carrier][data-width="35"]').waitFor();
            await f.width(50);
            await f.consistent();
            await overlay.popup.waitFor({ state: 'hidden' });
            await usable(f, 'list');
        });

        if (editor) test(name + '-preview-filter', direct, async (page, f) => {
            const { popup } = await f.open('list');
            const filter = page.locator('input[role=combobox]:visible');
            await filter.fill('Sou');
            await f.call('#first-personalize');
            // This form supplies Save and Discard, so a failed clean check
            // presents the normal record decision. Keep editing and retry.
            await f.field('#first-stay').waitFor();
            assert.equal(await f.field('[data-select-item]').count(), 0);
            assert.equal(await filter.inputValue(), 'Sou');
            await f.call('#first-stay');
            await f.field('#first-stay').waitFor({ state: 'detached' });
            await filter.fill('');
            await f.call('#first-personalize');
            await preview(f);
            await popup.waitFor({ state: 'hidden' });
            await f.click('[data-select-item=carrier]');
            await f.field('[data-edit=group]').selectOption('dispatch');
            await f.field('[data-group=dispatch] [data-item=carrier]').waitFor();
            await f.click('#first-save-layout');
            await f.wait('[data-writes]', 1);
            await f.consistent(initial, initial, 0, 0);
            await usable(f, 'list');
        });
    }

    async function run() {
        const names = process.argv.slice(2);
        const selected = cases.filter(test => !names.length || names.includes(test.name));
        assert.ok(selected.length && (!names.length || selected.length === names.length));
        const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH, headless: true });
        let passed = 0, failed = 0;
        try {
            for (const { name, url, action } of selected) {
                const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
                page.setDefaultTimeout(7600);
                const errors = [];
                page.on('pageerror', e => errors.push(e.name));
                page.on('console', m => { if (m.type() === 'error') errors.push(m.text().match(/ERR_[A-Z_]+/)?.[0] || 'Browser console error'); });
                try {
                    await page.goto(url.href);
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

    return { run, test, form, preview, blocked, updated, usable, initial, toggle, attack };
}

module.exports = { popupWorkflows };
