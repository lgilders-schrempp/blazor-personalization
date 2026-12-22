const { assert, local, run } = require('../shared/browser.cjs');

const guardOnly = local(process.env.GUARD_ONLY_URL || 'http://127.0.0.1:5375');
const modulePath = '/_content/Sivas.Personalization.PopupGuard/SivasPopupGuard.razor.js';
const business = '#guard-business';
const dialog = '#guard-panel';

async function nestedListOwnership({ page, field, click }) {
    await page.evaluate(async path => {
        const { connect } = await import(path);
        const makeScope = name => {
            const scope = document.createElement('div');
            scope.dataset.sivasPopupGuard = '';
            const root = document.createElement('fieldset');
            root.id = name;
            root.dataset.sivasBusiness = '';
            scope.append(root);
            document.body.append(scope);
            connect(scope, name);
            return root;
        };
        const first = makeScope('first-list-form');
        const second = makeScope('second-list-form');

        function portal(root, id, type, filters) {
            const trigger = document.createElement('button');
            trigger.setAttribute('aria-haspopup', 'listbox');
            trigger.setAttribute('aria-controls', id + '-list');
            root.append(trigger);

            const panel = document.createElement('div');
            panel.id = id;
            panel.innerHTML = `<div id="${id}-list" role="${type}"><button type="button">Choose</button></div>`;
            for (let i = 0; i < filters; i++) {
                const filter = document.createElement('input');
                filter.setAttribute('role', 'combobox');
                filter.setAttribute('aria-controls', id + '-list');
                panel.prepend(filter);
            }
            panel.dataset.clicks = panel.dataset.keys = panel.dataset.escapes = '0';
            panel.addEventListener('click', () => panel.dataset.clicks++);
            panel.addEventListener('keydown', event => {
                if (event.key === 'Escape') panel.dataset.escapes++;
                else panel.dataset.keys++;
            });
            return panel;
        }

        const moved = portal(first, 'moved-list-panel', 'listbox', 0);
        first.append(moved);
        document.body.append(
            portal(first, 'filtered-list-panel', 'listbox', 1),
            portal(first, 'ambiguous-list-panel', 'listbox', 2),
            portal(first, 'wrong-role-panel', 'group', 1),
            portal(second, 'second-list-panel', 'listbox', 1));
        document.body.append(moved);
    }, modulePath);

    const panels = ['filtered-list-panel', 'moved-list-panel', 'ambiguous-list-panel', 'wrong-role-panel', 'second-list-panel'];
    const activity = await page.evaluate(ids => {
        // Activate synchronously with the lock, before observer delivery.
        document.getElementById('first-list-form').disabled = true;
        return ids.map(id => {
            const panel = document.getElementById(id);
            const choice = panel.querySelector('button');
            const filter = panel.querySelector('input') || choice;
            choice.click();
            filter.dispatchEvent(new KeyboardEvent('keydown', { key: 'a', bubbles: true, cancelable: true }));
            const { clicks, keys, escapes } = panel.dataset;
            return [panel.inert, Number(clicks), Number(keys), Number(escapes)];
        });
    }, panels);
    assert.deepEqual(activity, [
        [true, 0, 0, 1], [true, 0, 0, 1], [false, 1, 1, 0], [false, 1, 1, 0], [false, 1, 1, 0]
    ]);

    // Removing a held portal must clear the guard's claim before it is reused.
    const moved = await field('#moved-list-panel').elementHandle();
    await moved.evaluate(panel => panel.remove());
    await page.waitForFunction(panel => !panel.inert, moved);
    await field('#first-list-form').evaluate(root => { root.disabled = false; });
    await moved.evaluate(panel => document.body.append(panel));
    await click('#moved-list-panel button');
    assert.equal(await moved.getAttribute('data-clicks'), '1');

    const closing = field('#filtered-list-panel');
    assert.equal(await closing.evaluate(panel => panel.inert), true);
    await field('#first-list-form').evaluate(root => root.parentElement.remove());
    await field('#filtered-list-panel:not([inert])').waitFor({ state: 'attached' });
    await click('#filtered-list-panel button');
    assert.equal(await closing.getAttribute('data-clicks'), '1');
}

