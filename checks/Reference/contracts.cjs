// Run against EXP-016.Combined with --CheckInterruptedInterop true. Only this
// fixture uses a short timeout to exercise dropped interop replies deterministically.
const assert = require('node:assert/strict');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const host = new URL('/contract-checks', process.env.COMBINED_URL || 'http://127.0.0.1:5328');
assert.ok(['localhost', '127.0.0.1', '[::1]'].includes(host.hostname));

const cases = [];
const test = (name, action) => cases.push({ name, action });
const ready = p => p.locator('[data-sivas-business]:enabled:not([inert]) #date:enabled').waitFor();
const wait = (p, selector, expected) => p.waitForFunction(([selector, expected]) =>
    document.querySelector(selector)?.textContent === expected, [selector, expected]);

async function open(page) {
    await page.goto(host.href);
    await ready(page);
}

async function barrier(page) {
    const next = Number(await page.textContent('#roundtrip')) + 1;
    await page.click('#sync');
    await wait(page, '#roundtrip', String(next));
}

test('standaloneRestrictions', async page => {
    await open(page);
    for (const section of ['flat', 'preset']) {
        const first = page.locator('[data-section=' + section + '] [data-group=outer] [data-item=field]');
        await first.waitFor();
        assert.equal(await first.getAttribute('data-width'), '50');
        assert.equal(await first.getAttribute('data-order'), '1');
    }
    assert.equal(await page.locator('[data-item=second]').getAttribute('data-order'), '2');
});

test('hiddenTargets', async page => {
    await open(page);
    const hidden = '[data-group=hiddenGroup], [data-item=vendorHidden], [data-item=dateHidden]';
    assert.equal(await page.locator(hidden).count(), 0);
    await page.click('#toggle');
    await page.locator('#dateHidden:enabled').waitFor();
    assert.equal(await page.locator(hidden).count(), 3);
    await page.click('#personalize');
    await page.click('[data-select-item=vendorHidden]');
    await page.locator('[data-edit=width]').waitFor();
    await page.click('#toggle');
    await page.locator('[data-select-item=text]').waitFor();
    await page.locator('[data-select-item=vendorHidden]').waitFor({ state: 'detached' });
    assert.equal(await page.locator(hidden).count(), 0);
    assert.equal(await page.locator('[data-select-item=dateHidden], [data-select-item=hiddenField], [data-edit=width]').count(), 0);
    await page.click('#toggle');
    await page.locator('[data-select-item=dateHidden]').waitFor();
    assert.equal(await page.locator('[data-item=vendorHidden]').getAttribute('data-order'), '3');
});

for (const [name, field, event] of [
    ['typedKey', '#text', 'key'], ['contextMenu', '#text', 'menu'],
    ['datePointer', '#date', 'pointer'], ['binding', '#text', 'bind']
]) {
    test(name, async page => {
        await open(page);
        if (event === 'menu') await page.locator(field).click({ button: 'right' });
        else if (event === 'pointer') await page.dispatchEvent(field, 'pointerdown');
        else if (event === 'key') await page.press(field, 'ArrowDown');
        else {
            await page.fill(field, 'New text');
            await page.press(field, 'Tab');
        }
        await wait(page, '#callback', event);
        await page.click('#submit');
        await page.locator('[data-input-blocked]').waitFor();
        assert.equal(await page.textContent('#saves'), '0');
        if (event !== 'bind') {
            // A pending key, pointer or menu callback alone needs no decision.
            await page.click('#personalize');
            await page.locator('[data-editor-unavailable]').waitFor();
            assert.equal(await page.locator('#entry-prompt').count(), 0);
            // An independent browser-only draft still requires resolution.
            await page.locator('#text').evaluate(el => el.setAttribute('data-sivas-unsettled', ''));
        }
        await page.click('#personalize');
        await page.locator('#entry-prompt').waitFor();
        if (event !== 'bind')
            await page.locator('#text').evaluate(el => el.removeAttribute('data-sivas-unsettled'));
        await page.click('#save-record');
        await page.locator('[data-input-blocked]').waitFor();
        await barrier(page);
        assert.equal(await page.textContent('#saves'), '0');
        assert.equal(await page.locator('#save-layout').count(), 0);
        await page.click('#resume');
        await wait(page, '#callback', 'complete');
        assert.equal(await page.textContent('#saves'), '0');
        await barrier(page);
        await page.click('#save-record');
        if (event === 'bind') {
            // Radzen notifies EditContext after ValueChanged completes. That edit
            // retires the earlier prompt, so only a new decision may commit it.
            await page.locator('#save-record').waitFor({ state: 'detached' });
            assert.equal(await page.textContent('#saves'), '0');
            await page.click('#personalize');
            await page.click('#save-record');
        }
        await page.locator('#save-layout').waitFor();
        assert.equal(await page.textContent('#saves'), '1');
    });
}

