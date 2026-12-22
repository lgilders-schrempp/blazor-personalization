// End-to-end contracts for the one reference host. Use the same Chrome setup as the isolated fixtures.
const assert = require('node:assert/strict');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const { checkPopupStartup } = require('./popup-startup.cjs');
const host = new URL(process.env.REFERENCE_URL || 'http://127.0.0.1:5340');
assert.ok(['localhost', '127.0.0.1', '[::1]'].includes(host.hostname));

const ready = page => page.locator('[data-sivas-business]:enabled:not([inert]) [data-item] input:visible:enabled').first().waitFor();
const nav = (page, name) => page.getByRole('button', { name, exact: true }).click();
const text = (page, value) => page.getByText(value, { exact: true }).waitFor();
const width = (page, id, n) => page.locator('[data-item="' + id + '"][data-width="' + n + '"]').waitFor();

async function visit(page, name) {
    await nav(page, name);
    await page.getByRole('heading', { name, exact: true }).waitFor();
    await ready(page);
}

async function edit(page, selector, value) {
    await page.fill(selector, value);
    await page.press(selector, 'Tab');
}

async function resize(page, id, n) {
    await page.click('#personalize');
    await page.click('[data-select-item="' + id + '"]');
    await edit(page, '[data-edit=width]', String(n));
    await width(page, id, n);
}

async function finish(page, save) {
    await page.click(save ? '#save-layout' : '#cancel-layout');
    await page.locator('#personalize:enabled').waitFor();
    await ready(page);
}

async function dirtyNavigation(page) {
    await edit(page, '#customer', '');
    await nav(page, 'Receiving checklist');
    await page.click('#save-record');
    // Field validation can already be visible behind the modal before Save runs.
    await page.locator('#entry-prompt').waitFor({ state: 'detached' });
    await text(page, 'Enter a customer.');
    await ready(page);
    assert.equal(await page.textContent('h1'), 'Sales order');
    await edit(page, '#customer', 'Fjord Ltd');
    await nav(page, 'Receiving checklist');
    await page.click('#save-record');
    await page.locator('#inspector:enabled').waitFor();
    await visit(page, 'Sales order');
    assert.equal(await page.inputValue('#customer'), 'Fjord Ltd');
    await edit(page, '#customer', 'Provisional');
    await page.click('#switch');
    await page.click('#stay');
    assert.equal(await page.inputValue('#customer'), 'Provisional');
    await page.click('#switch');
    await page.click('#discard');
    await page.locator('#deliveryDate[type=date]:enabled').waitFor();
    assert.equal(await page.inputValue('#customer'), 'Fjord Ltd');
}

async function adapterReplay(page) {
    await resize(page, 'customer', 75);
    assert.ok(await page.isDisabled('#customer'));
    const instruction = page.getByText('Save or cancel the layout before switching.');
    await instruction.waitFor();
    assert.ok(await page.isDisabled('#switch'));
    await nav(page, 'Shipment');
    assert.equal(await page.textContent('h1'), 'Sales order');
    await finish(page, false);
    await instruction.waitFor({ state: 'detached' });
    await width(page, 'customer', 100);
    await resize(page, 'customer', 75);
    await finish(page, true);
    const layout = { version: 1, components: { customer: { widthPercent: 75 } } };
    assert.deepEqual(JSON.parse(await page.inputValue('#generated')), layout);
    await page.click('#switch');
    await page.locator('#deliveryDate[type=date]:enabled').waitFor();
    await width(page, 'customer', 75);
    await resize(page, 'deliveryDate', 40);
    await finish(page, true);
    await page.click('#switch');
    await page.locator('[data-date-editor] #deliveryDate:enabled').waitFor();
    await width(page, 'customer', 75);
    await width(page, 'deliveryDate', 40);
    layout.components.deliveryDate = { widthPercent: 40 };
    assert.deepEqual(JSON.parse(await page.inputValue('#generated')), layout);
    assert.equal(await page.inputValue('#deliveryDate'), '2026-12-23');
}

async function layoutTransfer(page) {
    await page.click('summary');
    await page.fill('#import', '{"version":2,"components":{}}');
    await page.click('#preview');
    await text(page, 'Only version 1 is supported.');
    await width(page, 'customer', 100);
    assert.equal(await page.locator('#save-layout').count(), 0);
    const json = { version: 1, components: { customer: { widthPercent: 60 } } };
    await page.fill('#import', JSON.stringify(json));
    await page.click('#preview');
    await width(page, 'customer', 60);
    await finish(page, true);
    const url = await page.locator('a[download]').getAttribute('href');
    assert.deepEqual(JSON.parse(decodeURIComponent(url.split(',')[1])), json);
    await page.click('#reset');
    await width(page, 'customer', 100);
    await finish(page, false);
    await width(page, 'customer', 60);
}

async function checklistIsolation(page) {
    await visit(page, 'Receiving checklist');
    await page.getByLabel('Quantity verified').check();
    await page.click('#personalize');
    await page.locator('#save-layout').waitFor();
    assert.equal(await page.locator('#entry-prompt').count(), 0);
    await finish(page, false);
    await text(page, 'Unsaved changes');
    assert.ok(await page.getByLabel('Quantity verified').isChecked());
    await page.click('#personalize');
    await page.click('[data-select-item=note]');
    await page.selectOption('[data-edit=group]', 'checks');
    await page.locator('[data-group=checks] [data-item=note]').waitFor();
    await finish(page, true);
    await text(page, 'Unsaved changes');
    assert.ok(await page.getByLabel('Quantity verified').isChecked());
    await page.click('#save');
    await text(page, 'Record saved');
    await visit(page, 'Sales order');
    assert.deepEqual(JSON.parse(await page.inputValue('#generated')), { version: 1, components: {} });
    await visit(page, 'Receiving checklist');
    await page.locator('[data-group=checks] [data-item=note]').waitFor();
    assert.ok(await page.getByLabel('Quantity verified').isChecked());
    await page.reload();
    await ready(page);
    await visit(page, 'Receiving checklist');
    await page.locator('[data-group=inspection] [data-item=note]').waitFor();
    assert.equal(await page.getByLabel('Quantity verified').isChecked(), false);
}

// Pause the browser round trip before the region becomes inert.
async function pauseAcquisition(page) {
    await page.route(url => url.pathname.endsWith('/SivasPersonalization.razor.js') && !url.search,
        route => route.fulfill({ contentType: 'text/javascript', body: `
            export * from './SivasPersonalization.razor.js?real';
            import { tryLock as original } from './SivasPersonalization.razor.js?real';
            export async function tryLock(...args) {
                await new Promise(resolve => window.resumeAcquire = resolve);
                return original(...args);
            }` }));
    await page.reload();
    await ready(page);
    await page.click('#personalize');
    await page.waitForFunction(() => !!window.resumeAcquire);
}

