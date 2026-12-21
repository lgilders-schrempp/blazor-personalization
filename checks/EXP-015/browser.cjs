const assert = require('node:assert/strict');
const { popupWorkflows } = require('../shared/popup-workflows.cjs');

const standalone = new URL(process.env.EXP_URL || 'http://127.0.0.1:5321');
const configured = new URL(process.env.CONFIGURED_URL || 'http://127.0.0.1:5322');
const fallback = new URL(process.env.FALLBACK_URL || 'http://127.0.0.1:5323');
const editor = new URL(process.env.EDITOR_URL || 'http://127.0.0.1:5324');
for (const url of [fallback, editor])
    assert.ok(['localhost', '127.0.0.1', '[::1]'].includes(url.hostname));

const modulePath = '/_content/Sivas.Personalization.PopupGuard/SivasPopupGuard.razor.js';
const { run, test, form, preview, blocked, usable, initial, attack } = popupWorkflows({
    standalone, configured, modulePath, adapterModule: '/_content/Sivas.Personalization.Radzen/DateInput.razor.js',
    async startup(page, f) {
        const retry = page.getByRole('button', { name: 'Retry' });
        await retry.waitFor();
        // This wrapper does not even mount business controls until protected.
        assert.equal(await page.locator('[data-sivas-business]').count(), 0);
        assert.equal(await page.locator('[data-api]').count(), 0);
        await retry.click();
        await f.ready();
        await f.call('[data-layout]');
        await f.applied(40);
    },
    async duplicate(page) {
        const refused = await page.locator('[data-sivas-popup-guard]').evaluate(async (el, path) => {
            const module = await import(path);
            try { module.connect(el).dispose(); }
            catch (error) { return error.message === 'Popup protection requires a unique, mounted scope.'; }
            return false;
        }, modulePath);
        assert.ok(refused);
    }
});

const local = 'DateInput.razor.js', generic = 'SivasPopupGuard.razor.js';

// Observe actual writers and event handlers in the browser, independent
// of the negotiation result. Never instrument a production module.
async function trace(panel) {
    await panel.evaluate(el => {
        const inert = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'inert');
        const record = el.actions = { writers: [], handlers: [], escapes: 0 };
        const caller = () => new Error().stack.match(/(DateInput|SivasPopupGuard)\.razor\.js/)?.[0];
        Object.defineProperty(el, 'inert', {
            configurable: true, get() { return inert.get.call(this); },
            set(next) {
                if (next) record.writers.push(caller());
                inert.set.call(this, next);
            }
        });
        el.addEventListener('keydown', e => {
            if (e.key === 'Escape') record.escapes++;
        }, true);
        const stop = Event.prototype.stopImmediatePropagation;
        Event.prototype.stopImmediatePropagation = function () {
            if (this.target && el.contains(this.target) && ['click', 'keydown'].includes(this.type))
                record.handlers.push(caller());
            return stop.call(this);
        };
    });
}

async function verifyOwner(overlay, expected) {
    await blocked(overlay);
    const actions = await overlay.panel.evaluate(el => el.actions);
    assert.deepEqual(actions.writers, [expected]);
    assert.deepEqual(actions.handlers, [expected, expected]);
    assert.equal(actions.escapes, expected === generic ? 1 : 0);
}

async function switchGuard(page, text) {
    await page.locator('[data-guard-toggle]').evaluate(b => b.click());
    await page.waitForFunction(value => document.querySelector('[data-guard-status]')?.textContent === value, text);
}

async function hold(f, overlay, expected) {
    await trace(overlay.panel);
    await f.call('[data-api]');
    await f.wait('[data-status]', 'Saving');
    await verifyOwner(overlay, expected);
    await f.call('[data-hold]');
    await f.wait('[data-status]', 'Saved');
    await overlay.popup.waitFor({ state: 'hidden' });
    await f.ready();
}

