// End-to-end contracts for the one reference host. Use the same Chrome setup as the isolated fixtures.
const assert = require('node:assert/strict');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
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
    await page.click('#save-record');
    await page.click('[data-select-item=note]');
    await page.selectOption('[data-edit=group]', 'checks');
    await page.locator('[data-group=checks] [data-item=note]').waitFor();
    await finish(page, true);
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

async function shipmentDelivery(page) {
    await visit(page, 'Shipment');
    assert.equal(await page.locator('#personalize').count(), 0);
    const pickup = group => page.locator('[data-group=' + group + '] [data-item=pickup]');
    for (const save of [false, true]) {
        await edit(page, '#tracking', 'New tracking');
        await page.click('#dispatch');
        await page.locator('#deferred').waitFor();
        assert.equal(await pickup('dispatch').getAttribute('data-width'), '50');
        await page.click(save ? '#save' : '#restore');
        await pickup('route').waitFor();
        await ready(page);
        assert.equal(await page.inputValue('#tracking'), save ? 'New tracking' : 'NC-39015');
        assert.equal(await pickup('route').getAttribute('data-width'), '100');
        await visit(page, 'Sales order');
        await visit(page, 'Shipment');
        await pickup('route').waitFor();
        await page.click('#standard');
        await pickup('dispatch').waitFor();
        await ready(page);
    }
}

// The same deferred update must survive a keyed screen replacement inside the prompt.
async function shipmentNavigation(page) {
    await visit(page, 'Shipment');
    for (const decision of ['discard', 'save-record']) {
        await edit(page, '#tracking', 'Local edit');
        await page.click('#dispatch');
        await page.locator('#deferred').waitFor();
        await nav(page, 'Sales order');
        await page.click('#stay');
        assert.equal(await page.inputValue('#tracking'), 'Local edit');
        await page.locator('#deferred').waitFor();
        await nav(page, 'Sales order');
        await page.click('#' + decision);
        await page.locator('#customer:enabled').waitFor();
        await visit(page, 'Shipment');
        await page.locator('[data-group=route] [data-item=pickup][data-width="100"]').waitFor();
        assert.equal(await page.inputValue('#tracking'), decision === 'discard' ? 'NC-39015' : 'Local edit');
        assert.equal(await page.locator('#deferred').count(), 0);
        await page.click('#standard');
        await page.locator('[data-group=dispatch] [data-item=pickup]').waitFor();
        await ready(page);
    }
    await edit(page, '#tracking', 'Replaced request');
    await page.click('#dispatch');
    await page.locator('#deferred').waitFor();
    await page.click('#standard');
    await nav(page, 'Sales order');
    await page.click('#discard');
    await page.locator('#customer:enabled').waitFor();
    await visit(page, 'Shipment');
    assert.equal(await page.locator('[data-group=dispatch] [data-item=pickup]').getAttribute('data-width'), '50');
}

async function receivingMinimum(page) {
    await visit(page, 'Receiving checklist');
    await page.click('#personalize');
    await page.click('[data-select-item=inspector]');
    await edit(page, '[data-edit=width]', '1');
    await page.locator('[role=alert]').waitFor();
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
    await page.locator('[role=alert]').waitFor();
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

const cases = [dirtyNavigation, adapterReplay, layoutTransfer, checklistIsolation, shipmentDelivery,
    shipmentNavigation, receivingMinimum, browserDirtyStatus, retainedBrowserInput, decisionFocus,
    dateMinimum, calendarOwnership, calendarLock];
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
