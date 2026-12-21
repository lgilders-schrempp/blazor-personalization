// EXP-009 real popup checks. The unprotected paths are diagnostics only.
const assert = require('node:assert/strict');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const host = new URL(process.env.EXP_URL || 'http://127.0.0.1:5311');
assert.ok(['localhost', '127.0.0.1', '[::1]'].includes(host.hostname));

const initial = '2026-12-21 · North';
const scenarios = [];
function scenario(name, mode, action, diagnostic = false) {
    scenarios.push({ name, mode, action, diagnostic });
}

function form(page, kind, prefix = 'first') {
    const order = page.locator('#' + prefix + '-order');
    const field = selector => order.locator(selector);
    const call = selector => field(selector).evaluate(el => el.click());
    const date = kind === 'date';
    const item = date ? 'deliveryDate' : 'carrier';
    const role = date ? 'dialog' : 'listbox';
    const trigger = field('[data-item=' + item + '] [aria-controls][aria-haspopup=' + role + ']').first();
    const root = field('[data-sivas-content]');
    const button = id => '#' + prefix + '-' + id;
    const wait = (selector, value) => page.waitForFunction(([selector, value]) =>
        document.querySelector(selector)?.textContent.trim() === value,
        ['#' + prefix + '-order ' + selector, String(value)]);
    const ready = () => field('[data-sivas-content]:not([disabled]):not([inert]) #' + prefix + '-deliveryDate:enabled').waitFor();
    const preview = () => field('[data-select-item=' + item + ']').waitFor();

    async function open(keyboard = false) {
        if (keyboard && date) await field('#' + prefix + '-deliveryDate').press('Alt+ArrowDown');
        else if (keyboard) await trigger.press('Alt+ArrowDown');
        else await trigger.click();
        await page.waitForFunction(el => el.getAttribute('aria-expanded') === 'true',
            await trigger.elementHandle());
        const id = await trigger.getAttribute('aria-controls');
        const target = page.locator('[id="' + id + '"]');
        await target.waitFor();
        const panel = await target.evaluateHandle(el => el.closest('body > *'));
        assert.equal(await panel.evaluate(el => el?.parentElement === document.body && !el.contains(document.querySelector('#first-order'))), true);
        const choice = date ? target.locator('[id$="-day-2026-12-23"]') : target.getByRole('option', { name: 'South', exact: true });
        await choice.waitFor();
        const cell = await choice.elementHandle();
        if (!date) assert.equal(await panel.evaluate(el => !!el.querySelector('input')), true);
        return { panel, target, choice, cell };
    }

    async function protectedPopup(popup) {
        await page.waitForFunction(el => !el.isConnected || !el.getClientRects().length, popup.panel);
        assert.equal(await popup.panel.evaluate(el => !el.isConnected || el.inert), true);
        assert.equal(await popup.panel.evaluate(el => el.contains(document.activeElement)), false);
    }

    async function unchanged(submits = 0) {
        await wait('[data-draft]', initial);
        await wait('[data-saved]', initial);
        await wait('[data-changes]', 0);
        await wait('[data-submits]', submits);
        assert.equal(await field('#' + prefix + '-deliveryDate').inputValue(), '2026-12-21');
        assert.match(await field('[data-item=carrier]').innerText(), /North/);
    }

    async function usable() {
        await ready();
        const popup = await open();
        assert.equal(await popup.panel.evaluate(el => el.inert), false);
        await popup.choice.click();
        await popup.target.waitFor({ state: 'hidden' });
        await wait('[data-changes]', 1);
        await wait('[data-draft]', date ? '2026-12-23 · North' : '2026-12-21 · South');
    }
    return { order, field, call, item, trigger, root, button, wait, ready, preview, open, protectedPopup, unchanged, usable };
}

function scripts(page) {
    return page.evaluate(() => performance.getEntriesByType('resource')
        .map(r => new URL(r.name).pathname).filter(p => p.endsWith('.js')));
}

