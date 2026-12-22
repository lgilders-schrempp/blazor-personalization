// Direct checks of the shipping form.
const assert = require('node:assert/strict');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const url = new URL('/lifecycle', process.env.CONFIGURATOR_ONLY_URL || 'http://127.0.0.1:5321');
assert.ok(['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname));
const cases = [];
const test = (name, run) => cases.push({ name, run });
const ready = page => page.locator('#field:enabled:not([inert]), #submit:enabled').first().waitFor();
const metrics = page => page.locator('#metrics').evaluate(el => ({ ...el.dataset }));
const expect = (page, attr, value) => page.locator('#metrics[data-' + attr + '="' + value + '"]').waitFor({ state: 'attached' });
const command = (page, id) => page.click('#' + id);
const field = (page, group, width) => page.locator('[data-group="' + group + '"] [data-item=field][data-width="' + width + '"]').waitFor();
async function active(page, value) {
    // Observe the live form property, including the browser round trip.
    const tick = +(await metrics(page)).tick;
    await command(page, 'observe');
    await expect(page, 'tick', tick + 1);
    await expect(page, 'active', value ? 'yes' : 'no');
}
async function allow(page, permitted) {
    await command(page, 'allow');
    await expect(page, 'permitted', permitted ? 'True' : 'False');
}
async function edit(page, value) {
    await page.fill('#field', value);
    await page.keyboard.press('Tab');
    if (value) await expect(page, 'name', value);
}

test('dirtyWithoutPolicy', async page => {
    await command(page, 'policy');
    await expect(page, 'policy', 'False');
    await edit(page, 'Unsaved');
    await command(page, 'preview');
    await field(page, 'first', 50);
    assert.ok(await page.isDisabled('#field'));
    await command(page, 'save-layout');
    await ready(page);
    await command(page, 'last');
    await field(page, 'second', 75);
    await ready(page);
    assert.equal(await page.inputValue('#field'), 'Unsaved');
    const m = await metrics(page);
    assert.deepEqual([m.writes, m.valid, m.attempts, m.saved], ['1', '0', '0', '1']);
});

test('validationIsNotPermission', async page => {
    await edit(page, '');
    await command(page, 'submit');
    await expect(page, 'invalid', 1);
    await command(page, 'personalize');
    await page.locator('#cancel-layout').waitFor();
    await page.locator('#submit').evaluate(el => el.form.requestSubmit());
    await command(page, 'cancel-layout');
    await ready(page);
    await active(page, false);
    assert.equal((await metrics(page)).invalid, '1');
    await edit(page, 'Corrected');
    await command(page, 'submit');
    await expect(page, 'valid', 1);
});

test('refuseEveryPath', async page => {
    await allow(page, false);
    await command(page, 'personalize');
    await expect(page, 'refused', 1);
    await command(page, 'reset');
    await expect(page, 'refused', 2);
    await command(page, 'preview');
    await expect(page, 'refused', 3);
    await allow(page, true);
    await active(page, false);
    assert.equal(await page.locator('#save-layout').count(), 0);
    await field(page, 'first', 100);
    // Explicit structural updates and delivery are outside the preview hook.
    await allow(page, false);
    await command(page, 'structure');
    await expect(page, 'structure', 'True');
    await page.locator('#extra').waitFor();
    assert.equal((await metrics(page)).attempts, '3');
});

test('consumerAppliesExplicitly', async page => {
    await command(page, 'tools');
    await expect(page, 'tools', 'False');
    await allow(page, false);
    await edit(page, '');
    await command(page, 'submit');
    await expect(page, 'invalid', 1);
    await page.evaluate(() => {
        window.entries = 0;
        document.addEventListener('sivas-before-layout', () => window.entries++);
    });
    for (const id of ['first', 'last', 'first']) {
        await command(page, id);
        await field(page, id === 'first' ? 'first' : 'second', id === 'first' ? 50 : 75);
        await ready(page);
        assert.equal(await page.inputValue('#field'), '');
        assert.equal(await page.locator('.validation-message').innerText(), 'The Name field is required.');
    }
    await expect(page, 'delivery', 'True');
    assert.equal(await page.evaluate(() => window.entries), 0);
    const m = await metrics(page);
    assert.deepEqual([m.attempts, m.saved, m.valid, m.invalid], ['0', '0', '0', '1']);
    assert.equal(await page.locator('#personalize, #deferred').count(), 0);
});

for (const exit of ['save-layout', 'cancel-layout']) {
    test('explicitRetry-' + exit, async page => {
        await command(page, 'preview');
        await field(page, 'first', 50);
        await command(page, 'reset');
        await field(page, 'first', 100);
        await command(page, 'structure');
        await expect(page, 'structure', 'False');
        assert.equal(await page.locator('#extra').count(), 0);
        await command(page, 'preview');
        await field(page, 'first', 50);
        await command(page, 'last');
        await expect(page, 'delivery', 'False');
        await active(page, true);
        await command(page, exit);
        await ready(page);
        await active(page, false);
        const saved = exit === 'save-layout';
        await field(page, 'first', saved ? 50 : 100);
        assert.equal((await metrics(page)).saved, String(Number(saved)));
        if (saved) assert.equal(JSON.parse(await page.textContent('#metrics')).components.field.widthPercent, 50);
        await command(page, 'last');
        await expect(page, 'delivery', 'True');
        await field(page, 'second', 75);
        assert.equal((await metrics(page)).attempts, '1');
    });
}

test('harmlessCallbackDoesNotBlock', async page => {
    await command(page, 'busy');
    await expect(page, 'held', 'True');
    await command(page, 'preview');
    await field(page, 'first', 50);
    await command(page, 'cancel-layout');
    await ready(page);
    await command(page, 'last');
    await expect(page, 'delivery', 'True');
    await field(page, 'second', 75);
    await expect(page, 'held', 'True');
    await command(page, 'busy');
    await expect(page, 'held', 'False');
    assert.equal(await page.locator('#save-layout').count(), 0);
});

for (const phase of ['ordinary', 'during', 'after', 'replacement']) {
    test('hostLookup-' + phase, async page => {
        await command(page, 'lookup');
        await expect(page, 'lookup', 'True');
        if (phase === 'after') {
            await command(page, 'personalize');
            await expect(page, 'refused', 1);
        }
        if (phase === 'replacement') await command(page, 'replace');
        if (phase === 'during' || phase === 'after') {
            await command(page, 'preview');
            await field(page, 'first', 50);
            if (phase === 'after') {
                await command(page, 'cancel-layout');
                await ready(page);
            }
        }
        await command(page, 'lookup');
        await expect(page, 'lookup', 'False');
        await expect(page, 'result', phase === 'ordinary' ? 'applied' : 'obsolete');
    });
}

test('editorRemovalAndTeardown', async page => {
    await command(page, 'preview');
    await field(page, 'first', 50);
    await command(page, 'tools');
    await field(page, 'first', 100);
    await ready(page);
    await active(page, false);
    await command(page, 'tools');
    await command(page, 'personalize');
    await page.locator('#cancel-layout').waitFor();
    await command(page, 'mount');
    await page.locator('#field').waitFor({ state: 'detached' });
    await active(page, false);
    await command(page, 'mount');
    await ready(page);
    await field(page, 'first', 100);
    assert.equal((await metrics(page)).saved, '0');
});

test('toolsAtRestPreserveEditor', async page => {
    await command(page, 'tools');
    await page.locator('#personalize').waitFor({ state: 'detached' });
    await page.fill('#field', 'Unblurred draft');
    const original = await page.locator('#field').elementHandle();
    // Keep focus on the input while the application changes which tools it offers.
    await page.locator('#tools').evaluate(button => button.click());
    await page.locator('#personalize:enabled').waitFor();
    assert.ok(await original.evaluate(el => el.isConnected && document.activeElement === el));
    assert.equal(await page.inputValue('#field'), 'Unblurred draft');
    assert.equal((await metrics(page)).name, 'Original');
    await page.press('#field', 'Tab');
    await expect(page, 'name', 'Unblurred draft');
    await command(page, 'personalize');
    await page.locator('#cancel-layout').waitFor();
    await command(page, 'cancel-layout');
    await ready(page);
    assert.equal(await page.inputValue('#field'), 'Unblurred draft');
    await command(page, 'submit');
    await expect(page, 'valid', 1);
    assert.equal((await metrics(page)).saved, '0');
});

for (const action of ['save', 'cancel', 'reset']) {
    test('staleEditorCommands-' + action, async page => {
        await command(page, 'personalize');
        await page.locator('#cancel-layout').waitFor();
        await command(page, 'capture-editor');
        await command(page, 'cancel-layout');
        await ready(page);
        await active(page, false);
        await command(page, 'preview');
        await field(page, 'first', 50);
        await command(page, 'replay-' + action);
        await expect(page, 'replays', 1);
        await active(page, true);
        assert.equal((await metrics(page)).saved, '0');
        assert.ok(await page.isDisabled('#field'));
        await field(page, 'first', 50);
        await command(page, 'save-layout');
        await ready(page);
        await active(page, false);
        await expect(page, 'saved', 1);
        assert.deepEqual(JSON.parse(await page.textContent('#metrics')), {
            version: 1, components: { field: { widthPercent: 50 } }
        });
    });
}

for (const action of ['tools', 'replace', 'mount']) {
    test('retiredEditorSave-' + action, async page => {
        await command(page, 'preview');
        await field(page, 'first', 50);
        await command(page, 'retire-' + action);
        await expect(page, 'withdrawals', 1);
        if (action === 'mount') {
            await page.locator('#field').waitFor({ state: 'detached' });
            await command(page, 'mount');
        }
        await ready(page);
        await active(page, false);
        await field(page, 'first', 100);
        assert.equal((await metrics(page)).saved, '0');
        if (action === 'tools') {
            assert.equal(await page.locator('#personalize').count(), 0);
            await command(page, 'tools');
        }
        if (action === 'replace') {
            assert.equal(await page.locator('#personalize').count(), 0);
            await command(page, 'replacement-enter');
            await page.locator('#replacement-cancel').waitFor();
            await command(page, 'preview');
            await field(page, 'first', 50);
            await command(page, 'replacement-reset');
            await field(page, 'first', 100);
            await command(page, 'replacement-cancel');
            await ready(page);
            await active(page, false);
            assert.equal((await metrics(page)).saved, '0');
            await command(page, 'replacement-enter');
            await page.locator('#replacement-cancel').waitFor();
            await command(page, 'preview');
            await field(page, 'first', 50);
            await command(page, 'replacement-save');
            await expect(page, 'saved', 1);
            await ready(page);
            await field(page, 'first', 50);
            assert.deepEqual(JSON.parse(await page.textContent('#metrics')), {
                version: 1, components: { field: { widthPercent: 50 } }
            });
        } else {
            await command(page, 'personalize');
            await page.locator('#cancel-layout').waitFor();
            await command(page, 'cancel-layout');
            await ready(page);
            assert.equal((await metrics(page)).saved, '0');
        }
        assert.equal((await metrics(page)).valid, '0');
    });
}

test('lastMomentRefusal', async page => {
    await page.evaluate(() => document.addEventListener('sivas-before-layout', e => e.preventDefault(), { once: true }));
    await command(page, 'preview');
    await expect(page, 'refused', 1);
    await ready(page);
    await active(page, false);
    await field(page, 'first', 100);
    await command(page, 'preview');
    await field(page, 'first', 50);
    await command(page, 'cancel-layout');
    await ready(page);
    await active(page, false);
});

// Verify isolation during a delayed reply and invalidate requests for retired owners.
for (const action of ['last', 'mount', 'tools']) {
    test('acquireRace-' + action, async page => {
        await page.route(url => url.pathname.endsWith('/SivasPersonalization.razor.js') && !url.search,
            route => route.fulfill({ contentType: 'text/javascript', body: `
                export * from './SivasPersonalization.razor.js?real';
                import { tryLock as original } from './SivasPersonalization.razor.js?real';
                export async function tryLock(...args) {
                    const result = original(...args);
                    await new Promise(resolve => window.resumeLock = resolve);
                    return result;
                }` }));
        await page.reload();
        await ready(page);
        await command(page, 'preview');
        await page.waitForFunction(() => !!window.resumeLock);
        await active(page, true);
        await command(page, action);
        if (action === 'mount') await page.locator('#field').waitFor({ state: 'detached' });
        else await expect(page, action === 'last' ? 'delivery' : 'tools', 'False');
        await page.evaluate(() => window.resumeLock());
        if (action === 'mount') await command(page, 'mount');
        if (action === 'last') {
            await field(page, 'first', 50);
            await command(page, 'cancel-layout');
        }
        await ready(page);
        await field(page, 'first', 100);
        assert.equal(await page.locator('#save-layout').count(), 0);
        assert.equal((await metrics(page)).refused, '0');
    });
}

// Delay before browser acquisition so an obsolete request cannot affect a new record.
for (const action of ['replace', 'tools']) {
    test('obsoleteEntry-' + action, async page => {
        await page.route(url => url.pathname.endsWith('/SivasPersonalization.razor.js') && !url.search,
            route => route.fulfill({ contentType: 'text/javascript', body: `
                import { tryLock as original } from './SivasPersonalization.razor.js?real';
                export * from './SivasPersonalization.razor.js?real';
                export async function tryLock(...args) {
                    await new Promise(resolve => window.resumeEntry = resolve);
                    const result = original(...args);
                    window.acquired = args[0].inert;
                    return result;
                }` }));
        await page.reload();
        await ready(page);
        const generation = await page.evaluate(() => {
            window.entries = 0;
            document.addEventListener('sivas-before-layout', () => window.entries++);
            return document.querySelector('[data-sivas-business]').dataset.sivasRecord;
        });
        await command(page, 'preview');
        await page.waitForFunction(() => !!window.resumeEntry);
        await command(page, action);
        await page.waitForFunction(old => document.querySelector('[data-sivas-business]').dataset.sivasRecord !== old, generation);
        await page.focus('#field');
        await page.evaluate(() => window.resumeEntry());
        await page.waitForFunction(() => typeof window.acquired === 'boolean');
        assert.deepEqual(await page.evaluate(() => [window.entries, window.acquired, document.activeElement?.id]),
            [0, false, 'field']);
        await active(page, false);
        await field(page, 'first', 100);
        assert.equal(await page.locator('#save-layout').count(), 0);
        await edit(page, 'Replacement');
    });
}

test('isolationOnDemand', async page => {
    let calls = 0;
    await page.route(url => url.pathname.endsWith('/SivasPersonalization.razor.js'), route => {
        calls++;
        return route.continue();
    });
    await page.reload();
    await ready(page);
    await allow(page, false);
    await command(page, 'personalize');
    await expect(page, 'refused', 1);
    await command(page, 'last');
    await expect(page, 'delivery', 'True');
    assert.equal(calls, 0);
    await allow(page, true);
    for (const id of ['preview', 'personalize']) {
        await command(page, id);
        await page.locator('#cancel-layout').waitFor();
        await command(page, 'cancel-layout');
        await ready(page);
        await active(page, false);
    }
    assert.equal(calls, 1);
});

// Keeping a draft is a host decision. The guard must never force a write.
for (const policy of ['none', 'grant', 'refuse']) {
    test('browserDraft-' + policy, async page => {
        if (policy === 'none') {
            await command(page, 'policy');
            await expect(page, 'policy', 'False');
        }
        if (policy === 'refuse') await allow(page, false);
        await page.fill('#field', 'Unbound');
        await page.locator('#preview').evaluate(button => button.click());
        if (policy === 'refuse') {
            await expect(page, 'refused', 1);
            await field(page, 'first', 100);
            assert.equal(await page.inputValue('#field'), 'Unbound');
            assert.equal(await page.evaluate(() => document.activeElement?.id), 'field');
        } else {
            await field(page, 'first', 50);
            await command(page, 'cancel-layout');
            await ready(page);
            await field(page, 'first', 100);
        }
        const m = await metrics(page);
        assert.deepEqual([m.name, m.writes, m.valid, m.invalid], ['Original', '0', '0', '0']);
    });
}

async function interceptOrder(page) {
    await page.route(url => url.pathname.endsWith('/SivasScreen.razor.js') && !url.search,
        route => route.fulfill({ contentType: 'text/javascript', body: `
            import { createReader as original } from './SivasScreen.razor.js?real';
            export function createReader(registry) {
                const reader = original(registry);
                return { ...reader, async read(...args) {
                    if (window.failOrder) {
                        window.failOrder = false;
                        throw Error('Declaration read interrupted');
                    }
                    if (window.delayOrder) {
                        window.delayOrder = false;
                        await new Promise(resolve => window.resumeOrder = resolve);
                    }
                    return reader.read(...args);
                }};
            }` }));
}

for (const outcome of ['present', 'replace', 'replaceDelivery', 'save', 'cancelSave', 'revoke']) {
    test('structurePresentation-' + outcome, async page => {
        await interceptOrder(page);
        await page.reload();
        await ready(page);
        const saving = ['save', 'cancelSave', 'revoke'].includes(outcome);
        if (saving) {
            await command(page, 'preview');
            await field(page, 'first', 50);
        }
        await page.evaluate(() => window.delayOrder = true);
        await command(page, saving || outcome === 'replaceDelivery' ? 'refresh' : 'structure');
        await page.waitForFunction(() => !!window.resumeOrder);
        if (saving) {
            if (outcome !== 'revoke') {
                await command(page, 'race');
                await expect(page, 'edit', 'armed');
            }
            await command(page, 'save-layout');
            await page.locator('#save-layout:disabled').waitFor();
            if (outcome === 'save') {
                assert.ok(await page.isDisabled('#reset'));
                // Force delivery of an already-dispatched Reset while Save is waiting.
                await page.locator('#reset').evaluate(button => { button.disabled = false; button.click(); });
                await active(page, true);
            }
            if (outcome === 'cancelSave') await command(page, 'cancel-layout');
            if (outcome === 'revoke') {
                await command(page, 'revoke');
                await expect(page, 'authorized', 'False');
            }
            await page.evaluate(() => window.resumeOrder());
            if (outcome === 'save') await expect(page, 'edit', 'rejected');
            await ready(page);
            await active(page, false);
            if (outcome === 'revoke') {
                await page.locator('[data-item=field], #field, [data-select-item=field]').waitFor({ state: 'detached' });
                await expect(page, 'saved', 1);
                assert.deepEqual(JSON.parse(await page.textContent('#metrics')), { version: 1, components: {} });
                assert.equal((await metrics(page)).valid, '0');
                return;
            }
            await field(page, 'first', outcome === 'save' ? 50 : 100);
            assert.equal((await metrics(page)).saved, outcome === 'save' ? '1' : '0');
            if (outcome === 'save')
                assert.deepEqual(JSON.parse(await page.textContent('#metrics')).components, { field: { widthPercent: 50 } });
            return;
        }
        if (outcome === 'replaceDelivery') {
            await command(page, 'last');
            await active(page, false);
            assert.equal((await metrics(page)).delivery, undefined);
            await command(page, 'replace');
            await page.evaluate(() => window.resumeOrder());
            await expect(page, 'delivery', 'False');
            await field(page, 'first', 100);
            await command(page, 'last');
            await expect(page, 'delivery', 'True');
            await field(page, 'second', 75);
            return;
        }
        assert.equal((await metrics(page)).structure, undefined);
        await command(page, 'last');
        await expect(page, 'delivery', 'False');
        await command(page, 'preview');
        assert.equal((await metrics(page)).attempts, '0');
        if (outcome === 'replace') await command(page, 'replace');
        await page.evaluate(() => window.resumeOrder());
        await expect(page, 'structure', outcome === 'present' ? 'True' : 'False');
        await page.locator('#extra').waitFor();
        await field(page, 'first', 100);
        assert.equal(await page.locator('#save-layout').count(), 0);
        await command(page, 'last');
        await expect(page, 'delivery', 'True');
        await field(page, 'second', 75);
    });
}

test('screenImportRecovery', async page => {
    await page.route(url => url.pathname.endsWith('/SivasScreen.razor.js') && !url.search,
        route => route.fulfill({ contentType: 'text/javascript', body: 'throw Error("Screen unavailable");' }));
    await page.reload();
    const retry = page.locator('[data-sivas-retry]');
    await retry.waitFor();
    await page.locator('[data-sivas-business]:disabled').waitFor({ state: 'attached' });
    await retry.click();
    await ready(page);
    await retry.waitFor({ state: 'detached' });
    await field(page, 'first', 100);
    await edit(page, 'Recovered');
    await command(page, 'preview');
    await field(page, 'first', 50);
    await command(page, 'cancel-layout');
    await ready(page);
    assert.equal(await page.inputValue('#field'), 'Recovered');
    assert.equal((await metrics(page)).saved, '0');
});

test('previewImportRecovery', async page => {
    await page.route(url => url.pathname.endsWith('/SivasPersonalization.razor.js') && !url.search,
        route => route.fulfill({ contentType: 'text/javascript', body: 'throw Error("Preview unavailable");' }));
    await command(page, 'preview');
    await page.locator('[data-editor-unavailable]').waitFor();
    await active(page, false);
    await ready(page);
    await edit(page, 'Usable');
    await command(page, 'last');
    await expect(page, 'delivery', 'True');
    await field(page, 'second', 75);
    await command(page, 'preview');
    await field(page, 'first', 50);
    await command(page, 'cancel-layout');
    await ready(page);
    await field(page, 'second', 75);
    assert.equal(await page.inputValue('#field'), 'Usable');
    assert.equal((await metrics(page)).attempts, '2');
});

test('failedIsolation', async page => {
    await page.route(url => url.pathname.endsWith('/SivasPersonalization.razor.js') && !url.search,
        route => route.fulfill({ contentType: 'text/javascript', body: `
            export * from './SivasPersonalization.razor.js?real';
            import { tryLock as original } from './SivasPersonalization.razor.js?real';
            let first = true;
            export function tryLock(...args) {
                if (first) { first = false; return 0; }
                return original(...args);
            }` }));
    await page.reload();
    await ready(page);
    await command(page, 'preview');
    await page.locator('[data-editor-unavailable]').waitFor();
    await active(page, false);
    await field(page, 'first', 100);
    assert.equal((await metrics(page)).saved, '0');
    await command(page, 'preview');
    await field(page, 'first', 50);
});

test('lostEntryReply', async page => {
    await page.route(url => url.pathname.endsWith('/SivasPersonalization.razor.js') && !url.search,
        route => route.fulfill({ contentType: 'text/javascript', body: `
            export * from './SivasPersonalization.razor.js?real';
            import { tryLock as original } from './SivasPersonalization.razor.js?real';
            let first = true;
            export function tryLock(...args) {
                const result = original(...args);
                if (first) { first = false; throw Error('Lost entry reply'); }
                return result;
            }` }));
    await page.reload();
    await ready(page);
    await command(page, 'preview');
    await page.locator('[data-editor-unavailable]').waitFor();
    await active(page, false);
    assert.equal(await page.locator('[data-sivas-business][inert], #save-layout').count(), 0);
    await field(page, 'first', 100);
    await edit(page, 'Still usable');
    await command(page, 'preview');
    await field(page, 'first', 50);
    assert.equal((await metrics(page)).attempts, '2');
});

async function replaceAfterFailedRead(page) {
    await page.evaluate(() => window.failOrder = true);
    await command(page, 'refresh');
    await page.waitForFunction(() => window.failOrder === false);
    await page.locator('[data-sivas-retry]').waitFor();
    assert.ok(await page.isDisabled('#field'));
    await command(page, 'replace');
    await page.locator('#extra').waitFor();
}

test('obsoleteReadRecovery', async page => {
    await interceptOrder(page);
    await page.reload();
    await ready(page);
    await replaceAfterFailedRead(page);
    await ready(page);
    assert.equal(await page.locator('[data-sivas-retry]').count(), 0);
    await edit(page, 'Replacement');
    assert.equal((await metrics(page)).writes, '1');
});

async function interruptRelease(page) {
    await page.route(url => url.pathname.endsWith('/SivasPersonalization.razor.js') && !url.search,
        route => route.fulfill({ contentType: 'text/javascript', body: `
            export * from './SivasPersonalization.razor.js?real';
            import { release as original } from './SivasPersonalization.razor.js?real';
            let dropped = false;
            export function release(...args) {
                original(...args);
                if (!dropped) { dropped = true; throw Error('Lost release reply'); }
            }` }));
    await page.reload();
    await ready(page);
    await command(page, 'preview');
    await field(page, 'first', 50);
    await command(page, 'save-layout');
    await page.locator('[data-sivas-retry]').waitFor();
    await active(page, true);
}

test('sharedRetryRecovery', async page => {
    await interceptOrder(page);
    await interruptRelease(page);
    // Replacing the screen retires the failed read but the form still owns the release.
    await replaceAfterFailedRead(page);
    await active(page, true);
    assert.ok(await page.isDisabled('#field'));
    await page.click('[data-sivas-retry]');
    await ready(page);
    await active(page, false);
    assert.equal((await metrics(page)).saved, '1');
});

test('releaseRecovery', async page => {
    await interruptRelease(page);
    await page.click('[data-sivas-retry]');
    await ready(page);
    await active(page, false);
    assert.equal((await metrics(page)).saved, '1');
    await command(page, 'last');
    await field(page, 'second', 75);
    await ready(page);
    await active(page, false);
});

async function run() {
    const names = process.argv.slice(2);
    const selected = cases.filter(test => !names.length || names.includes(test.name));
    assert.ok(selected.length && (!names.length || selected.length === names.length));
    const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH, headless: true });
    let passed = 0;
    try {
        for (const test of selected) {
            const page = await browser.newPage();
            page.setDefaultTimeout(6000);
            const errors = [];
            page.on('pageerror', e => errors.push(e.name));
            page.on('console', m => { if (m.type() === 'error') errors.push('Browser console error'); });
            try {
                await page.goto(url.href);
                await ready(page);
                await test.run(page);
                assert.deepEqual(errors, []);
                console.log('Passed', test.name);
                passed++;
            } catch (error) {
                console.error('FAIL', test.name, error.stack.split('\n').slice(0, 7).join(' '), errors);
                process.exitCode = 1;
            } finally { await page.close(); }
        }
        console.log('Passed:', passed, 'Failed:', selected.length - passed);
    } finally { await browser.close(); }
}

run();