function replaceModule(page, file, body) {
    return page.route(url => url.pathname.endsWith('/' + file) && !url.search, route => route.fulfill({
        contentType: 'text/javascript',
        body: "import * as actual from './" + file + "?actual';\nexport * from './" + file + "?actual';\n" + body
    }));
}

// Hold the first real editor attachment. A fresh mount can recover from failure.
async function holdAttachment(page, workflow) {
    await replaceModule(page, 'DateInput.razor.js', `
        let first = true;
        export async function connect(host) {
            if (first) {
                first = false;
                const ok = await new Promise(resolve => window.finishAttachment = resolve);
                if (!ok) throw new Error('Unsupported calendar');
            }
            return actual.connect(host);
        }`);
    await page.goto(host.href + (workflow === 'standard' ? '' : '?workflow=' + workflow));
    await page.waitForFunction(() => !!window.finishAttachment);
    await page.locator('#personalize:enabled').waitFor();
}

for (const workflow of ['standard', 'custom', 'block']) {
    test('pendingDeparture-' + workflow, async page => {
        await page.goto(host.href + (workflow === 'standard' ? '' : '?workflow=' + workflow));
        await ready(page);
        await page.fill('#text', 'Unsaved binding');
        await page.press('#text', 'Tab');
        await wait(page, '#callback', 'bind');
        await page.click('#leave');
        if (workflow === 'standard') await page.click('#save-record');
        if (workflow === 'block') {
            await page.locator('[data-entry-blocked]').waitFor();
            await page.click('#submit');
        }
        // The custom resolver tries Save immediately. All routes must refuse it.
        await page.locator('[data-input-blocked]').waitFor();
        assert.equal(await page.textContent('#decisions'), workflow === 'custom' ? '1' : '0');
        assert.equal(await page.locator('#entry-prompt').count(), workflow === 'standard' ? 1 : 0);
        if (workflow === 'standard') await page.click('#stay');
        await page.click('#resume');
        await wait(page, '#callback', 'complete');
        await barrier(page);
        for (const id of ['saves', 'discards', 'departures'])
            assert.equal(await page.textContent('#' + id), '0', id);
        assert.equal(await page.inputValue('#text'), 'Unsaved binding');
    });

    // Prove the same fixture really has the selected workflow when an edit exists.
    test('dirtyDeparture-' + workflow, async page => {
        await page.goto(host.href + (workflow === 'standard' ? '' : '?workflow=' + workflow));
        await ready(page);
        await page.click('#resume');
        await page.fill('#text', 'New draft');
        await page.press('#text', 'Tab');
        await wait(page, '#callback', 'complete');
        await page.click('#try-leave');
        await wait(page, '#outcome', 'Refused');
        assert.equal(await page.textContent('#departures'), '0');
        assert.equal(await page.textContent('#decisions'), '0');
        assert.equal(await page.locator('#entry-prompt').count(), 0);
        await page.click('#leave');
        if (workflow === 'standard') {
            await page.locator('#entry-prompt').waitFor();
            assert.equal(await page.textContent('#saves'), '0');
            await page.click('#save-record');
        } else if (workflow === 'block') {
            await page.locator('[data-entry-blocked]').waitFor();
            assert.equal(await page.locator('#entry-prompt').count(), 0);
            await page.click('#submit');
            await wait(page, '#saves', '1');
            await ready(page);
            await barrier(page);
            assert.equal(await page.textContent('#departures'), '0');
            await page.click('#leave');
        }
        await wait(page, '#departures', '1');
        await barrier(page);
        assert.equal(await page.textContent('#decisions'), workflow === 'custom' ? '1' : '0');
        assert.equal(await page.textContent('#saves'), '1');
        assert.equal(await page.textContent('#discards'), '0');
        assert.equal(await page.textContent('#departures'), '1');
        assert.equal(await page.inputValue('#text'), 'New draft');
        assert.equal(await page.locator('#entry-prompt, #save-layout').count(), 0);
    });

    for (const failed of [false, true]) {
        test((failed ? 'failedAttachment-' : 'cleanAttachment-') + workflow, async page => {
            await holdAttachment(page, workflow);
            if (failed) {
                await page.evaluate(() => window.finishAttachment(false));
                await page.locator('[data-date-unavailable]').waitFor();
            }
            await page.click('#personalize');
            await page.locator('[data-editor-unavailable]').waitFor();
            await page.click('#try-leave');
            await wait(page, '#outcome', 'Refused');
            await page.locator('[data-editor-unavailable]').waitFor({ state: 'detached' });
            await page.click('#leave');
            await page.locator('[data-editor-unavailable]').waitFor();
            assert.equal(await page.locator('#entry-prompt, #save-layout, [data-entry-blocked]').count(), 0);
            if (failed) await page.click('#retry-editor');
            else await page.evaluate(() => window.finishAttachment(true));
            await ready(page);
            await barrier(page);
            for (const id of ['decisions', 'departures', 'saves', 'discards', 'writes'])
                assert.equal(await page.textContent('#' + id), '0', id);
            assert.equal(await page.locator('#entry-prompt, #save-layout').count(), 0);
            await page.click('#personalize');
            await page.locator('#cancel-layout').waitFor();
            await page.click('#cancel-layout');
            await ready(page);
            await page.click('#leave');
            await wait(page, '#departures', '1');
            assert.equal(await page.textContent('#decisions'), '0');
        });
    }
}