// The new text has not yet reached EditContext when the host must veto entry.
async function inputDuringAcquisition(page) {
    await pauseAcquisition(page);
    await page.fill('#customer', 'Arrived late');
    await page.evaluate(() => window.resumeAcquire());
    await page.locator('#entry-prompt').waitFor();
    assert.equal(await page.locator('#save-layout').count(), 0);
    assert.equal(await page.inputValue('#customer'), 'Arrived late');
    await page.click('#stay');
    await page.locator('#entry-prompt').waitFor({ state: 'detached' });
    assert.equal(await page.inputValue('#customer'), 'Arrived late');
    assert.equal(await page.locator('[data-sivas-business][inert]').count(), 0);
}

// The picker updates the model through a managed callback, without a text change.
async function calendarDuringAcquisition(page) {
    await pauseAcquisition(page);
    await page.locator('[data-item=deliveryDate] [aria-haspopup=dialog]').click();
    await page.locator('body > [role=dialog]:visible [id$="-day-2026-12-24"]').click();
    await page.waitForFunction(() => document.getElementById('deliveryDate').value === '2026-12-24');
    await text(page, 'Unsaved changes');
    await page.evaluate(() => window.resumeAcquire());
    await page.locator('dialog#entry-prompt:modal').waitFor();
    assert.equal(await page.locator('#save-layout').count(), 0);
    await page.click('#stay');
    await text(page, 'Unsaved changes');
    await ready(page);
    assert.equal(await page.inputValue('#deliveryDate'), '2026-12-24');
}

async function calendarClearDuringAcquisition(page) {
    await pauseAcquisition(page);
    await page.locator('[data-date-editor] button:not([aria-haspopup])').first().press('Enter');
    await page.waitForFunction(() => document.getElementById('deliveryDate').value === '');
    await page.evaluate(() => window.resumeAcquire());
    await page.locator('dialog#entry-prompt:modal').waitFor();
    assert.equal(await page.locator('#save-layout').count(), 0);
    await page.click('#stay');
    await page.locator('#entry-prompt').waitFor({ state: 'detached' });
    assert.equal(await page.inputValue('#deliveryDate'), '');
}

async function modalDecision(page) {
    await edit(page, '#customer', 'Keep this draft');
    const trigger = page.locator('[data-item=deliveryDate] [aria-haspopup=dialog]');
    await trigger.click();
    const day = page.locator('body > [role=dialog]:visible [id$="-day-2026-12-24"]');
    await day.waitFor();
    // Request navigation without first dismissing the detached panel by pointer.
    await page.getByRole('button', { name: 'Shipment', exact: true }).evaluate(el => el.click());
    await page.locator('dialog#entry-prompt:modal').waitFor();
    assert.equal(await page.evaluate(() => document.activeElement.id), 'stay');
    await page.keyboard.press('Tab');
    assert.equal(await page.evaluate(() => document.activeElement.id), 'discard');
    for (const target of [page.locator('#customer'), page.locator('nav button').last(), day]) {
        if (!await target.isVisible()) continue;
        assert.ok(await target.evaluate(el => {
            el.focus();
            const r = el.getBoundingClientRect();
            const hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
            return document.activeElement.closest('dialog:modal') != null && !el.contains(hit);
        }));
    }
    await page.keyboard.press('Escape');
    await page.locator('#entry-prompt').waitFor({ state: 'detached' });
    await ready(page);
    assert.equal(await page.textContent('h1'), 'Sales order');
    assert.equal(await page.inputValue('#customer'), 'Keep this draft');
    assert.equal(await page.inputValue('#deliveryDate'), '2026-12-23');
}

async function receive(page, layout) {
    await page.click('#' + layout.toLowerCase());
    await text(page, layout + ' on next open');
}

async function pickupLayout(page, dispatch) {
    const group = dispatch ? 'route' : 'dispatch';
    const item = page.locator('[data-group=' + group + '] [data-item=pickup]');
    await item.waitFor();
    assert.equal(await item.getAttribute('data-width'), dispatch ? '100' : '50');
}

async function reopenShipment(page) {
    await visit(page, 'Sales order');
    await visit(page, 'Shipment');
}

async function shipmentDraftPolicy(page) {
    await visit(page, 'Shipment');
    await edit(page, '#tracking', 'Unsaved');
    await receive(page, 'Dispatch');
    await page.click('#apply-layout');
    await page.locator('[data-editor-unavailable]').waitFor();
    await page.check('#allow-draft');
    await page.locator('[data-documents][data-allow-draft]').waitFor();
    await pickupLayout(page, false);
    await page.click('#apply-layout');
    await pickupLayout(page, true);
    await ready(page);
    await text(page, 'Unsaved changes');
    assert.equal(await page.inputValue('#tracking'), 'Unsaved');
    await receive(page, 'Standard');
    await pickupLayout(page, true);
    await page.click('#apply-layout');
    await pickupLayout(page, false);
    await ready(page);
    assert.equal(await page.locator('[data-editor-unavailable], #entry-prompt').count(), 0);
    await page.click('#restore');
    await text(page, 'Changes discarded');
    assert.equal(await page.inputValue('#tracking'), 'NC-39015');
}

// Neither an ordinary rerender nor replacing EditContext is a new form initialization.
async function shipmentDelivery(page) {
    await visit(page, 'Shipment');
    assert.equal(await page.locator('#personalize').count(), 0);
    for (const save of [false, true]) {
        await edit(page, '#tracking', 'New tracking');
        await receive(page, 'Dispatch');
        await pickupLayout(page, false);
        await page.click(save ? '#save' : '#restore');
        await text(page, save ? 'Record saved' : 'Changes discarded');
        await ready(page);
        assert.equal(await page.inputValue('#tracking'), save ? 'New tracking' : 'NC-39015');
        await pickupLayout(page, false);
        await reopenShipment(page);
        await pickupLayout(page, true);
        await receive(page, 'Standard');
        await pickupLayout(page, true);
        await reopenShipment(page);
        await pickupLayout(page, false);
    }
}

