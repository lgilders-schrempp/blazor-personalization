// Run against the local standalone configurator host using an existing Playwright installation.
const assert = require('node:assert/strict');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const url = new URL(process.env.CONFIGURATOR_URL || process.env.STANDALONE_URL || 'http://127.0.0.1:5187');
if (!['localhost', '127.0.0.1', '[::1]'].includes(url.hostname))
    throw new Error('Use a loopback standalone configurator host.');

const audit = require('./audit.cjs');
const modeChecks = require('./mode.cjs');
const panelChecks = require('./panel.cjs');
const exportChecks = require('./export.cjs');
const resizeChecks = require('./resize.cjs');
const reorderChecks = require('./reorder.cjs');
const moveChecks = require('./move.cjs');
const mixedChecks = require('./mixed.cjs');
const gestures = require('./gestures.cjs');
const configurator = require('./configurator.cjs');
const configuratorAudit = require('./configurator-audit.cjs');
const ordering = require('./order.cjs');
const layoutChecks = require('./layout.cjs');
const registrationChecks = [...audit.registrationChecks, ...ordering.registrationChecks, ...layoutChecks];

const layouts = ['Default', 'Resized', 'Reordered', 'Relocated', 'Combined', 'Invalid', 'Outdated'];
const initial = 'customerName quantity deliveryDate reference | carrier tracking | costCenter';
const expected = [
    [initial, ''],
    [initial, 'ResizeDenied'],
    ['customerName reference quantity deliveryDate | carrier tracking | costCenter', ''],
    ['customerName deliveryDate reference | carrier tracking quantity | costCenter', 'MoveDenied'],
    ['deliveryDate carrier customerName reference | quantity tracking | costCenter', ''],
    ['customerName deliveryDate quantity reference | carrier tracking | costCenter',
        'WidthOutOfRange UnknownDestination DifferentSection OrderConflict ReorderDenied'],
    [initial, 'UnknownComponent UnknownDestination WidthOutOfRange']
];

async function exercise(browser, vendor, scenario) {
    const page = await browser.newPage({ viewport: { width: 1440, height: 940 } });
    page.setDefaultTimeout(6000);
    const errors = [];
    page.on('pageerror', error => errors.push(error.name));
    page.on('console', message => { if (message.type() === 'error') errors.push('Browser console error'); });
    const read = id => page.locator('#' + id).innerText();
    const click = id => page.locator('#' + id).click();
    const wait = (id, value) => page.waitForFunction(([id, value]) =>
        document.getElementById(id)?.innerText === value, [id, String(value)]);
    const order = () => page.locator('form [data-group]').evaluateAll(groups => groups.map(group =>
        [...group.querySelectorAll('[data-item]')].map(item => item.dataset.item).join(' ')).join(' | '));
    const focus = () => page.evaluate(() => document.activeElement?.id);
    const codes = () => page.locator('.issues li').evaluateAll(nodes => nodes.map(n => n.dataset.code).join(' '));
    const quantity = page.locator('#quantity');
    const carrier = page.locator('#carrier');
    const messages = page.locator('form .validation-message');

    async function apply(name, keyboard = false) {
        const previous = await read('active');
        const before = Number(await read('resolutions'));
        if (keyboard) await page.keyboard.press('Alt+' + (layouts.indexOf(name) + 1));
        else await page.locator('[data-dataset="' + name + '"]').click();
        await wait('active', name);
        await wait('mode', 'Preview');
        const count = before + Number(previous !== name);
        await wait('resolutions', count);
        await wait('notifications', count + ' / ' + count);
        assert.equal(await page.locator('.inspector').getAttribute('data-ready'), String(count));
    }

    async function width(id, expectedPercent) {
        const actual = await page.locator('#' + id).evaluate(input => {
            const item = input.closest('[data-item]');
            return item.getBoundingClientRect().width * 100 / item.parentElement.getBoundingClientRect().width;
        });
        assert.ok(Math.abs(actual - expectedPercent) < 0.1, id + ' width ' + actual + ', expected ' + expectedPercent);
    }

    const controls = () => page.getByText('Fixture controls', { exact: true }).click();
    const group = (id, target) => page.waitForFunction(([id, target]) =>
        document.getElementById(id)?.closest('[data-group]')?.dataset.group === target, [id, target]);

    try {
        if (gestures.checks.includes(scenario)) await gestures.observe(page);
        if (ordering.editorChecks.includes(scenario) || ordering.registrationChecks.includes(scenario) ||
            Object.values(configurator).includes(scenario) || configuratorAudit.includes(scenario))
            await ordering.observeReads(page);
        if (vendor === null) {
            await page.goto(new URL('/registration-checks', url).href);
            await page.locator('#a').waitFor();
        } else {
            await page.goto(url.href);
            await wait('resolutions', 1);
            await carrier.waitFor();
            if (vendor) {
                await click('vendor');
                await page.locator('#carrier.rz-textbox').waitFor();
            }
            assert.equal(await carrier.inputValue(), 'Nord Cargo');
        }
        await scenario({ page, vendor, read, click, wait, order, focus, codes, quantity, carrier, messages,
            apply, width, controls, group });
        assert.deepEqual(errors, []);
        console.log('PASS', vendor === null ? 'Registration' : vendor ? 'Radzen' : 'Native', scenario.name);
    } catch (error) {
        if (page.isClosed()) throw error;
        const details = vendor === null
            ? await page.locator('#iteration, #count, #diagnostics, #trace').allInnerTexts()
            : [await page.locator('.metrics dd').allInnerTexts(), await order()];
        console.error('FAIL', vendor === null ? 'Registration' : vendor ? 'Radzen' : 'Native', scenario.name, details);
        throw error;
    } finally {
        await page.close();
    }
}