test('editedDuringAttachment', async page => {
    await holdAttachment(page, 'standard');
    await page.fill('#text', 'Pending draft');
    await page.click('#personalize');
    await page.click('#stay');
    assert.equal(await page.inputValue('#text'), 'Pending draft');
    assert.equal(await page.locator('[data-editor-unavailable], #save-layout').count(), 0);
    await page.evaluate(() => window.finishAttachment(true));
    await page.click('#resume');
    await ready(page);
    assert.equal(await page.textContent('#saves'), '0');
    assert.equal(await page.textContent('#discards'), '0');
});

test('resetDuringSave', async page => {
    await replaceModule(page, 'SivasScreen.razor.js', `
        export function createReader(registry) {
            const reader = actual.createReader(registry);
            return { ...reader, async read(...args) {
                if (window.holdRead) {
                    window.holdRead = false;
                    await new Promise(resolve => window.resumeRead = resolve);
                }
                return reader.read(...args);
            }};
        }`);
    await open(page);
    await page.click('#personalize');
    await page.locator('[data-select-item=text]').waitFor();
    await page.evaluate(() => window.holdRead = true);
    await page.click('#add');
    await page.waitForFunction(() => !!window.resumeRead);
    await page.click('#save-layout');
    await page.locator('#save-layout:disabled').waitFor();
    assert.ok(await page.isDisabled('#reset'));
    // Simulate an already dispatched command as well as a fresh disabled click.
    await page.locator('#reset').evaluate(button => { button.disabled = false; button.click(); });
    await barrier(page);
    await page.evaluate(() => window.resumeRead());
    await ready(page);
    await wait(page, '#writes', '1');
    assert.equal(await page.locator('#save-layout').count(), 0);
    assert.equal(await page.locator('[data-item=extra]').count(), 1);
});