// A decision to stay retains the current presentation, a new form reads the stored one.
async function shipmentNavigation(page) {
    await visit(page, 'Shipment');
    for (const decision of ['discard', 'save-record']) {
        await edit(page, '#tracking', 'Local edit');
        await receive(page, 'Dispatch');
        await nav(page, 'Sales order');
        await page.click('#stay');
        await page.locator('#entry-prompt').waitFor({ state: 'detached' });
        assert.equal(await page.inputValue('#tracking'), 'Local edit');
        await pickupLayout(page, false);
        await nav(page, 'Sales order');
        await page.click('#' + decision);
        await page.locator('#customer:enabled').waitFor();
        await visit(page, 'Shipment');
        await pickupLayout(page, true);
        assert.equal(await page.inputValue('#tracking'), decision === 'discard' ? 'NC-39015' : 'Local edit');
        await receive(page, 'Standard');
        await page.click('#apply-layout');
        await pickupLayout(page, false);
        await ready(page);
    }
    await edit(page, '#tracking', 'Replaced request');
    await receive(page, 'Dispatch');
    await receive(page, 'Standard');
    await nav(page, 'Sales order');
    await page.click('#discard');
    await page.locator('#customer:enabled').waitFor();
    await visit(page, 'Shipment');
    await pickupLayout(page, false);
}

async function receivingMinimum(page) {
    await visit(page, 'Receiving checklist');
    await page.click('#personalize');
    await page.click('[data-select-item=inspector]');
    await edit(page, '[data-edit=width]', '1');
    await page.locator('.property-panel [role=alert]').waitFor();
    await width(page, 'inspector', 50);
    await edit(page, '[data-edit=width]', '40');
    await width(page, 'inspector', 40);
    await finish(page, true);
    await visit(page, 'Sales order');
    await visit(page, 'Receiving checklist');
    await width(page, 'inspector', 40);
    for (const width of [1280, 390]) {
        await page.setViewportSize({ width, height: 800 });
        const inspector = await page.locator('#inspector').boundingBox();
        const note = await page.locator('#note').boundingBox();
        assert.ok(inspector.width >= 90 && inspector.x + inspector.width <= note.x);
        assert.ok(note.x + note.width <= width);
    }

    // The section minimum also follows the input into another group.
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.click('#personalize');
    await page.click('[data-select-item=inspector]');
    await page.selectOption('[data-edit=group]', 'checks');
    const moved = page.locator('[data-group=checks] [data-item=inspector][data-width="40"]');
    await moved.waitFor();
    await finish(page, true);
    await visit(page, 'Sales order');
    await visit(page, 'Receiving checklist');
    await moved.waitFor();
    for (const width of [1280, 390]) {
        await page.setViewportSize({ width, height: 800 });
        const slot = await moved.boundingBox();
        const input = await moved.locator('input').boundingBox();
        assert.ok(input.width >= 90 && input.x >= slot.x && input.x + input.width <= slot.x + slot.width + 1);
    }
}

async function browserDirtyStatus(page) {
    await page.click('#switch');
    await page.locator('#deliveryDate[type=date]:enabled').waitFor();
    await page.fill('#customer', 'Temporary');
    await edit(page, '#customer', 'Alpine Works');
    await page.click('#personalize');
    await page.locator('#entry-prompt').waitFor();
    assert.equal(await page.textContent('#status'), 'Review changes');
    await page.click('#stay');
    await page.locator('#entry-prompt').waitFor({ state: 'detached' });
    assert.equal(await page.textContent('#status'), 'Record loaded');
}

async function retainedBrowserInput(page) {
    await page.click('#switch');
    await page.locator('#deliveryDate[type=date]:enabled').waitFor();
    await page.fill('#customer', 'Changed before blur');
    await page.click('#personalize');
    await page.click('#stay');
    await page.locator('#entry-prompt').waitFor({ state: 'detached' });
    assert.equal(await page.inputValue('#customer'), 'Changed before blur');
    assert.equal(await page.textContent('#status'), 'Unsaved changes');
    await page.click('#personalize');
    await page.click('#discard');
    await text(page, 'Changes discarded');
    assert.equal(await page.locator('#save-layout').count(), 0);
    await page.click('#personalize');
    await finish(page, false);
    assert.equal(await page.inputValue('#customer'), 'Alpine Works');
    assert.notEqual(await page.textContent('#status'), 'Unsaved changes');
}

async function decisionFocus(page) {
    const focus = () => page.waitForFunction(() => document.activeElement?.id === 'customer');
    await edit(page, '#customer', 'Keep');
    await page.locator('#personalize').press('Enter');
    await page.locator('#stay').press('Enter');
    await page.locator('#entry-prompt').waitFor({ state: 'detached' });
    await focus();
    await edit(page, '#customer', '');
    await page.locator('#personalize').press('Enter');
    await page.locator('#save-record').press('Enter');
    await text(page, 'Enter a customer.');
    await ready(page);
    await focus();
    await page.keyboard.press('Tab');
    assert.equal(await page.evaluate(() => document.activeElement.id), 'reference');
}

async function dateMinimum(page) {
    await page.click('#personalize');
    await page.click('[data-select-item=deliveryDate]');
    await edit(page, '[data-edit=width]', '25');
    await page.locator('.property-panel [role=alert]').waitFor();
    await width(page, 'deliveryDate', 50);
    await edit(page, '[data-edit=width]', '40');
    await width(page, 'deliveryDate', 40);
    await finish(page, true);
    for (const native of [false, true]) {
        if (native) {
            await page.click('#switch');
            await page.locator('#deliveryDate[type=date]:enabled').waitFor();
        }
        await width(page, 'deliveryDate', 40);
        for (const width of [320, 375, 390, 821, 1440]) {
            await page.setViewportSize({ width, height: 800 });
            const geometry = await page.locator('#deliveryDate').evaluate(async el => {
                await document.fonts.ready;
                const slot = el.closest('[data-item]').getBoundingClientRect();
                const box = el.getBoundingClientRect();
                return { fits: box.left >= slot.left - 1 && box.right <= slot.right + 1,
                    width: el.clientWidth, text: el.scrollWidth };
            });
            assert.ok(geometry.fits && geometry.width >= 70 && geometry.width >= geometry.text,
                JSON.stringify({ width, native, geometry }));
        }
    }
}

async function calendarOwnership(page) {
    await page.locator('#deliveryDate:enabled').waitFor();
    const id = await page.locator('[data-item=deliveryDate] [aria-controls][aria-haspopup=dialog]').getAttribute('aria-controls');
    const panel = page.locator('[id="' + id + '"]');
    for (const save of [false, true]) {
        await panel.evaluate(el => { el.inert = true; });
        await page.click('#personalize');
        await finish(page, save);
        assert.equal(await panel.evaluate(el => el.inert), true);
    }
    await panel.evaluate(el => { el.inert = false; });
    await page.click('#personalize');
    await finish(page, false);
    await page.waitForFunction(id => !document.getElementById(id).inert, id);
}

// Delivery during Save changes only the preference used at the next opening.
async function shipmentDuringSave(page) {
    await visit(page, 'Shipment');
    await edit(page, '#tracking', 'After save');
    await page.click('#save');
    await text(page, 'Saving record…');
    await page.evaluate(() => {
        for (const id of ['dispatch', 'standard', 'dispatch'])
            document.getElementById(id).click();
    });
    await text(page, 'Dispatch on next open');
    await text(page, 'Record saved');
    await ready(page);
    await pickupLayout(page, false);
    await reopenShipment(page);
    await pickupLayout(page, true);
    assert.equal(await page.inputValue('#tracking'), 'After save');
}