async function Registration({ page, click, wait, read, order, controls, apply, quantity }) {
    assert.equal(await order(), initial);
    await controls();
    for (const [id, count, fields, prefix] of [
        ['reverse', 2, 7, 'quantity customerName deliveryDate reference'],
        ['compact', 3, 6, 'quantity customerName deliveryDate'],
        ['compact', 4, 7, 'quantity customerName deliveryDate reference'],
        ['reverse', 5, 7, 'customerName quantity deliveryDate reference']
    ]) {
        await click(id);
        await wait('notifications', count + ' / ' + count);
        assert.equal(await read('declarations'), String(count));
        assert.equal(await read('resolutions'), String(count));
        assert.equal(await read('registered'), String(fields));
        assert.equal((await order()).split(' | ')[0], prefix);
    }
    await apply('Outdated');
    assert.equal(await page.locator('[data-owner=screen]').count(), 1);
    await click('reapply');
    await click('readonly');
    await page.waitForFunction(() => document.querySelector('#quantity')?.readOnly);
    assert.ok(!await quantity.isEditable() && !await page.locator('#carrier').isEditable());
    assert.equal(await read('declarations'), '5');
    assert.equal(await read('resolutions'), '6');
    assert.equal(await read('notifications'), '6 / 6');
    await click('save-layout');
    await wait('mode', 'Editing');
    await page.getByText('Isolated section', { exact: true }).click();
    const button = await page.locator('#local-toggle').elementHandle();
    await click('local-toggle');
    await page.locator('#local-note').waitFor({ state: 'detached' });
    await click('local-toggle');
    await page.locator('#local-note').waitFor();
    assert.ok(await button.evaluate(el => el.isConnected));
    assert.equal(await read('resolutions'), '6');
}

async function DatasetSequence({ page, read, click, wait, order, codes, width, controls, apply }) {
    for (const i of [0, 1, 2, 3, 4, 5, 6, 5, 4, 3, 2, 1, 0]) {
        await apply(layouts[i]);
        assert.equal(await order(), expected[i][0]);
        assert.equal(await codes(), expected[i][1]);
        assert.equal(await page.locator('form [data-item] input').count(), 7);
        assert.equal(await read('declarations'), '1');
        assert.equal(await read('changes'), '0 / 0');
        await width('quantity', [75, 100, 75, 50, 40, 35, 50][i]);
        await width('carrier', i === 1 ? 40 : 50);
        if (i === 1) await width('customerName', 25);
        assert.ok(await page.locator('form [data-item]').evaluateAll(items => items.every(item => {
            const field = item.querySelector('input');
            return item.querySelector('label')?.control === field && item.scrollWidth <= item.clientWidth + 1;
        })));
    }
    await controls();
    for (const [id, error] of [['unreadable', 'InvalidDocument'], ['unsupported', 'UnsupportedVersion']]) {
        await click(id);
        await page.locator('[data-code="' + error + '"]').waitFor();
        assert.equal(await order(), initial);
        assert.equal(await codes(), error);
        await apply('Combined');
    }
    await click('reset');
    await wait('active', 'Default');
    assert.equal(await order(), initial);
    await page.setViewportSize({ width: 390, height: 844 });
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
}