for (const operation of ['watch', 'tryLock', 'confirmed', 'release', 'read', 'connect']) {
    test('recover-' + operation, async page => {
        // The operation may have succeeded in the browser even when .NET never got the reply.
        const firstReply = `
            let dropped = false;
            function invoke(fn, args) {
                const result = fn(...args);
                if (dropped) return result;
                dropped = true;
                return new Promise(() => {});
            }`;
        if (operation === 'read') {
            await replaceModule(page, 'SivasScreen.razor.js', firstReply + `
                export function createReader(registry) {
                    const reader = actual.createReader(registry);
                    return { ...reader, read: (...args) => args[0][0]?.closest('[data-sivas-business]')
                        ? invoke(reader.read, args) : reader.read(...args) };
                }`);
        } else {
            const file = operation === 'connect' ? 'DateInput.razor.js' : 'documentGuard.js';
            await replaceModule(page, file, firstReply +
                `export const ${operation} = (...args) => invoke(actual.${operation}, args);`);
        }
        const duringSave = ['tryLock', 'confirmed', 'release'].includes(operation);
        await page.goto(host.href);
        if (duringSave) {
            await ready(page);
            await page.fill('#text', 'Retain me');
            await page.press('#text', 'Tab');
            await wait(page, '#callback', 'bind');
            await page.click('#resume');
            await wait(page, '#callback', 'complete');
            await page.click('#submit');
        }
        await page.locator('[data-sivas-retry]').waitFor();
        await page.locator('[data-sivas-business]:disabled').waitFor();
        await page.click('[data-sivas-retry]');
        await ready(page);
        if (!duringSave) await page.click('#submit');
        await wait(page, '#saves', '1');
        await ready(page);
        assert.equal(await page.inputValue('#text'), duringSave ? 'Retain me' : 'sample');
        await page.click('#personalize');
        await page.locator('#save-layout').waitFor();
        assert.equal(await page.textContent('#saves'), '1');
        await page.click('#cancel-layout');
        await ready(page);
        assert.equal(await page.locator('[data-sivas-retry]').count(), 0);
    });
}

async function openTransitions(page) {
    await page.goto(new URL('/transition-checks', host).href);
    await page.locator('#one [data-sivas-business]:enabled:not([inert]) input:not([type=hidden]):enabled').waitFor();
}

for (const decision of ['save-record', 'discard', 'stay', 'veto']) {
    test('departure-' + decision, async page => {
        await openTransitions(page);
        for (const revision of ['1', '2']) {
            await page.click('#incoming');
            await wait(page, '#deliveries', revision);
        }
        await page.locator('#deferred').waitFor();
        if (decision === 'veto') {
            await page.click('#block');
            await wait(page, '#blocked', 'True');
        }
        await page.click('#navigate');
        await page.click('#' + (decision === 'veto' ? 'discard' : decision));
        if (decision === 'stay') {
            await page.locator('#entry-prompt').waitFor({ state: 'detached' });
            assert.equal(await page.textContent('#result'), 'active');
            assert.equal(await page.textContent('#operations'), '0');
            await page.locator('#deferred').waitFor();
            return;
        }
        if (decision === 'veto') {
            await page.locator('[data-navigation-deferred]').waitFor();
            assert.equal(await page.textContent('#result'), 'active');
            await page.click('#allow');
            await page.locator('#one [data-width="75"]').waitFor();
            await page.locator('#deferred').waitFor({ state: 'detached' });
            assert.equal(await page.textContent('#result'), 'active');
            await page.click('#navigate');
        }
        await wait(page, '#result', 'accepted');
        await wait(page, '#leases', '0');
        assert.equal(await page.textContent('#operations'), '1');
    });
}

