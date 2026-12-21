const assert = require('node:assert/strict');
const { popupWorkflows } = require('../shared/popup-workflows.cjs');

const standalone = new URL(process.env.EXP_URL || 'http://127.0.0.1:5317');
const configured = new URL(process.env.CONFIGURED_URL || 'http://127.0.0.1:5318');
const foundation = new URL(process.env.FOUNDATION_URL || 'http://127.0.0.1:5319');
const editor = new URL(process.env.EDITOR_URL || 'http://127.0.0.1:5320');
for (const url of [foundation, editor])
    assert.ok(['localhost', '127.0.0.1', '[::1]'].includes(url.hostname));

const modulePath = '/_content/Sivas.Personalization.PopupGuard/SivasPopupGuard.razor.js';
const { run, test, preview, blocked, usable, initial, toggle, attack } = popupWorkflows({
    standalone, configured, modulePath,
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

const dynamic = new URL('/dynamic', configured);
const status = '[data-guard-status]';
async function switchGuard(page, expected) {
    await page.locator('[data-guard-toggle]').evaluate(el => el.click());
    await page.waitForFunction(([selector, text]) => document.querySelector(selector)?.textContent === text,
        [status, expected]);
}

for (const [name, origin, guarded, tools] of [
    ['foundation', foundation, false, false],
    ['guard', standalone, true, false],
    ['editor', editor, false, true],
    ['combined', configured, true, true]
]) {
    const generic = new URL('/generic', origin);

    test(name + '-graph', generic, async (page, f) => {
        assert.equal(await page.locator('[data-sivas-popup-guard]').count(), guarded ? 1 : 0);
        assert.equal(await f.field('#first-personalize').count(), tools ? 1 : 0);
        assert.equal(await f.field('[data-popup-search], [data-date-error]').count(), 0);
        if (tools) {
            await f.click('#first-personalize');
            await preview(f);
            await f.click('#first-cancel-layout');
            await f.ready();
        }
        await f.click('[data-submit]');
        await f.wait('[data-status]', 'Saved');
        await f.consistent();
        const scripts = await page.evaluate(() => performance.getEntriesByType('resource')
            .map(r => new URL(r.name).pathname).filter(path => path.endsWith('.js')));
        assert.equal(scripts.filter(p => p === modulePath).length, guarded ? 1 : 0);
        assert.equal(scripts.some(p => /Personalization\.Configurator/.test(p)), tools);
        assert.ok(!scripts.some(p => /shipmentSearch|orderDate|popupGuard\.js|DateInput|PopupActions/.test(p)));
        await usable(f, 'date');
    });

    if (!guarded) continue;
    for (const kind of ['date', 'list']) {
        test(name + '-generic-' + kind, generic, async (page, f) => {
            await f.click('[data-hold]');
            const overlay = await f.open(kind);
            // No host rule is active. Text inside the popup cannot affect
            // the generic guard's decision to protect a locked business region.
            if (kind === 'list') await page.locator('input[role=combobox]:visible').fill('Sou');
            await f.call('[data-api]');
            await f.wait('[data-status]', 'Saving');
            await blocked(overlay);
            await f.call('[data-layout]');
            await f.queued();
            await f.call('[data-hold]');
            await f.applied(40);
            await f.consistent();
            await usable(f, kind);
        });
    }
    if (tools) test(name + '-generic-preview', generic, async (page, f) => {
        await attack(page, f, 'list', 'acquire', () => f.call('#first-personalize'), async overlay => {
            await preview(f);
            await blocked(overlay);
            await f.click('#first-cancel-layout');
        });
        await f.consistent(initial, initial, 0, 0);
    });
}

for (const kind of ['date', 'list']) {
    test('detach-' + kind + '-open', dynamic, async (page, f) => {
        const overlay = await f.open(kind);
        await switchGuard(page, 'Busy — unchanged');
        assert.equal(await overlay.popup.isVisible(), true);
        await f.call('#first-personalize');
        await preview(f);
        await blocked(overlay);
        await f.click('#first-cancel-layout');
        await f.ready();
        await overlay.popup.waitFor({ state: 'hidden' });
        await switchGuard(page, 'Unprotected');
        await switchGuard(page, 'Protected');
        await usable(f, kind);
    });

    test('detach-' + kind + '-locked', dynamic, async (page, f) => {
        await f.click('[data-hold]');
        const overlay = await f.open(kind);
        await f.call('[data-submit]');
        await f.wait('[data-status]', 'Saving');
        await switchGuard(page, 'Busy — unchanged');
        await blocked(overlay);
        await f.call('[data-hold]');
        await f.wait('[data-status]', 'Saved');
        await f.consistent();
        await overlay.popup.waitFor({ state: 'hidden' });
        await switchGuard(page, 'Unprotected');
        // When detached the original controls are still mounted. Never activate
        // a choice while unprotected. Inspect the panel's own inert state only.
        const exposed = await f.open(kind);
        await switchGuard(page, 'Busy — unchanged');
        assert.equal(await exposed.panel.evaluate(el => el.inert), false);
        await page.mouse.click(10, 10);
        await exposed.popup.waitFor({ state: 'hidden' });
        await switchGuard(page, 'Protected');
        await f.click('[data-hold]');
        const next = await f.open(kind);
        await f.call('[data-api]');
        await f.wait('[data-status]', 'Saving');
        await blocked(next);
        await f.call('[data-hold]');
        await f.wait('[data-saves]', 2);
        await f.consistent(initial, initial, 0, 2);
    });
}

for (const enabled of [false, true]) {
    test('lost-switch-' + enabled, dynamic, async (page, f) => {
        await page.route(url => url.pathname === modulePath && !url.search, route =>
            route.fulfill({ contentType: 'text/javascript', body: `
                import { connect as original } from '${modulePath}?actual';
                export function connect(...args) {
                    const real = original(...args);
                    return { ...real, trySetEnabled(next) {
                        const ok = real.trySetEnabled(next);
                        if (ok && next === ${enabled}) throw new Error('Dropped switch reply');
                        return ok;
                    }};
                }` }));
        await page.reload();
        await f.ready();
        const active = () => page.locator('[data-sivas-business]').evaluate(el =>
            !!el[Symbol.for('sivas.popup.protection.v1')]);
        if (enabled) await switchGuard(page, 'Unprotected');
        await switchGuard(page, 'Unknown');
        assert.equal(await active(), enabled);
        await page.click('[data-reassert]');
        await page.waitForFunction(([selector, text]) => document.querySelector(selector)?.textContent === text,
            [status, enabled ? 'Unprotected' : 'Protected']);
        assert.equal(await active(), !enabled);
    });
}

test('guard-and-editor-toggle', dynamic, async (page, f) => {
    await f.click('#first-personalize');
    await preview(f);
    await switchGuard(page, 'Busy — unchanged');
    await toggle(f, false);
    await f.ready();
    await switchGuard(page, 'Unprotected');
    await toggle(f, true);
    await switchGuard(page, 'Protected');
    await f.reference.fill('Retained draft');
    await f.reference.press('Tab');
    await f.wait('[data-changes]', 1);
    const before = await f.reference.elementHandle();
    for (let i = 0; i < 3; i++) {
        await switchGuard(page, 'Unprotected');
        await switchGuard(page, 'Protected');
    }
    assert.equal(await before.evaluate(el => el.isConnected), true);
    await f.consistent(initial.replace('SH-100', 'Retained draft'), initial, 1, 0);
    await f.click('[data-discard]');
    await f.wait('[data-status]', 'Discarded');
    await f.ready();
    const overlay = await f.open('date');
    await f.call('#first-personalize');
    await preview(f);
    await blocked(overlay);
    await f.click('#first-cancel-layout');
    await f.consistent(initial, initial, 1, 0);
});

test('guard-delay', configured, async (page, f) => {
    let unblock;
    const pending = new Promise(resolve => unblock = resolve);
    await page.route(url => url.pathname === modulePath, async route => {
        await pending;
        await route.continue();
    });
    const requested = page.waitForRequest(url => new URL(url.url()).pathname === modulePath);
    await page.reload();
    await requested;
    try {
        await page.getByText('Preparing popup protection…').waitFor();
        assert.equal(await page.locator('[data-sivas-business], [data-api], #first-personalize').count(), 0);
    } finally { unblock(); }
    await f.ready();
    await f.consistent(initial, initial, 0, 0);
});

test('nested-owner', standalone, async (page, f) => {
    const rejected = await page.locator('[data-sivas-popup-guard]').evaluate(async (outer, path) => {
        const module = await import(path);
        const child = document.createElement('div');
        child.setAttribute('data-sivas-popup-guard', '');
        outer.append(child);
        try { module.connect(child).dispose(); }
        catch (error) { return error.message === 'Popup protection requires a unique, mounted scope.'; }
        finally { child.remove(); }
        return false;
    }, modulePath);
    assert.ok(rejected);
    await usable(f, 'date');
});

test('connect-recovery', standalone, async (page, f) => {
    await page.route(url => url.pathname === modulePath && !url.search, route =>
        route.fulfill({ contentType: 'text/javascript', body: `
            import { connect as original } from '${modulePath}?actual';
            let first = true;
            export function connect(...args) {
                const connection = original(...args);
                if (first) {
                    first = false;
                    throw new Error('Dropped the first successful attachment reply');
                }
                return connection;
            }` }));
    await page.reload();
    const retry = page.getByRole('button', { name: 'Retry' });
    await retry.waitFor();
    assert.equal(await page.locator('[data-sivas-business]').count(), 0);
    await retry.click();
    await f.ready();
    await f.click('[data-hold]');
    const overlay = await f.open('date');
    await f.call('[data-api]');
    await f.wait('[data-status]', 'Saving');
    await blocked(overlay);
    await f.call('[data-hold]');
    await f.wait('[data-status]', 'Saved');
    await usable(f, 'date');
});

test('import-recovery', standalone, async (page, f) => {
    let attempts = 0;
    await page.route(url => url.pathname === modulePath, route => ++attempts === 1
        ? route.fulfill({ contentType: 'text/javascript', body: 'throw new Error("Module unavailable");' })
        : route.continue());
    await page.reload();
    const retry = page.getByRole('button', { name: 'Retry' });
    await retry.waitFor();
    assert.equal(await page.locator('[data-sivas-business]').count(), 0);
    await retry.click();
    await f.ready();
    assert.equal(attempts, 2);
    // The original URL and a new URL must agree on who owns the surface.
    const rejected = await page.locator('[data-sivas-popup-guard]').evaluate(async (surface, path) => {
        const second = await import(path + '?second');
        try { second.connect(surface).dispose(); }
        catch (e) { return e.message === 'Popup protection requires a unique, mounted scope.'; }
        return false;
    }, modulePath);
    assert.ok(rejected);
    await usable(f, 'list');
});

run();