// Pause after the browser unlocks but before the application receives confirmation.
async function pauseUnlock(page) {
    await page.evaluate(() => {
        const release = documents.release;
        documents.release = async (...args) => {
            const result = await release(...args);
            if (!window.resumeRelease)
                await new Promise(resolve => window.resumeRelease = resolve);
            return result;
        };
    });
}

// A validation failure or change in draft policy cannot replay a layout request.
async function shipmentReleasePolicy(page) {
    await visit(page, 'Shipment');
    await page.check('#allow-draft');
    await edit(page, '#carrier', '');
    await pauseUnlock(page);
    await page.click('#save');
    await page.waitForFunction(() => !!window.resumeRelease);
    await receive(page, 'Dispatch');
    await page.uncheck('#allow-draft');
    await page.evaluate(() => window.resumeRelease());
    await page.locator('#apply-layout:enabled').waitFor();
    await text(page, 'Enter a carrier.');
    await pickupLayout(page, false);
    assert.equal(await page.inputValue('#carrier'), '');
    await nav(page, 'Sales order');
    await page.click('#stay');
    await page.locator('#entry-prompt').waitFor({ state: 'detached' });
    await page.check('#allow-draft');
    await page.locator('[data-documents][data-allow-draft]').waitFor();
    await pickupLayout(page, false);
    await page.click('#apply-layout');
    await pickupLayout(page, true);
    await text(page, 'Enter a carrier.');
    assert.equal(await page.inputValue('#carrier'), '');
}

async function shipmentDuringRelease(page) {
    await visit(page, 'Shipment');
    await pauseUnlock(page);
    await receive(page, 'Dispatch');
    await page.click('#apply-layout');
    await page.waitForFunction(() => !!window.resumeRelease);
    await pickupLayout(page, true);
    await receive(page, 'Standard');
    await page.evaluate(() => window.resumeRelease());
    await page.locator('#apply-layout:enabled').waitFor();
    await pickupLayout(page, true);
    await reopenShipment(page);
    await pickupLayout(page, false);
}

// Standard is the same empty document on both arrivals. A live command must
// apply exactly its own snapshot and cannot consume or reissue either arrival.
async function shipmentSnapshot(page) {
    await page.evaluate(() => {
        const acquire = documents.acquire;
        window.layoutCalls = 0;
        documents.acquire = async (...args) => {
            if (args[1] === 'Layout' && ++window.layoutCalls === 1)
                await new Promise(resolve => window.resumeAcquire = resolve);
            return acquire(...args);
        };
    });
    await visit(page, 'Shipment');
    await receive(page, 'Dispatch');
    await reopenShipment(page);
    await pickupLayout(page, true);
    await pauseUnlock(page);
    await receive(page, 'Standard');
    await page.click('#apply-layout');
    await page.waitForFunction(() => !!window.resumeAcquire);
    await receive(page, 'Dispatch');
    await page.evaluate(() => window.resumeAcquire());
    await page.waitForFunction(() => !!window.resumeRelease);
    await pickupLayout(page, false);
    await receive(page, 'Standard');
    await page.evaluate(() => window.resumeRelease());
    await page.locator('#apply-layout:enabled').waitFor();
    await reopenShipment(page);
    await pickupLayout(page, false);
    assert.equal(await page.evaluate(() => window.layoutCalls), 1);
}

// Test the actual reference wrappers with no DatePicker-specific module.
async function calendarPreview(page) {
    const trigger = page.locator('[data-item=deliveryDate] [aria-haspopup=dialog]');
    await trigger.click();
    const id = await trigger.getAttribute('aria-controls');
    const panel = page.locator('[id="' + id + '"]');
    await panel.waitFor();
    const date = await page.inputValue('#deliveryDate');
    await page.locator('#personalize').evaluate(el => el.click());
    await page.locator('#cancel-layout').waitFor();
    await page.waitForFunction(id => {
        const panel = document.getElementById(id);
        return !panel?.getClientRects().length || panel.inert;
    }, id);
    assert.equal(date, '2026-12-23');
    await panel.locator('[id$="-day-2026-12-24"]').evaluate(el => el.click());
    await finish(page, false);
    assert.equal(await page.inputValue('#deliveryDate'), date);
    assert.equal(await page.evaluate(() => performance.getEntriesByType('resource')
        .some(entry => entry.name.includes('/DateInput.razor.js'))), false);
}

async function calendarKeyboardFocus(page) {
    const date = page.locator('#deliveryDate');
    const trigger = page.locator('[data-item=deliveryDate] [aria-haspopup=dialog]');
    const panel = page.locator('[id="' + await trigger.getAttribute('aria-controls') + '"]');
    const value = await date.inputValue();
    await date.press('Alt+ArrowDown');
    await panel.waitFor();
    await page.waitForFunction(id => document.getElementById(id)?.contains(document.activeElement),
        await panel.getAttribute('id'));
    await page.keyboard.press('Escape');
    await panel.waitFor({ state: 'hidden' });
    await page.waitForFunction(() => document.activeElement?.id === 'deliveryDate');
    assert.equal(await date.inputValue(), value);
}

async function calendarDelivery(page) {
    await visit(page, 'Shipment');
    const trigger = page.locator('[data-item=pickup] [aria-haspopup=dialog]');
    await trigger.click();
    const id = await trigger.getAttribute('aria-controls');
    await page.locator('[id="' + id + '"]').waitFor();
    await page.locator('#dispatch').evaluate(el => el.click());
    await text(page, 'Dispatch on next open');
    await pickupLayout(page, false);
    assert.ok(await page.locator('[id="' + id + '"]').isVisible());
    await page.locator('#apply-layout').evaluate(el => el.click());
    await page.locator('[data-group=route] [data-item=pickup]').waitFor();
    await ready(page);
    await page.waitForFunction(id => !document.getElementById(id)?.getClientRects().length, id);
    assert.equal(await page.inputValue('#pickup'), '2026-12-22');
    await trigger.click();
    await page.locator('body > [role=dialog]:visible [id$="-day-2026-12-23"]').click();
    await page.waitForFunction(() => document.getElementById('pickup').value === '2026-12-23');
}