test('tryDepartureVeto', async page => {
    await openTransitions(page);
    // The nonprompting operation must reject a dirty record silently.
    await page.click('#attempt');
    await wait(page, '#attempts', '1');
    await wait(page, '#outcome', 'blocked');
    assert.equal(await page.locator('#entry-prompt').count(), 0);
    await page.click('#clean');
    await wait(page, '#dirty', 'False');
    await page.click('#block');
    await wait(page, '#blocked', 'True');
    for (const revision of ['1', '2']) {
        await page.click('#incoming');
        await wait(page, '#deliveries', revision);
    }
    await page.locator('#deferred').waitFor();
    await page.click('#attempt');
    await wait(page, '#attempts', '2');
    await page.locator('[data-navigation-deferred]').waitFor();
    assert.equal(await page.textContent('#departures'), '0');
    assert.equal(await page.textContent('#outcome'), 'blocked');
    await page.click('#allow');
    await page.locator('#one [data-width="75"]').waitFor();
    await page.locator('#one #personalize:enabled').waitFor();
    await wait(page, '#leases', '0');
    assert.equal(await page.textContent('#departures'), '0');
    await page.click('#attempt');
    await wait(page, '#result', 'accepted');
    await wait(page, '#outcome', 'left');
    assert.equal(await page.textContent('#departures'), '1');
    assert.equal(await page.textContent('#operations'), '0');
});

test('rebindRetainsDelivery', async page => {
    await openTransitions(page);
    await page.click('#rebind');
    await wait(page, '#outcome', 'blocked');
    await wait(page, '#record', '1');
    await page.click('#clean');
    await wait(page, '#dirty', 'False');
    await page.click('#block');
    await wait(page, '#blocked', 'True');
    await page.click('#incoming');
    await page.locator('#deferred').waitFor();
    await page.click('#rebind');
    await wait(page, '#outcome', 'rebound');
    await wait(page, '#record', '2');
    await page.locator('#one #personalize:enabled').waitFor();
    await page.locator('#one [data-width="50"]').waitFor();
    await page.locator('#deferred').waitFor();
    await page.click('#allow');
    await page.locator('#one [data-width="40"]').waitFor();
    await page.locator('#deferred').waitFor({ state: 'detached' });
    await wait(page, '#leases', '0');
    assert.equal(await page.textContent('#departures'), '0');
});

test('previewTransitionPolicy', async page => {
    await openTransitions(page);
    await page.click('#clean');
    await wait(page, '#dirty', 'False');
    await page.click('#personalize');
    await page.locator('#save-layout').waitFor();
    await page.click('#navigate');
    await page.click('#attempt');
    await wait(page, '#attempts', '1');
    await wait(page, '#outcome', 'blocked');
    assert.equal(await page.textContent('#departures'), '0');
    await page.click('#rebind');
    await page.click('#structure');
    await wait(page, '#outcome', 'updated');
    assert.equal(await page.textContent('#record'), '1');
    await page.locator('[data-select-item=extra]').waitFor();
    await page.click('#cancel-layout');
    await page.locator('#one #personalize:enabled').waitFor();
    assert.equal(await page.textContent('#operations'), '0');
});

test('prependAndRemount', async page => {
    await openTransitions(page);
    const original = page.locator('#one input:not([type=hidden])');
    await original.fill('Original draft');
    await original.press('Tab');
    for (let cycle = 0; cycle < 2; cycle++) {
        await page.click('#prepend');
        await page.locator('#before [data-sivas-business]:enabled input:not([type=hidden]):enabled').waitFor();
        const ids = await page.locator(':is(#before,#one) [id]').evaluateAll(nodes => nodes.map(n => n.id));
        assert.equal(new Set(ids).size, ids.length);
        assert.equal(await original.getAttribute('id'), 'customer');
        for (const form of ['#one', '#before']) {
            const label = page.locator(form + ' label');
            assert.ok(await label.evaluate(el => el.closest('[data-item]').contains(el.control)));
            await label.click();
            assert.ok(await page.locator(form + ' input:not([type=hidden])').evaluate(el => el === document.activeElement));
        }
        await page.keyboard.type('Earlier');
        assert.equal(await original.inputValue(), 'Original draft');
        await page.click('#prepend');
        await page.locator('#before').waitFor({ state: 'detached' });
        await page.click('#one label');
        assert.ok(await original.evaluate(el => el === document.activeElement));
    }
});