async function KeyboardOrder({ page, apply, order, focus, controls, click }) {
    const ref = await page.locator('#reference').elementHandle();
    await page.focus('#reference');
    await apply('Reordered', true);
    assert.ok(await ref.evaluate(el => el.isConnected));
    assert.ok(await page.locator('#reference').isDisabled());
    await click('save-layout');
    await page.waitForFunction(() => !document.querySelector('.business').inert);
    await page.focus('#customerName');
    await page.keyboard.press('Tab');
    assert.equal(await focus(), 'reference');
    await page.keyboard.press('Shift+Tab');
    assert.equal(await focus(), 'customerName');
    await controls();
    await click('hide-customer');
    await page.locator('#customerName').waitFor({ state: 'detached' });
    assert.equal(await order(), 'reference quantity deliveryDate | carrier tracking | costCenter');
    assert.equal(await page.locator('[data-item=reference]').getAttribute('data-order'), '2');
    await click('hide-customer');
    await page.locator('#customerName').waitFor();
    assert.equal(await order(), expected[2][0]);
}

async function Restrictions({ page, controls, click, apply, group, width, codes, wait, order }) {
    await controls();
    await apply('Relocated');
    await click('deny');
    await group('quantity', 'details');
    assert.ok((await codes()).includes('ReceiveDenied'));
    await click('deny');
    await group('quantity', 'shipping');
    for (const [rule, diagnostic] of [['no-resize', 'DefaultDoesNotFit'], ['disjoint', 'IncompatibleBounds'],
        ['no-target', 'DestinationDenied']]) {
        await page.selectOption('#rule', rule);
        await page.locator('[data-code="' + diagnostic + '"]').waitFor();
        await group('quantity', 'details');
        await width('quantity', 75);
    }
    const declarations = Number(await page.locator('#declarations').innerText());
    await page.selectOption('#rule', 'no-order');
    await wait('declarations', declarations + 1);
    await apply('Combined');
    await group('quantity', 'shipping');
    assert.equal(await codes(), 'ReorderDenied');
    assert.ok((await order()).includes('| quantity tracking |'));
    await page.selectOption('#rule', '');
    await click('width-only');
    await wait('active', 'Width only');
    await group('quantity', 'details');
    await width('quantity', 40);
    await click('parent');
    await group('quantity', 'shipping');
    await width('quantity', 40);
}

async function invalidQuantity({ page, quantity, messages, read }) {
    await quantity.fill('1.5');
    await page.keyboard.press('Tab');
    await messages.waitFor();
    assert.equal(await quantity.inputValue(), '1.5');
    assert.equal(await read('model-quantity'), '7');
    assert.equal(await quantity.getAttribute('aria-invalid'), 'true');
    const error = await messages.innerText();
    assert.ok(error.length > 0);
    await quantity.focus();
    return error;
}

async function AutomaticWidthBounds({ page, controls, click, wait, read, apply, group, width }) {
    await controls();
    await apply('Relocated');
    const before = Number(await read('declarations'));
    await page.selectOption('#rule', 'guarantee');
    await wait('declarations', before + 1);
    await group('quantity', 'shipping');
    const item = page.locator('[data-item=quantity]');
    assert.equal(await item.getAttribute('data-width'), null);

    // Check the actual box in a narrow group, and after leaving preview on mobile.
    await page.setViewportSize({ width: 1024, height: 940 });
    await width('quantity', 45);
    await click('save-layout');
    await wait('mode', 'Editing');
    await page.setViewportSize({ width: 390, height: 840 });
    await width('quantity', 45);

    // A wide container makes the editor's intrinsic width smaller than the minimum.
    await item.evaluate(el => el.parentElement.style.width = '1000px');
    await width('quantity', 25);
    await item.evaluate(el => el.parentElement.style.removeProperty('width'));
    await page.setViewportSize({ width: 1440, height: 940 });
    const automatic = await item.evaluate(el =>
        el.getBoundingClientRect().width * 100 / el.parentElement.getBoundingClientRect().width);
    assert.ok(automatic > 25 && automatic < 45, 'Keep the intrinsic size when it fits');
    await apply('Combined');
    await width('quantity', 40);
    await click('cancel-layout');
    await wait('mode', 'Editing');
    await width('quantity', automatic);
}