// Record delivery to the real popup, even when managed code rejects the value.
async function attempt(cell) {
    return cell.evaluate(el => {
        let delivered = 0;
        const count = () => delivered++;
        el.addEventListener('click', count);
        el.addEventListener('keydown', count);
        el.click();
        el.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, key: 'Enter' }));
        el.removeEventListener('click', count);
        el.removeEventListener('keydown', count);
        return delivered;
    });
}

async function entry(page, kind, via) {
    const f = form(page, kind);
    const popup = await f.open(via === 'keyboard');
    if (via === 'keyboard') await f.field(f.button('personalize')).press('Enter');
    else if (via === 'pointer') await f.field(f.button('personalize')).click();
    else await f.call(via === 'api' ? '[data-program]' : f.button('personalize'));
    await f.preview();
    await f.protectedPopup(popup);
    if (await popup.cell.evaluate(el => el.isConnected)) assert.equal(await attempt(popup.cell), 0);
    await f.field(f.button('cancel-layout')).click();
    await f.ready();
    await page.waitForFunction(() => document.activeElement?.id === 'first-personalize');
    await f.unchanged();
    await f.usable();
}

// Dispatch in the same JavaScript turn as lease acquisition, before observers.
async function race(page, kind, action, expectProtection) {
    await page.route(url => url.pathname.endsWith('/SivasPersonalization.razor.js') && !url.search, route => route.fulfill({
        contentType: 'text/javascript',
        body: `
            export * from './SivasPersonalization.razor.js?original';
            import { tryLock as acquire } from './SivasPersonalization.razor.js?original';
            export function tryLock(...args) {
                const result = acquire(...args);
                if (result && window.probe) {
                    const cell = window.probe;
                    window.probe = null;
                    window.delivered = false;
                    cell.addEventListener('click', () => window.delivered = true, { once: true });
                    cell.click();
                }
                return result;
            }`
    }));
    await page.reload();
    const f = form(page, kind);
    await f.ready();
    if (expectProtection) await f.field('#first-personalize:enabled').waitFor();
    const { cell } = await f.open();
    await cell.evaluate(el => window.probe = el);
    await f.call(action);
    await page.waitForFunction(() => typeof window.delivered === 'boolean');
    assert.equal(await page.evaluate(() => window.delivered), !expectProtection);
    if (!expectProtection) {
        // A selection at the lock boundary can change the draft before
        // the framework sees the render. Layout delivery can then defer.
        await f.wait('[data-changes]', 1);
        await f.wait('[data-draft]', kind === 'date' ? '2026-12-23 · North' : '2026-12-21 · South');
        await f.wait('[data-saved]', initial);
        assert.ok(!(await scripts(page)).some(p => /Configurator|DateInput/.test(p)));
        return;
    }
    if (action === '[data-receive]') {
        await f.field('[data-group=dispatch] [data-item=deliveryDate][data-width="40"]').waitFor();
        await f.ready();
    } else {
        await f.preview();
        await f.field('#first-cancel-layout').click();
        await f.ready();
    }
    await f.unchanged();
}

async function save(page, kind, guarded) {
    const f = form(page, kind);
    await f.field('[data-hold]').click();
    const popup = await f.open();
    await f.call('[data-submit]');
    await f.wait('[data-saving]', 'Saving');
    assert.equal(await f.root.evaluate(el => el.inert), true);
    if (guarded) await f.protectedPopup(popup);
    else {
        assert.equal(await popup.panel.evaluate(el => el.inert), false);
        await popup.choice.click();
        await popup.target.waitFor({ state: 'hidden' });
    }
    await f.call('[data-hold]');
    await f.wait('[data-saving]', 'Idle');
    await f.ready();
    if (guarded) {
        await f.unchanged(1);
        await f.usable();
    } else {
        await f.wait('[data-saved]', initial);
        await f.wait('[data-draft]', initial);
        await f.wait('[data-changes]', 0);
        if (kind === 'list') assert.match(await f.field('[data-item=carrier]').innerText(), /South/);
        assert.ok(!(await scripts(page)).some(p => /Configurator|DateInput/.test(p)));
    }
}