async function calendarLock(page) {
    await visit(page, 'Shipment');
    const trigger = page.locator('[aria-haspopup=dialog][aria-controls]').first();
    await trigger.click();
    const calendar = page.locator('[id="' + await trigger.getAttribute('aria-controls') + '"]');
    await calendar.waitFor();
    assert.ok(await calendar.evaluate(el => !el.closest('[data-sivas-business]')));
    // Start the submit without a pointer event that would dismiss the panel first.
    await page.locator('#save').evaluate(button => button.click());
    await text(page, 'Saving record…');
    assert.ok(await page.isDisabled('#pickup'));
    await page.waitForFunction(id => {
        const panel = document.getElementById(id);
        return !panel?.getClientRects().length || panel.closest('[inert]') !== null;
    }, await trigger.getAttribute('aria-controls'));
    assert.equal(await page.textContent('#status'), 'Saving record…');
    await text(page, 'Record saved');
    await ready(page);
    assert.equal(await page.inputValue('#pickup'), '2026-12-22');
    await trigger.click();
    await calendar.locator('[id$="-day-2026-12-23"]').click();
    await page.waitForFunction(() => document.querySelector('#pickup').value === '2026-12-23');
}

// A broken vendor association cannot be treated as a protected calendar.
async function brokenCalendarLink(page) {
    for (const damage of ['unlinked', 'wrongRole']) {
        for (const action of ['personalize', 'save', 'apply-layout']) {
            if (damage !== 'unlinked' || action !== 'personalize') {
                await page.reload();
                await ready(page);
            }
            const shipment = action === 'apply-layout';
            if (shipment) {
                await visit(page, 'Shipment');
                await receive(page, 'Dispatch');
            }
            const trigger = page.locator('[aria-haspopup=dialog][aria-controls]').first();
            await trigger.click();
            await page.locator('body > [role=dialog]:visible').waitFor();
            await trigger.evaluate((el, damage) => {
                if (damage === 'unlinked') el.removeAttribute('aria-controls');
                else document.getElementById(el.getAttribute('aria-controls')).role = 'listbox';
            }, damage);
            await page.locator('#' + action).evaluate(el => el.click());
            await page.locator('[data-editor-unavailable]').filter({ hasText: /calendar/i }).waitFor();
            await ready(page);
            assert.equal(await page.locator('#cancel-layout, #entry-prompt').count(), 0);
            assert.equal(await page.textContent('#status'), 'Record loaded');
            if (shipment) await page.locator('[data-group=dispatch] [data-item=pickup]').waitFor();
            assert.equal(await page.inputValue(shipment ? '#pickup' : '#deliveryDate'),
                shipment ? '2026-12-22' : '2026-12-23');
        }
    }
}

// Simulate a lost reply after the browser has actually changed the lock.
async function interruptRecord(page, operation) {
    await edit(page, '#customer', 'Changed customer');
    await page.evaluate(operation => {
        const block = operation === 'blockRelease';
        if (block) operation = 'release';
        const original = documents[operation];
        window.saves = 0;
        let saving = false;
        new MutationObserver(() => {
            const active = document.getElementById('status')?.textContent === 'Saving record…';
            if (active && !saving) window.saves++;
            saving = active;
        }).observe(document.querySelector('main'), { subtree: true, childList: true, characterData: true });
        documents[operation] = async (...args) => {
            if (block && !window.allowRelease) {
                window.interrupted = true;
                throw new Error('Unlock unavailable');
            }
            const result = await original(...args);
            if (!window.interrupted) {
                window.interrupted = true;
                throw new Error('Reply lost');
            }
            return result;
        };
    }, operation);
    await page.click('#save');
    await page.waitForFunction(() => window.interrupted);
    if (operation !== 'blockRelease') await ready(page);
}

async function acquireFailure(page) {
    await interruptRecord(page, 'acquire');
    await page.locator('[data-editor-unavailable]').filter({ hasText: /try again/i }).waitFor();
    assert.equal(await page.inputValue('#customer'), 'Changed customer');
    assert.equal(await page.evaluate(() => window.saves), 0);
    await page.click('#restore');
    await text(page, 'Changes discarded');
    assert.equal(await page.inputValue('#customer'), 'Alpine Works');
}

async function releaseFailure(page) {
    await interruptRecord(page, 'release');
    await text(page, 'Record saved');
    await visit(page, 'Shipment');
    await visit(page, 'Sales order');
    assert.equal(await page.inputValue('#customer'), 'Changed customer');
    assert.equal(await page.evaluate(() => window.saves), 1);
}

async function manualUnlock(page) {
    await interruptRecord(page, 'blockRelease');
    const retry = page.getByRole('button', { name: 'Retry unlock' });
    await retry.waitFor();
    assert.ok(await page.isDisabled('#customer'));
    assert.equal(await page.evaluate(() => window.saves), 1);
    await page.evaluate(() => { window.allowRelease = true; });
    await retry.click();
    await ready(page);
    await retry.waitFor({ state: 'detached' });
    await edit(page, '#customer', 'Another draft');
    await page.click('#restore');
    await text(page, 'Changes discarded');
    assert.equal(await page.inputValue('#customer'), 'Changed customer');
    assert.equal(await page.evaluate(() => window.saves), 1);
}

async function decisionFocusFailure(page) {
    await edit(page, '#customer', '');
    await page.click('#personalize');
    await page.locator('dialog#entry-prompt:modal').waitFor();
    await page.locator('#customer').evaluate(el => {
        window.failedFocus = 0;
        el.focus = () => {
            if (++window.failedFocus === 2) delete el.focus;
            throw new Error('Focus unavailable');
        };
    });
    await page.click('#stay');
    await page.waitForFunction(() => window.failedFocus === 1);
    await page.click('#save');
    await page.waitForFunction(() => window.failedFocus === 2);
    await text(page, 'Enter a customer.');
    await ready(page);
    await page.click('#restore');
    await text(page, 'Changes discarded');
    assert.equal(await page.inputValue('#customer'), 'Alpine Works');
}

async function incompleteNativeDate(page) {
    await page.click('#switch');
    const date = page.locator('#deliveryDate[type=date]:enabled');
    await date.press('Backspace');
    await date.press('Tab');
    assert.ok(await date.evaluate(el => el.validity.badInput));
    await page.click('#save');
    const notice = page.locator('[data-editor-unavailable]');
    await notice.filter({ hasText: /complete.*date/i }).waitFor();
    assert.ok(await date.evaluate(el => el.validity.badInput));
    await nav(page, 'Shipment');
    await page.click('#save-record');
    await page.locator('#entry-prompt').waitFor({ state: 'detached' });
    await notice.filter({ hasText: /complete.*date/i }).waitFor();
    assert.equal(await page.textContent('h1'), 'Sales order');
    assert.ok(await date.evaluate(el => el.validity.badInput));
    await edit(page, '#deliveryDate', '2026-12-24');
    await page.click('#save');
    await text(page, 'Record saved');
    assert.equal(await notice.count(), 0);
    await visit(page, 'Shipment');
    await visit(page, 'Sales order');
    assert.equal(await date.inputValue(), '2026-12-24');
}