async function WidthAndSlotAudit({ page, controls, click, wait, read, apply, group, width, codes, order }) {
    await controls();
    const rule = async name => {
        const before = Number(await read('declarations'));
        await page.selectOption('#rule', name);
        await wait('declarations', before + 1);
    };
    await apply('Combined');
    for (const [mode, parent, percent, warning] of [
        ['no-resize', 'details', 40, 'DefaultDoesNotFit'],
        ['veto-45', 'shipping', 45, 'ResizeDenied'],
        ['allow-45', 'shipping', 40, ''],
        ['', 'shipping', 40, '']
    ]) {
        await rule(mode);
        await group('quantity', parent);
        await width('quantity', percent);
        assert.equal(await codes(), warning);
    }
    await apply('Relocated');
    await rule('automatic');
    await group('quantity', 'details');
    assert.ok((await codes()).includes('AutomaticWidthUncertain'));
    await rule('guarantee');
    await group('quantity', 'shipping');
    assert.equal(await page.locator('[data-item=quantity]').getAttribute('data-width'), null);
    await rule('no-order');
    await apply('Reordered');
    assert.equal(await order(), initial);
    assert.equal(await codes(), 'FixedSlot');
    await click('first');
    await wait('active', 'Reference first');
    assert.equal(await order(), 'reference quantity customerName deliveryDate | carrier tracking | costCenter');
    await click('arrive');
    await wait('active', 'Move first');
    assert.equal(await order(), expected[3][0]);
    assert.equal(await codes(), 'ReorderDenied');
}

async function SessionReplacement({ page, wait, read, quantity, carrier, click, messages }) {
    await quantity.fill('1.5');
    await page.keyboard.press('Tab');
    await messages.waitFor();
    await click('next-record');
    await wait('mode', 'Unsaved changes');
    await click('discard');
    await wait('model-quantity', 9);
    await wait('mounts', 1);
    assert.equal(await quantity.inputValue(), '9');
    assert.equal(await messages.count(), 0);
    assert.equal(await carrier.inputValue(), 'Carrier 2');
    // Rapid repeat requests cannot bypass a clean check or revive the previous binding.
    await page.locator('#next-record').evaluate(button => {
        for (let i = 0; i < 5; i++) button.click();
    });
    await page.waitForFunction(() => Number(document.getElementById('model-quantity').innerText) > 9);
    await page.waitForFunction(() => !document.querySelector('.business').inert && !!document.querySelector('#carrier'));
    const record = await page.locator('.inspector').getAttribute('data-record');
    assert.equal(await quantity.inputValue(), String(7 + Number(record)));
    assert.equal(await carrier.inputValue(), 'Carrier ' + record);
    await carrier.fill('Final carrier');
    await page.keyboard.press('Tab');
    await wait('model-carrier', 'Final carrier');
    assert.equal(await read('changes'), '0 / 1');
}

async function NoLayoutChange(ctx) {
    const { quantity, page, carrier, vendor, read, wait, click, messages } = ctx;
    await invalidQuantity(ctx);
    await click('submit');
    await wait('submits', '0 / 1');
    await quantity.fill('12');
    await page.keyboard.press('Tab');
    await wait('model-quantity', 12);
    await carrier.fill('Draft freight');
    await page.keyboard.press('Tab');
    await wait('model-carrier', 'Draft freight');
    await click('submit');
    await wait('submits', '1 / 1');
    assert.equal(await read('changes'), '1 / 1');
    if (vendor) assert.equal(await read('vendor-changes'), '1');
    assert.equal(await read('resolutions'), '1');
    assert.equal(await read('mounts'), '1');
    assert.equal(await messages.count(), 0);
}

// A named scenario can be run on its own while investigating a regression.
async function main() {
    const scenarios = [Registration, DatasetSequence, KeyboardOrder, Restrictions,
        NoLayoutChange, SessionReplacement, WidthAndSlotAudit, AutomaticWidthBounds,
        ...modeChecks, ...Object.values(configurator), ...configuratorAudit, ...panelChecks, ...exportChecks,
        ...resizeChecks, ...reorderChecks, ...moveChecks, ...mixedChecks, ...gestures.checks, ...gestures.recoveryChecks,
        ...audit.editorChecks, ...ordering.editorChecks, ...registrationChecks];
    const names = process.argv.slice(2);
    const selected = scenarios.filter(test => !names.length || names.includes(test.name));
    assert.ok(selected.length && (!names.length || selected.length === names.length), 'Unknown browser check');
    const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH, headless: true });
    try {
        console.log('Chromium', browser.version());
        let passed = 0, failed = 0;
        for (const vendor of [null, false, true]) {
            for (const scenario of selected) {
                if (registrationChecks.includes(scenario) !== (vendor === null)) continue;
                try {
                    await exercise(browser, vendor, scenario);
                    passed++;
                } catch (error) {
                    if (!browser.isConnected()) throw error;
                    failed++;
                    console.error(error.stack?.split('\n').slice(0, 9).join('\n') || error.message);
                }
            }
        }
        console.log('Passed:', passed, 'Failed:', failed);
        if (failed) process.exitCode = 1;
    } finally {
        await browser.close();
    }
}

main().catch(error => {
    console.error(error);
    process.exitCode = 1;
});