test('protectedArrival', async page => {
    await page.goto(new URL('/protected-moves', host).href);
    await page.click('#personalize');
    // A fragment without a label keeps its layout ID as the accessible fallback.
    await page.getByRole('button', { name: 'Select B', exact: true }).click();
    const group = page.locator('[data-edit=group]');
    assert.equal(await group.inputValue(), 'g');
    assert.equal(await group.locator('option[value=h]').evaluate(option => option.disabled), true);
    assert.match(await group.locator('option[value=h]').getAttribute('title'), /protected/i);
    assert.equal(await group.locator('option[value=other]').evaluate(option => option.disabled), false);
    assert.equal(await page.locator('[data-move-item=B]').evaluate(el => {
        const { targets } = JSON.parse(el.closest('[data-movement]').dataset.movement);
        return JSON.parse(el.dataset.destinations).some(id => targets[id].group === 'h' && targets[id].error);
    }), true);
    // A delayed change event may still contain the unavailable destination.
    await group.evaluate(el => {
        el.value = 'h';
        el.dispatchEvent(new Event('change', { bubbles: true }));
    });
    await page.locator('.property-panel [role=alert]').waitFor();
    assert.equal(await group.inputValue(), 'g');
    assert.equal(await page.getAttribute('[data-effective=group]', 'data-group-name'), 'g');
    await page.locator('[data-effective=group]').filter({ hasText: /^Origin$/ }).waitFor();
    await page.locator('[data-group=g] [data-item=B]').waitFor();
    await group.selectOption('other');
    await page.locator('[data-group=other] [data-item=B]').waitFor();
    await page.click('#save-layout');
    await page.locator('[data-sivas-business]:enabled [data-group=other] [data-item=B]').waitFor();
});

test('twoDefaultForms', async page => {
    await openTransitions(page);
    await page.click('#dual');
    await page.locator('#two [data-sivas-business]:enabled input:not([type=hidden]):enabled').waitFor();
    for (const form of ['#two', '#one']) {
        await page.locator(form + ' label').first().click();
        assert.ok(await page.locator(form + ' input:not([type=hidden])').first().evaluate(el => el === document.activeElement));
    }
    const ids = await page.locator(':is(#one,#two) [id]').evaluateAll(nodes => nodes.map(n => n.id));
    assert.equal(new Set(ids).size, ids.length);
    assert.ok(ids.includes('customer') && ids.includes('personalize'));
    await page.click('#two [id$="personalize"]');
    const handle = page.locator('#two [data-select-item=customer]');
    await page.waitForFunction(() =>
        document.querySelector('#two [data-target=customer]')?.style.visibility === 'visible');
    await handle.press('Alt+ArrowRight');
    await page.locator('#two [data-item=customer][data-width="51"]').waitFor();
    await page.click('#two [id$="save-layout"]');
    await page.locator('#two [data-sivas-business]:enabled [data-width="51"]').waitFor();
    await page.click('#two label');
    assert.ok(await page.locator('#two input:not([type=hidden])').evaluate(el => el === document.activeElement));
    await page.locator('#one [data-width="50"] #customer:enabled').waitFor();
    await page.click('#one #personalize');
    await page.click('#one #stay');
    assert.equal(await page.locator('#two [id$="personalize"]').isEnabled(), true);
});

for (const file of ['SivasScreen', 'SivasPersonalization']) {
    test('import-' + file, async page => {
        await replaceModule(page, (file === 'SivasPersonalization' ? 'documentGuard.js' : file + '.razor.js'), 'throw new Error("Cannot evaluate module");');
        await page.goto(new URL('/transition-checks', host).href);
        await page.locator('[data-sivas-retry]').waitFor();
        await page.locator('#one [data-sivas-business]:disabled').waitFor({ state: 'attached' });
        await page.click('[data-sivas-retry]');
        await page.locator('#one [data-sivas-business]:enabled:not([inert]) input:not([type=hidden]):enabled').waitFor();
        await page.click('#navigate');
        await page.click('#stay');
        await page.locator('#entry-prompt').waitFor({ state: 'detached' });
    });
}