// A failed focus request must leave both layout actions and the form circuit usable.
async function focusFailure(page) {
    await page.evaluate(() => {
        const original = HTMLElement.prototype.focus;
        window.focusFaults = [];
        HTMLElement.prototype.focus = function (...args) {
            const target = this.matches('.notice[role=status]') ? 'preview' : this.id;
            if (target === ['preview', 'personalize'][window.focusFaults.length]) {
                window.focusFaults.push(target);
                throw new Error('Focus unavailable');
            }
            return original.apply(this, args);
        };
    });
    await page.click('#personalize');
    await page.waitForFunction(() => window.focusFaults.length === 1);
    await finish(page, false);
    await page.waitForFunction(() => window.focusFaults.length === 2);
    await resize(page, 'customer', 70);
    await finish(page, true);
    await visit(page, 'Shipment');
    await visit(page, 'Sales order');
    await width(page, 'customer', 70);
}

async function ownerStartup(page) {
    for (const preview of [true, false]) {
        let release;
        const gate = new Promise(resolve => release = resolve);
        const script = url => url.pathname.endsWith('/SivasBusinessRegion.razor.js');
        await page.route(script, async route => { await gate; await route.continue(); }, { times: 1 });
        const requested = page.waitForRequest(request => script(new URL(request.url())));
        await page.reload({ waitUntil: 'domcontentloaded' });
        try {
            await requested;
            if (preview) {
                await page.click('summary');
                await page.fill('#import', '{"version":1,"components":{"customer":{"widthPercent":70}}}');
                await page.click('#preview');
            } else {
                await nav(page, 'Shipment');
            }
            await page.locator('[data-editor-unavailable]').waitFor();
            assert.equal(await page.locator('#entry-prompt, #save-layout').count(), 0);
            assert.equal(await page.textContent('h1'), 'Sales order');
        } finally { release(); }
        await ready(page);
        // Initialization alone cannot replay either refused request.
        await page.locator('#personalize:enabled').waitFor();
        await width(page, 'customer', 100);
        assert.equal(await page.textContent('h1'), 'Sales order');
        await page.click('#personalize');
        await page.locator('#cancel-layout').waitFor();
        assert.equal(await page.locator('[data-editor-unavailable]').count(), 0);
        await finish(page, false);
    }
    await visit(page, 'Shipment');
}

// Interrupt a single call before dispatch or after the real managed result.
async function gestureBridge(page) {
    await page.route(url => url.pathname.endsWith('/SelectionLayer.razor.js') && !url.search, route =>
        route.fulfill({ contentType: 'text/javascript', body: `
            import { connect as original } from './SelectionLayer.razor.js?actual';
            export function connect(element, receiver) {
                window.bridgeFaults = [];
                return original(element, {
                    async invokeMethodAsync(name, ...args) {
                        const fault = window.bridgeFaults[0];
                        if (fault?.name !== name) return receiver.invokeMethodAsync(name, ...args);
                        window.bridgeFaults.shift();
                        if (fault.hold) {
                            await new Promise(resolve => window.resumeGesture = resolve);
                            return receiver.invokeMethodAsync(name, ...args);
                        }
                        if (fault.after) await receiver.invokeMethodAsync(name, ...args);
                        throw new Error('Interrupted interaction');
                    }
                });
            }` }));
}

async function gestureRecovery(page) {
    await gestureBridge(page);
    await resize(page, 'customer', 75);
    const field = page.locator('[data-select-item=reference]');
    const retry = page.locator('[data-gesture-retry]');
    const fault = (name, after) => page.evaluate(f => window.bridgeFaults.push(f), { name, after });
    for (const name of ['BeginGesture', 'EndGesture', 'CancelGesture']) {
        for (const after of [false, true]) {
            await fault(name, after);
            if (name === 'CancelGesture') {
                const rect = await field.boundingBox();
                await page.mouse.move(rect.x + 15, rect.y + 10);
                await page.mouse.down();
                await page.mouse.move(rect.x + 30, rect.y + 10);
                await page.locator('.property-panel fieldset:disabled').waitFor();
                await page.keyboard.press('Escape');
                await page.mouse.up();
            } else {
                await field.press('Alt+ArrowRight');
            }
            await retry.waitFor();
            if (name === 'BeginGesture' && after) {
                await fault('CancelGesture', false);
                await retry.click();
                await page.waitForFunction(() => !window.bridgeFaults.length);
                assert.ok(await retry.isVisible());
            }
            await retry.click();
            await retry.waitFor({ state: 'hidden' });
            await page.click('[data-select-item=customer]');
            await page.locator('[data-field=customer] fieldset:enabled').waitFor();
            await width(page, 'customer', 75);
            await width(page, 'reference', name === 'CancelGesture' || name === 'EndGesture' && after ? 51 : 50);
        }
    }
    await field.press('Alt+ArrowRight');
    await width(page, 'reference', 52);
    await finish(page, true);
    assert.deepEqual(JSON.parse(await page.inputValue('#generated')).components,
        { customer: { widthPercent: 75 }, reference: { widthPercent: 52 } });
}

async function keyboardBurst(page) {
    await gestureBridge(page);
    await page.click('#personalize');
    const field = page.locator('[data-select-item=reference]');
    await field.click();
    await page.locator('[data-field=reference] fieldset:enabled').waitFor();
    const burst = async (direction, count, reverse = 0) => {
        await field.focus();
        await field.evaluate((el, [direction, count, reverse]) => {
            for (let i = 0; i < count + reverse; i++)
                el.dispatchEvent(new KeyboardEvent('keydown', {
                    altKey: true, key: (i < count) === direction ? 'ArrowRight' : 'ArrowLeft', bubbles: true
                }));
        }, [direction, count, reverse]);
    };
    // Hold the first submission while nine more real keystrokes arrive.
    await page.evaluate(() => window.bridgeFaults.push({ name: 'EndGesture', hold: true }));
    await field.press('Alt+ArrowRight');
    await page.waitForFunction(() => !!window.resumeGesture);
    for (let i = 0; i < 9; i++) await page.keyboard.press('Alt+ArrowRight');
    await page.evaluate(() => window.resumeGesture());
    await width(page, 'reference', 60);
    await page.locator('.property-panel fieldset:enabled').waitFor();
    await burst(true, 55, 2);
    await width(page, 'reference', 98);
    await page.locator('.property-panel fieldset:enabled').waitFor();
    await burst(false, 85);
    await width(page, 'reference', 25);
    await page.locator('.property-panel fieldset:enabled').waitFor();
    await page.evaluate(() => {
        window.resumeGesture = null;
        window.bridgeFaults.push({ name: 'EndGesture', hold: true });
    });
    await field.press('Alt+ArrowRight');
    await page.waitForFunction(() => !!window.resumeGesture);
    await burst(true, 4);
    await page.keyboard.press('Escape');
    await page.locator('.property-panel fieldset:enabled').waitFor();
    await page.evaluate(() => window.resumeGesture());
    await page.click('[data-select-item=customer]');
    await page.locator('[data-field=customer]').waitFor();
    await width(page, 'reference', 25);
    await width(page, 'customer', 100);
    await finish(page, false);
    await width(page, 'reference', 50);
}