for (const [name, origin, owner, tools] of [
    ['delegated', standalone, generic, false],
    ['both', configured, generic, true],
    ['fallback', fallback, local, false],
    ['editor', editor, local, true]
]) {
    const route = mode => new URL('/' + mode, origin);
    test(name + '-owner', origin, async (page, f) => {
        await f.click('[data-hold]');
        const overlay = await f.open('date');
        await hold(f, overlay, owner);
        await f.consistent();
        if (tools) {
            const next = await f.open('date');
            await trace(next.panel);
            await f.call('#first-personalize');
            await preview(f);
            await verifyOwner(next, owner);
            await f.click('#first-cancel-layout');
        }
        await f.ready();
        await usable(f, 'date');
        const assets = await page.evaluate(() => performance.getEntriesByType('resource').map(e => new URL(e.name).pathname));
        assert.equal(assets.filter(p => p.endsWith('/DateInput.razor.js')).length, 1);
        assert.equal(assets.filter(p => p === modulePath).length, owner === generic ? 1 : 0);
        assert.equal(assets.some(p => p.includes('Personalization.Configurator')), tools);
    });

    test(name + '-lazy-reopen', route('lazy'), async (page, f) => {
        await f.click('[data-hold]');
        const overlay = await f.open('date');
        await f.call('[data-api]');
        await f.wait('[data-status]', 'Saving');
        await blocked(overlay);
        await f.call('[data-hold]');
        await f.consistent();
        await usable(f, 'date');
    });

    if (owner === local) {
        for (const step of ['acquire', 'release']) {
            test(name + '-incoming-' + step, origin, async (page, f) => {
                await attack(page, f, 'date', step, () => f.call('[data-layout]'));
                await f.applied(40);
                await f.consistent(initial, initial, 0, 0);
                await usable(f, 'date');
            });
        }
        continue;
    }

    test(name + '-switch', route('dynamic'), async (page, f) => {
        const before = await f.input.elementHandle();
        await f.click('[data-hold]');
        const overlay = await f.open('date');
        await switchGuard(page, 'Busy — unchanged');
        await hold(f, overlay, generic);
        await switchGuard(page, 'Local fallback');
        await f.click('[data-hold]');
        const second = await f.open('date');
        await trace(second.panel);
        await f.call('[data-api]');
        await f.wait('[data-status]', 'Saving');
        await switchGuard(page, 'Busy — unchanged');
        await verifyOwner(second, local);
        await f.call('[data-hold]');
        await f.wait('[data-saves]', 2);
        await second.popup.waitFor({ state: 'hidden' });
        await f.ready();
        await switchGuard(page, 'Layer 2 enabled');
        await f.click('[data-hold]');
        await hold(f, await f.open('date'), generic);
        assert.ok(await before.evaluate(el => el.isConnected));
        await f.consistent(initial, initial, 0, 3);
        await usable(f, 'date');
    });

    test(name + '-mixed', route('mixed'), async (page, first) => {
        const second = form(page, 'second');
        await second.ready();
        for (const [f, expected] of [[first, generic], [second, local]]) {
            await f.click('[data-hold]');
            await hold(f, await f.open('date'), expected);
            await f.consistent();
        }
        await usable(first, 'date');
        await usable(second, 'date');
    });
}

// Exercise unsupported linkage and editor-local restrictions in the same
// deployment as a working Layer 2 owner.
test('no-button-local', new URL('/no-button', standalone), async (page, f) => {
    await f.click('[data-hold]');
    await f.input.press('Alt+ArrowDown');
    const popup = page.locator('body > .rz-datepicker-popup-container');
    await popup.waitFor();
    assert.equal(await f.trigger('date').count(), 0);
    const overlay = { panel: await popup.elementHandle(), popup,
        cell: await popup.locator('[id$="-day-2026-12-23"]').elementHandle() };
    await hold(f, overlay, local);
    await f.consistent();
    await f.input.press('Alt+ArrowDown');
    await popup.waitFor();
    await popup.locator('[id$="-day-2026-12-23"]').click();
    await f.wait('[data-changes]', 1);
});

test('missing-link-local', new URL('/dynamic', configured), async (page, f) => {
    await f.click('[data-hold]');
    const overlay = await f.open('date');
    const id = await f.trigger('date').getAttribute('aria-controls');
    await f.trigger('date').evaluate(button => {
        button.removeAttribute('aria-controls');
        button.removeAttribute('aria-expanded');
    });
    await switchGuard(page, 'Busy — unchanged');
    await hold(f, overlay, local);
    await f.field('[aria-haspopup=dialog]').first().evaluate((button, id) => button.setAttribute('aria-controls', id), id);
    await f.consistent();
    await usable(f, 'date');
});

for (const mode of ['readonly', 'disabled']) {
    test(mode + '-local', new URL('/' + mode, standalone), async (page, f) => {
        const host = f.field('[data-date-editor]:not([data-sivas-unsettled])');
        await host.waitFor();
        assert.equal(await f.input.evaluate((input, key) => input[key], mode === 'readonly' ? 'readOnly' : 'disabled'), true);
        await f.trigger('date').evaluate(button => button.click());
        await f.input.evaluate(input => input.dispatchEvent(new KeyboardEvent('keydown',
            { bubbles: true, cancelable: true, altKey: true, key: 'ArrowDown' })));
        await f.click('[data-submit]');
        await f.consistent();
        assert.ok(await host.evaluate(h => {
            const panel = document.getElementById(h.dataset.sivasPopupFallback);
            return panel.inert && !panel.getClientRects().length;
        }));
    });
}