for (const kind of ['date', 'list']) {
    for (const via of ['pointer', 'keyboard', 'api', 'synthetic'])
        scenario(kind + '-' + via, '/', page => entry(page, kind, via));
    scenario(kind + '-acquisition', '/', page => race(page, kind, '[data-program]', true));
    scenario(kind + '-incoming', '/', page => race(page, kind, '[data-receive]', true));
    scenario(kind + '-save', '/', page => save(page, kind, true));

    scenario(kind + '-layout', '/', async page => {
        const f = form(page, kind);
        const popup = await f.open();
        await f.call('#first-reset');
        await f.preview();
        await f.protectedPopup(popup);
        const select = f.field('[data-select-item=' + f.item + ']');
        await select.click();
        await f.field('[data-edit=width]').fill('40');
        await f.field('[data-edit=width]').press('Enter');
        await f.field('[data-item=' + f.item + '][data-width="40"]').waitFor();
        await f.field('[data-edit=group]').selectOption('dispatch');
        const moved = '[data-group=dispatch] [data-item=' + f.item + '][data-width="40"]';
        await f.field(moved).waitFor();
        await f.field('#first-save-layout').click();
        await f.ready();
        await f.field(moved).waitFor();
        await f.field('[data-json]:not(:empty)').waitFor();
        const json = JSON.parse(await f.field('[data-json]').textContent());
        assert.deepEqual(json.components[f.item], { container: 'dispatch', widthPercent: 40 });
        await f.unchanged();
        await f.usable();
    });

    scenario(kind + '-isolation', '/pair', async page => {
        const first = form(page, kind), second = form(page, kind, 'second');
        await second.field('#second-personalize:enabled').waitFor();
        const popup = await second.open();
        await first.call('[data-program]');
        await first.preview();
        assert.equal(await popup.panel.evaluate(el => el.inert), false);
        await popup.choice.click();
        await second.wait('[data-changes]', 1);
        await first.field('#first-cancel-layout').click();
        await first.unchanged();
    });

    scenario(kind + '-withdraw', '/', async page => {
        const f = form(page, kind);
        const popup = await f.open();
        await f.call('[data-program]');
        await f.preview();
        await f.protectedPopup(popup);
        await f.call('[data-toggle]');
        await f.ready();
        await f.field('#first-personalize').waitFor({ state: 'detached' });
        await page.waitForFunction(el => !el.isConnected || !el.inert, popup.panel);
        await f.unchanged();
        await f.call('[data-toggle]');
        await f.field('#first-personalize:enabled').waitFor();
        await f.usable();
    });

    for (const op of ['replace', 'remove']) {
        scenario(kind + '-' + op, '/', async page => {
            const f = form(page, kind);
            const popup = await f.open();
            if (op === 'replace') {
                await f.call('[data-replace]');
                await f.field('h1:text("Shipment 2")').waitFor();
            } else {
                await page.locator('[data-mount]').evaluate(el => el.click());
                await f.order.waitFor({ state: 'detached' });
                await page.locator('[data-mount]').click();
            }
            await page.waitForFunction(el => !el.isConnected, popup.panel);
            await f.field('#first-personalize:enabled').waitFor();
            await f.unchanged();
            await f.usable();
        });
    }

    scenario(kind + '-attachOpen', '/plain', async page => {
        const f = form(page, kind);
        const popup = await f.open();
        await f.call('[data-toggle]');
        await f.field('#first-personalize:enabled').waitFor();
        await f.call('[data-program]');
        await f.preview();
        await f.protectedPopup(popup);
        await f.field('#first-cancel-layout').click();
        await f.unchanged();
        await f.usable();
    });

    scenario(kind + '-plainEdit', '/plain', async page => {
        const f = form(page, kind);
        await f.usable();
        await f.field('[data-submit]').click();
        await f.wait('[data-saved]', kind === 'date' ? '2026-12-23 · North' : '2026-12-21 · South');
        assert.ok(!(await scripts(page)).some(p => /Configurator|DateInput/.test(p)));
    });

    // Reproductions must stay distinct from successful acceptance cases.
    scenario(kind + '-plainSaveGap', '/plain', page => save(page, kind, false), true);
    scenario(kind + '-plainIncomingGap', '/plain', page => race(page, kind, '[data-receive]', false), true);
    scenario(kind + '-stockGap', '/control', async page => {
        const f = form(page, kind);
        const popup = await f.open();
        await f.call('#first-personalize');
        await f.preview();
        assert.equal(await popup.panel.evaluate(el => !el.inert && !!el.getClientRects().length), true);
        assert.equal(await attempt(popup.cell), 2);
    }, true);
}