async function keyboardReversal(page) {
    await gestureBridge(page);
    await page.click('#personalize');
    const field = page.locator('[data-select-item=reference]');
    await field.click();
    await page.locator('[data-field=reference] fieldset:enabled').waitFor();
    await page.evaluate(() => window.bridgeFaults.push(
        { name: 'BeginGesture', hold: true }, { name: 'EndGesture', hold: true }));
    await field.press('Alt+ArrowRight');
    await page.waitForFunction(() => !!window.resumeGesture);
    await page.keyboard.press('Alt+ArrowLeft');
    // The first two keys cancel each other before submission. The third belongs to the next batch.
    await page.evaluate(() => { window.resumeGesture(); window.resumeGesture = null; });
    await page.waitForFunction(() => !!window.resumeGesture);
    await page.keyboard.press('Alt+ArrowRight');
    await page.evaluate(() => window.resumeGesture());
    await width(page, 'reference', 51);
    assert.ok(await field.evaluate(el => document.activeElement === el));
    await finish(page, true);
    assert.equal(JSON.parse(await page.inputValue('#generated')).components.reference.widthPercent, 51);
}

// Delay interop at both sides of the batch boundary. Reversing by one
// point must start at the actual limit, even when the last step was partial.
async function fractionalResize(page) {
    await gestureBridge(page);
    const field = page.locator('[data-select-item=reference]');
    const examples = [
        [99.5, 'Right', 100, 99],
        [25.5, 'Left', 25, 26],
        // This valid decimal becomes 100 in a JavaScript Number. Preserve the digits end to end.
        ['99.99999999999999999999999999', 'Right', 100, 99]
    ];
    for (const [start, outward, limit, end] of examples) {
        const inward = outward === 'Right' ? 'Left' : 'Right';
        for (const hold of [null, 'BeginGesture', 'EndGesture']) {
            await resize(page, 'reference', start);
            await field.focus();
            if (hold) await page.evaluate(name => {
                window.resumeGesture = null;
                window.bridgeFaults.push({ name, hold: true });
            }, hold);
            await field.press('Alt+Arrow' + outward);
            if (hold) {
                await page.waitForFunction(() => !!window.resumeGesture);
                await page.keyboard.press('Alt+Arrow' + outward);
            } else {
                await width(page, 'reference', limit);
                await page.locator('.property-panel fieldset:enabled').waitFor();
            }
            await page.keyboard.press('Alt+Arrow' + inward);
            if (hold) await page.evaluate(() => window.resumeGesture());
            await width(page, 'reference', end);
            await page.locator('.property-panel fieldset:enabled').waitFor();
            await finish(page, true);
            const json = await page.inputValue('#generated');
            assert.equal(json.match(/"reference":\{"widthPercent":([\d.]+)/)?.[1], String(end));
        }
    }
}

async function displayNames(page) {
    for (const native of [false, true]) {
        if (native) {
            await page.click('#switch');
            await page.locator('#deliveryDate[type=date]:enabled').waitFor();
        }
        await page.click('#personalize');
        await page.getByRole('button', { name: 'Select Delivery date', exact: true }).waitFor();
        await page.getByRole('button', { name: 'Select Purchase order', exact: true }).click();
        await page.getByRole('heading', { name: 'Purchase order', exact: true }).waitFor();
        await page.locator('[data-default=group]').filter({ hasText: /^Order details$/ }).waitFor();
        const group = page.locator('[data-edit=group]');
        await group.selectOption({ label: 'Delivery' });
        await page.locator('[data-group=shipping] [data-item=reference]').waitFor();
        await page.locator('[data-effective=group]').filter({ hasText: /^Delivery$/ }).waitFor();
        assert.equal(await group.inputValue(), 'shipping');
        assert.equal(JSON.parse(await page.inputValue('#generated')).components.reference.container, 'shipping');
        await finish(page, false);
    }
    await visit(page, 'Receiving checklist');
    await page.click('#personalize');
    await page.getByRole('button', { name: 'Select Packaging intact', exact: true }).waitFor();
    await finish(page, false);
}

async function popupScope(page) {
    await page.click('#switch');
    await page.locator('input[type=date]:enabled').waitFor();
    assert.equal(await page.locator('[data-sivas-popup-guard]').count(), 0);
    // A failed guard must prevent editing a guarded form without blocking navigation.
    await page.route(url => url.pathname.endsWith('/SivasPopupGuard.razor.js'), route =>
        route.fulfill({ contentType: 'text/javascript', body: 'export function connect() { throw Error("offline"); }' }));
    await page.reload();
    await text(page, 'Retry');
    assert.equal(await page.locator('[data-sivas-business]').count(), 0);
    await visit(page, 'Receiving checklist');
    assert.equal(await page.locator('[data-sivas-popup-guard]').count(), 0);
    await page.click('#personalize');
    await finish(page, false);
}

async function popupImportRetry(page) {
    await checkPopupStartup(page, 'import');
    await ready(page);
    await calendarPreview(page);
}

async function popupConnectionRetry(page) {
    await checkPopupStartup(page, 'connect');
    await ready(page);
    await calendarPreview(page);
}

// A linked portal may already be under body and hidden when the lock starts.
// Exercise a style-only reveal and one that races the unlock in the same turn.
async function latePopup(page) {
    await page.evaluate(async () => {
        const { connect } = await import('./_content/Sivas.Personalization.PopupGuard/SivasPopupGuard.razor.js');
        const host = document.createElement('div');
        host.dataset.sivasPopupGuard = '';
        host.innerHTML = '<fieldset data-sivas-business><button aria-haspopup="dialog" aria-controls="late" aria-expanded="false"></button></fieldset>';
        const root = host.firstChild;
        const panel = document.createElement('button');
        panel.id = 'late';
        panel.role = 'dialog';
        panel.style.cssText = 'display:none;position:fixed;top:10px;left:10px;z-index:10000;padding:12px';
        panel.textContent = 'Late panel';
        document.body.append(host, panel);
        const guard = connect(host, 'late');
        window.latePopup = { guard, root, panel, clicks: 0, escapes: 0 };
        panel.onclick = () => window.latePopup.clicks++;
        panel.onkeydown = event => {
            if (event.key === 'Escape') window.latePopup.escapes++;
        };
    });
    for (const race of [false, true]) {
        await page.evaluate(() => window.latePopup.root.disabled = true);
        await page.waitForFunction(() => window.latePopup.panel.inert);
        const count = race ? 2 : 1;
        await page.evaluate(race => {
            const { panel, root } = window.latePopup;
            panel.style.display = 'block';
            if (race) {
                root.firstChild.setAttribute('aria-expanded', 'true');
                root.disabled = false;
                panel.click();
            }
        }, race);
        await page.waitForFunction(expected => window.latePopup.escapes === expected, count);
        if (!race) await page.evaluate(() => window.latePopup.root.disabled = false);
        const box = await page.locator('#late').boundingBox();
        await page.mouse.click(box.x + 5, box.y + 5);
        assert.deepEqual(await page.evaluate(() => {
            const { panel, guard } = window.latePopup;
            panel.click();
            return [panel.inert, window.latePopup.clicks, window.latePopup.escapes, guard.trySetEnabled(false)];
        }), [true, 0, count, false]);
        await page.evaluate(() => window.latePopup.panel.style.display = 'none');
        await page.waitForFunction(() => !window.latePopup.panel.inert);
    }
    await page.evaluate(() => {
        const { root, panel } = window.latePopup;
        root.firstChild.setAttribute('aria-expanded', 'false');
        panel.style.display = 'block';
    });
    await page.click('#late');
    assert.equal(await page.evaluate(() => window.latePopup.clicks), 1);
}

// No style, class or hidden mutation accompanies the last frame of this CSS animation.
async function animatedPopup(page, expansion = 'collapsed') {
    await page.evaluate(async expansion => {
        const { connect } = await import('./_content/Sivas.Personalization.PopupGuard/SivasPopupGuard.razor.js');
        const host = document.createElement('div');
        host.dataset.sivasPopupGuard = '';
        host.innerHTML = '<fieldset data-sivas-business><button aria-haspopup="dialog" aria-controls="closing" aria-expanded="true"></button></fieldset>';
        const panel = document.createElement('div');
        panel.id = 'closing';
        panel.role = 'dialog';
        if (expansion === 'absent') host.querySelector('button').removeAttribute('aria-expanded');
        panel.textContent = 'Closing';
        panel.style.cssText = 'position:fixed;top:10px;left:10px;z-index:10000;padding:12px';
        panel.addEventListener('click', () => window.animationFixture.clicks++);
        const style = document.createElement('style');
        style.textContent = '@keyframes dismiss { to { display: none; } }';
        document.body.append(host, panel, style);
        const guard = connect(host, 'animated');
        const root = host.firstChild;
        panel.addEventListener('keydown', event => {
            if (event.key !== 'Escape') return;
            if (expansion === 'collapsed' || expansion === 'reopen') root.firstChild.setAttribute('aria-expanded', 'false');
            else if (expansion === 'removed') root.firstChild.removeAttribute('aria-expanded');
            panel.style.animation = 'dismiss 120ms forwards paused';
            root.disabled = false;
        });
        window.animationFixture = { guard, panel, trigger: root.firstChild, clicks: 0 };
        root.disabled = true;
    }, expansion);
    await page.waitForFunction(() => {
        const { panel } = window.animationFixture;
        return panel.getAnimations()[0]?.playState === 'paused';
    });
    const box = await page.locator('#closing').boundingBox();
    await page.mouse.click(box.x + 5, box.y + 5);
    assert.deepEqual(await page.evaluate(() => {
        const { panel, clicks } = window.animationFixture;
        return [panel.inert, clicks];
    }), [true, 0]);
    assert.equal(await page.evaluate(() => window.animationFixture.guard.trySetEnabled(false)), false);
    if (expansion === 'reopen') {
        await page.evaluate(() => window.animationFixture.trigger.setAttribute('aria-expanded', 'true'));
        await page.waitForFunction(() => !window.animationFixture.panel.inert);
        await page.locator('#closing').click();
        assert.equal(await page.evaluate(() => window.animationFixture.clicks), 1);
        return;
    }
    await page.evaluate(() => window.animationFixture.panel.getAnimations()[0].play());
    await page.waitForFunction(() => {
        const { panel } = window.animationFixture;
        return !panel.getClientRects().length && !panel.inert;
    });
    assert.equal(await page.evaluate(() => window.animationFixture.guard.trySetEnabled(false)), true);
}

async function popupNoExpansion(page) { await animatedPopup(page, 'absent'); }
async function popupReopened(page) { await animatedPopup(page, 'reopen'); }
async function popupRemovedExpansion(page) { await animatedPopup(page, 'removed'); }

const cases = [focusFailure, ownerStartup, inputDuringAcquisition, gestureRecovery, keyboardBurst, keyboardReversal, fractionalResize,
    displayNames, popupScope, popupImportRetry, popupConnectionRetry, latePopup, animatedPopup,
    popupNoExpansion, popupRemovedExpansion, popupReopened,
    dirtyNavigation, adapterReplay, layoutTransfer, checklistIsolation, shipmentDelivery,
    shipmentNavigation, shipmentDraftPolicy, receivingMinimum, browserDirtyStatus, retainedBrowserInput, decisionFocus,
    dateMinimum, calendarOwnership, calendarLock, calendarPreview, calendarKeyboardFocus, calendarDelivery, shipmentDuringSave,
    calendarDuringAcquisition, calendarClearDuringAcquisition, modalDecision, brokenCalendarLink,
    shipmentDuringRelease, shipmentReleasePolicy, shipmentSnapshot, manualUnlock,
    acquireFailure, releaseFailure, decisionFocusFailure, incompleteNativeDate];
async function run() {
    const names = process.argv.slice(2);
    const selected = cases.filter(test => !names.length || names.includes(test.name));
    assert.ok(selected.length && (!names.length || names.length === selected.length));
    const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH, headless: true });
    let passed = 0;
    try {
        for (const test of selected) {
            const page = await browser.newPage();
            page.setDefaultTimeout(7500);
            const errors = [];
            page.on('pageerror', e => errors.push(e.name));
            page.on('console', m => { if (m.type() === 'error') errors.push('Browser console error'); });
            try {
                await page.goto(host.href);
                await ready(page);
                await test(page);
                assert.deepEqual(errors, []);
                console.log('Passed', test.name);
                passed++;
            } catch (error) {
                console.error('FAIL', test.name, error.message.split('\n')[0],
                    error.stack.split('\n').find(line => line.includes('browser.cjs')));
                process.exitCode = 1;
            } finally { await page.close(); }
        }
        console.log('Passed:', passed, 'Failed:', selected.length - passed);
    } finally { await browser.close(); }
}

run();