async function guardAttachmentScope(ctx) {
    const { field } = ctx;
    await ctx.wait('#guard-state', 'Protected');
    const refused = await field('[data-sivas-popup-guard]').evaluate(async (surface, path) => {
        const { connect } = await import(path + '?duplicate');
        const nested = document.createElement('div');
        nested.dataset.sivasPopupGuard = '';
        surface.append(nested);
        try {
            return [surface, nested].map(target => {
                try { connect(target, 'second-attachment').dispose(); }
                catch { return true; }
                return false;
            });
        } finally { nested.remove(); }
    }, modulePath);
    assert.deepEqual(refused, [true, true]);
    await mountDialog(ctx.page);
    await probeProtection(ctx, true);
}

async function mountDialog(page) {
    await page.evaluate(() => {
        const panel = document.createElement('div');
        panel.id = 'guard-panel';
        panel.role = 'dialog';
        panel.hidden = true;
        panel.innerHTML = '<button type="button">Choose</button>';
        document.body.append(panel);
    });
}

async function setLock({ field, click }, locked) {
    await click('#guard-lock');
    await field(business + (locked ? ':disabled' : ':enabled')).waitFor();
}

async function probeProtection(ctx, enabled) {
    const panel = ctx.field(dialog);
    await setLock(ctx, true);
    const delivered = await panel.evaluate(panel => {
        panel.hidden = false;
        const choice = panel.querySelector('button');
        return choice.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
    });
    assert.equal(delivered, !enabled);
    assert.equal(await panel.evaluate(panel => panel.inert), enabled);
    await panel.evaluate(panel => { panel.hidden = true; });
    await setLock(ctx, false);
    await ctx.field(dialog + ':not([inert])').waitFor({ state: 'attached' });
}

async function switchGuard({ field, click, wait }, enabled, result, state) {
    const requests = Number(await field('#guard-result').getAttribute('data-requests')) + 1;
    await click(enabled ? '#guard-enable' : '#guard-disable');
    await wait(`#guard-result[data-requests="${requests}"]`, result);
    await wait('#guard-state', state);
    const status = field('#guard-state');
    assert.equal(await status.getAttribute('data-known'), String(state !== 'Unknown'));
    assert.equal(await status.getAttribute('data-enabled'), String(state === 'Protected'));
}

async function guardRuntimeSwitch(ctx) {
    await ctx.wait('#guard-state', 'Protected');
    await mountDialog(ctx.page);
    const root = await ctx.field(business).elementHandle();
    const panel = ctx.field(dialog);

    await panel.evaluate(panel => { panel.hidden = false; });
    await switchGuard(ctx, false, 'Refused', 'Protected');
    assert.ok(await panel.isVisible());
    assert.equal(await panel.evaluate(panel => panel.inert), false);
    await panel.evaluate(panel => { panel.hidden = true; });

    await setLock(ctx, true);
    await switchGuard(ctx, false, 'Refused', 'Protected');
    await setLock(ctx, false);
    await switchGuard(ctx, false, 'Accepted', 'Unprotected');
    await probeProtection(ctx, false);
    await switchGuard(ctx, true, 'Accepted', 'Protected');
    await probeProtection(ctx, true);
    assert.ok(await root.evaluate(root => root.isConnected));
}

async function guardLostSwitchReply(ctx, enabled) {
    // Drop the reply after the real switch, then reassert the very same state.
    await ctx.page.route(url => url.pathname === modulePath && !url.search,
        route => route.fulfill({ contentType: 'text/javascript', body: `
            import { connect as original } from '${modulePath}?actual';
            let drop = true;
            export function connect(...args) {
                const connection = original(...args);
                return { ...connection, trySetEnabled(next) {
                    const accepted = connection.trySetEnabled(next);
                    if (accepted && next === ${enabled} && drop) {
                        drop = false;
                        throw new Error('Dropped a successful switch reply');
                    }
                    return accepted;
                }};
            }` }));
    await ctx.page.goto(guardOnly);
    await ctx.wait('#guard-state', 'Protected');
    await mountDialog(ctx.page);
    if (enabled) await switchGuard(ctx, false, 'Accepted', 'Unprotected');
    await switchGuard(ctx, enabled, 'Refused', 'Unknown');
    await probeProtection(ctx, enabled);
    await switchGuard(ctx, enabled, 'Accepted', enabled ? 'Protected' : 'Unprotected');
}

run([
    ['nestedListOwnership', guardOnly, nestedListOwnership],
    ['guardAttachmentScope', guardOnly, guardAttachmentScope],
    ['guardRuntimeSwitch', guardOnly, guardRuntimeSwitch],
    ['guardLostDisableReply', null, ctx => guardLostSwitchReply(ctx, false)],
    ['guardLostEnableReply', null, ctx => guardLostSwitchReply(ctx, true)]
]);