scenario('date-onDemand', '/lazy', page => entry(page, 'date', 'api'));
scenario('baseline-calendar', '/baseline', async page => {
    await entry(page, 'date', 'api');
    const assets = await scripts(page);
    assert.ok(assets.some(p => p.endsWith('/DateInput.razor.js')));
    assert.ok(!assets.some(p => p.endsWith('/PopupActions.razor.js')));
});
scenario('list-filter', '/', async page => {
    const f = form(page, 'list');
    const popup = await f.open();
    const search = page.locator('body > div input[aria-controls][role=combobox]:visible');
    await search.fill('Sou');
    await page.waitForFunction(el => el.querySelectorAll('[role=option]').length === 1, popup.panel);
    await f.call('[data-program]');
    await f.preview();
    await f.protectedPopup(popup);
    await f.field('#first-cancel-layout').click();
    await f.unchanged();
    await f.usable();
});

scenario('prior-inert', '/', async page => {
    const f = form(page, 'date');
    const popup = await f.open();
    await popup.panel.evaluate(el => el.inert = true);
    await f.call('#first-personalize');
    await f.preview();
    await f.call('#first-cancel-layout');
    await f.ready();
    assert.equal(await popup.panel.evaluate(el => el.inert), true);
    await f.unchanged();
});

scenario('attachment-veto', '/', async page => {
    await page.route('**/PopupActions.razor.js', route => route.fulfill({
        contentType: 'text/javascript',
        body: "export function connect() { throw new Error('Unsupported content'); }"
    }));
    await page.reload();
    const f = form(page, 'date');
    await f.field('[role=alert]:text("Popup protection unavailable")').waitFor();
    await f.call('[data-program]');
    await f.field('[data-editor-unavailable]').waitFor();
    assert.equal(await f.field('#first-entry-prompt, [data-entry-blocked]').count(), 0);
    assert.equal(await f.field('[data-select-item]').count(), 0);
    await f.unchanged();
    await f.call('[data-toggle]');
    await f.field('[role=alert]:text("Popup protection unavailable")').waitFor({ state: 'detached' });
    await f.field('[data-submit]').click();
    await f.wait('[data-submits]', 1);
});

scenario('plain-delivery', '/plain', async page => {
    const f = form(page, 'date');
    await f.call('[data-receive]');
    await f.field('[data-group=dispatch] [data-item=deliveryDate][data-width="40"]').waitFor();
    await f.ready();
    await f.unchanged();
    await f.usable();
    assert.ok(!(await scripts(page)).some(p => /Configurator|DateInput/.test(p)));
});

scenario('optional-assets', '/', async page => {
    await form(page, 'list').open();
    const assets = await scripts(page);
    assert.ok(assets.some(p => p.endsWith('/PopupActions.razor.js')));
    assert.ok(!assets.some(p => p.endsWith('/DateInput.razor.js')));
});

async function run() {
    const names = process.argv.slice(2);
    const cases = scenarios.filter(test => !names.length || names.includes(test.name));
    assert.ok(cases.length && (!names.length || cases.length === names.length));
    const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH, headless: true });
    let passed = 0, failed = 0, reproduced = 0;
    try {
        for (const { name, mode, action, diagnostic } of cases) {
            const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
            page.setDefaultTimeout(6200);
            const errors = [];
            page.on('pageerror', e => errors.push(e.name));
            page.on('console', m => { if (m.type() === 'error') errors.push('Browser console error'); });
            try {
                await page.goto(new URL(mode, host).href);
                await form(page, 'date').ready();
                if (mode !== '/plain') await page.locator('#first-personalize:enabled').waitFor();
                await action(page);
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