// Wait for the first measured frame so that a key cannot precede tool attachment.
async function moveDown(page, id) {
    await page.waitForFunction(id =>
        document.querySelector('[data-target="' + id + '"]')?.style.visibility === 'visible', id);
    await page.locator('[data-move-item="' + id + '"]').press('Alt+ArrowDown');
}

for (const failure of ['cancel', 'import', 'connect']) {
    test('overlay-' + failure, async page => {
        await replaceModule(page, 'SelectionLayer.razor.js', failure === 'connect' ? `
            let dropped = false;
            export function connect(...args) {
                const tools = actual.connect(...args);
                if (dropped) return tools;
                dropped = true;
                return new Promise(() => {});
            }` : 'throw new Error("Cannot evaluate overlay");');
        await open(page);
        await page.click('#personalize');
        await page.locator('[data-selection-unavailable]').waitFor();
        if (failure !== 'cancel') {
            await page.click('[data-selection-retry]');
            await page.locator('[data-selection-unavailable]').waitFor({ state: 'detached' });
            await moveDown(page, 'text');
            await page.locator('[data-item=text][data-order="2"]').waitFor();
        }
        await page.click('#cancel-layout');
        await ready(page);
        assert.equal(await page.textContent('#writes'), '0');
        await page.click('#submit');
        await wait(page, '#saves', '1');
    });
}

test('sharedMovementTable', async page => {
    await page.goto(new URL('/dense-checks', host).href);
    await page.click('#personalize');
    const overlay = page.locator('[data-movement]');
    await overlay.locator('[data-move-item]').nth(399).waitFor({ state: 'attached' });
    const data = await overlay.evaluate(node => {
        const { slots, targets } = JSON.parse(node.dataset.movement);
        const buttons = [...node.querySelectorAll('[data-move-item]')];
        return {
            slots: slots.length, targets: targets.length,
            characters: buttons.reduce((n, b) => n + b.dataset.positions.length +
                b.dataset.destinations.length, node.dataset.movement.length),
            valid: buttons.every(({ dataset: d }) => {
                const ids = JSON.parse(d.destinations);
                return slots[d.positions]?.length === 20 && ids.length === 19 &&
                    ids.every(id => slots[targets[id].positions]?.length === 21);
            })
        };
    });
    assert.ok(data.valid && data.slots <= 60 && data.targets <= 40 && data.characters < 120000,
        JSON.stringify(data));
    await moveDown(page, 'field0-0');
    await page.locator('[data-item="field0-0"][data-order="2"]').waitFor();
    await page.click('#save-layout');
    await page.locator('[data-sivas-business]:enabled [data-item="field0-0"][data-order="2"]').waitFor();
});

async function run() {
    const names = process.argv.slice(2);
    const selected = cases.filter(c => !names.length || names.includes(c.name));
    assert.ok(selected.length && (!names.length || selected.length === names.length));
    const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH, headless: true });
    let passed = 0;
    try {
        for (const { name, action } of selected) {
            const page = await browser.newPage();
            page.setDefaultTimeout(7500);
            const errors = [];
            page.on('pageerror', e => errors.push(e.name));
            page.on('console', m => { if (m.type() === 'error') errors.push('Browser console error'); });
            try {
                await action(page);
                assert.deepEqual(errors, []);
                console.log('Passed', name);
                passed++;
            } catch (error) {
                console.error('FAIL', name, error.message.split('\n')[0],
                    error.stack.split('\n').find(line => line.includes('contracts.cjs')));
                process.exitCode = 1;
            } finally { await page.close(); }
        }
        console.log('Passed:', passed, 'Failed:', selected.length - passed);
    } finally { await browser.close(); }
}

run();