test('editor-local-veto', standalone, async (page, f) => {
    const overlay = await f.open('date');
    await trace(overlay.panel);
    // Reproduce the marker that ConnectedEditorInput sets during a callback.
    const host = f.field('[data-date-editor]');
    await host.evaluate(el => el.setAttribute('data-sivas-unsettled', ''));
    await overlay.popup.waitFor({ state: 'hidden' });
    await verifyOwner(overlay, local);
    await host.evaluate(el => el.removeAttribute('data-sivas-unsettled'));
    await usable(f, 'date');
});

test('failed-editor-attachment', configured, async (page, f) => {
    await page.route('**/DateInput.razor.js', route => route.fulfill({
        contentType: 'text/javascript', body: 'export function connect() { throw new Error("Missing calendar"); }'
    }));
    await page.reload();
    await f.field('[data-date-unavailable]').waitFor();
    assert.ok(await f.input.isDisabled());
    await f.call('[data-api]');
    await f.field('[data-input-blocked]').waitFor();
    await f.wait('[data-attempts]', 0);
    await f.wait('[data-saves]', 0);
});

for (const mode of ['inline', 'calendar-only']) {
    test(mode + '-picker', configured, async (page, f) => {
        await page.goto(new URL('/' + mode, configured).href);
        await f.ready();
        const host = f.field('[data-date-editor]:not([data-sivas-unsettled])');
        await host.waitFor();
        assert.equal(await f.input.count(), 0);
        if (mode === 'inline') {
            assert.equal(await host.getAttribute('data-sivas-popup-fallback'), '');
            await host.locator('[id$="-day-2026-12-23"]').click();
            await f.wait('[data-changes]', 1);
            assert.equal(await page.locator('body > .rz-datepicker-popup-container').count(), 0);
        } else {
            const overlay = await f.open('date');
            await trace(overlay.panel);
            await f.call('#first-personalize');
            await preview(f);
            await verifyOwner(overlay, generic);
            await f.click('#first-cancel-layout');
            await f.ready();
            await usable(f, 'date');
        }
    });
}

for (const [name, origin] of [['delegated', standalone], ['fallback', fallback]]) {
    test(name + '-keyboard-focus', origin, async (page, f) => {
        await f.field('#first-deliveryDate:enabled').waitFor();
        await f.input.press('Alt+ArrowDown');
        const panel = page.locator('body > .rz-datepicker-popup-container');
        await panel.waitFor();
        await page.waitForFunction(() => document.activeElement?.closest('.rz-datepicker-popup-container'));
        await page.keyboard.press('Escape');
        await panel.waitFor({ state: 'hidden' });
        await page.waitForFunction(() => document.activeElement?.id === 'first-deliveryDate');
        await f.consistent(initial, initial, 0, 0);
        await usable(f, 'date');
    });
}

test('closing-switch', new URL('/dynamic', standalone), async (page, f) => {
    await f.click('[data-hold]');
    const overlay = await f.open('date');
    // Keep a real closing calendar visible after the business unlock.
    const style = await page.addStyleTag({ content: 'body > .rz-datepicker-popup-container { display: block !important; }' });
    await f.call('[data-api]');
    await f.wait('[data-status]', 'Saving');
    await blocked(overlay);
    await f.trigger('date').evaluate(button => button.setAttribute('aria-expanded', 'false'));
    await f.call('[data-hold]');
    await f.wait('[data-status]', 'Saved');
    await f.ready();
    assert.ok(await overlay.popup.isVisible());
    await blocked(overlay);
    await switchGuard(page, 'Busy — unchanged');
    await style.evaluate(el => el.remove());
    await overlay.popup.waitFor({ state: 'hidden' });
    await switchGuard(page, 'Local fallback');
    await f.consistent();
});

test('unsupported-role', standalone, async (page, f) => {
    await f.click('[data-hold]');
    const overlay = await f.open('date');
    await overlay.panel.evaluate(panel => panel.role = 'group');
    await hold(f, overlay, local);
    await overlay.panel.evaluate(panel => panel.role = 'dialog');
    await f.consistent();
    await usable(f, 'date');
});

run();
