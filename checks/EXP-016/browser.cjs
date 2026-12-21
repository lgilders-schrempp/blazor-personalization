const assert = require('node:assert/strict');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const native = new URL(process.env.EXP_URL || 'http://127.0.0.1:5325');
const configured = new URL(process.env.CONFIGURED_URL || 'http://127.0.0.1:5326');
const exchange = new URL(process.env.EXCHANGE_URL || 'http://127.0.0.1:5327');
const combined = new URL(process.env.COMBINED_URL || 'http://127.0.0.1:5328');
for (const url of [native, configured, exchange, combined])
    assert.ok(['localhost', '127.0.0.1', '[::1]'].includes(url.hostname));

const cases = [];
const test = (name, url, fn) => cases.push({ name, url, fn });
const item = id => '[data-sivas-item][data-item="' + id + '"]';
const initial = 'Northwind · 2026-12-21';
const changed = 'Fjord Ltd · 2026-12-23';
const moved = '[data-group=shipping] ' + item('deliveryDate') + '[data-width="40"]';
const expected = { version: 1, components: { deliveryDate: { container: 'shipping', widthPercent: 40 } } };

function form(page, prefix = 'first') {
    const root = '#' + prefix + '-order';
    const field = selector => page.locator(root).locator(selector);
    const click = selector => field(selector).click();
    const id = name => '#' + prefix + '-' + name;
    const wait = (selector, value) => page.waitForFunction(([selector, value]) =>
        document.querySelector(selector)?.textContent.trim() === value, [root + ' ' + selector, String(value)]);
    const count = (name, value) => wait('[data-' + name + ']', value);
    const text = field(id('customer'));
    const date = field(id('deliveryDate'));
    const input = date;
    const ready = async () => {
        await field('[data-sivas-content]:not([disabled]):not([inert])').waitFor();
        await field(id('customer') + ':enabled').waitFor();
        await field(id('deliveryDate') + ':enabled').waitFor();
    };
    async function edit(which, value) {
        const input = which === 'text' ? text : date;
        await input.fill(value);
        await input.press('Tab');
    }
    const preview = async () => {
        await click(id('personalize'));
        await field('[data-select-item=deliveryDate]').waitFor();
    };
    async function apply(json) {
        await field('[data-import]').fill(json);
        await click('[data-apply]');
        await field(moved).waitFor();
        await ready();
    }
    async function values(customer, deliveryDate) {
        await count('customer', customer);
        await count('date', deliveryDate);
        assert.equal(await text.inputValue(), customer);
        assert.equal(await date.inputValue(), deliveryDate);
    }
    return { field, click, id, wait, count, text, date, input, ready, edit, preview, apply, values };
}

async function verifyFields(f) {
    for (const name of ['customer', 'deliveryDate']) {
        const container = f.field(item(name));
        assert.equal(await container.count(), 1);
        assert.equal(await container.getAttribute('data-width'), '50');
        assert.equal(await container.locator(f.id(name)).count(), 1);
        assert.equal(await container.locator('label').evaluate(el => '#' + el.control.id), f.id(name));
    }
}

// Pause the application's actual bind-after callback. No test hooks are
// needed on the adapter or on the Layer 2 browser guard.
async function pending(f, which, tools) {
    const date = which === 'date';
    const finish = date ? '[data-finish-date]' : '[data-finish-text]';
    await f.click('[data-pause]');
    await f.edit(which, date ? '2026-12-23' : 'Fjord Ltd');
    await f.field(finish + ':enabled').waitFor();
    await f.count('changes', 1);
    await f.click('[data-submit]');
    await f.field('[data-input-blocked]').waitFor();
    await f.count('attempts', 0);
    await f.click('[data-receive]');
    await f.field(f.id('deferred')).waitFor();
    if (tools) {
        await f.click(f.id('personalize'));
        await f.field('[data-input-blocked]').waitFor({ state: 'detached' });
        await f.click(f.id('save-record'));
        await f.field('[data-input-blocked]').waitFor();
        assert.equal(await f.field('[data-select-item]').count(), 0);
    }
    await f.count('saved', initial);
    await f.count('completed', 0);
    await f.count('attempts', 0);
    await f.field(item('deliveryDate') + '[data-width="50"]').waitFor();
    await f.click(finish);
    await f.count('completed', 1);
    if (tools) {
        await f.click(f.id('stay'));
        await f.field(f.id('entry-prompt')).waitFor({ state: 'detached' });
    }
    await f.ready();
    await f.count('attempts', 0);
    await f.click('[data-submit]');
    await f.count('saves', 1);
    await f.count('saved', date ? 'Northwind · 2026-12-23' : 'Fjord Ltd · 2026-12-21');
    await f.field(item('deliveryDate') + '[data-width="40"]').waitFor();
    await f.count('attempts', 1);
    await f.count('writes', 0);
    await f.count('changes', 1);
}

async function saveLayout(f) {
    await f.preview();
    await f.click('[data-select-item=deliveryDate]');
    await f.field('[data-edit=width]').fill('40');
    await f.field('[data-edit=width]').press('Enter');
    await f.field(item('deliveryDate') + '[data-width="40"]').waitFor();
    await f.field('[data-edit=group]').selectOption('shipping');
    await f.field(moved).waitFor();
    assert.ok(await f.date.isDisabled());
    await f.click(f.id('save-layout'));
    await f.count('writes', 1);
    await f.ready();
    const json = await f.field('[data-json]').textContent();
    assert.deepEqual(JSON.parse(json), expected);
    await f.count('changes', 0);
    await f.count('saves', 0);
    return json;
}

for (const [mode, plain, tools] of [
    ['manual', new URL('/manual', native), new URL('/manual', configured)],
    ['native', native, configured],
    ['radzen', new URL('/radzen', exchange), new URL('/radzen', combined)],
    ['mixed', new URL('/mixed', exchange), new URL('/mixed', combined)]
]) {
    for (const [target, url, hasTools] of [['plain', plain, false], ['configured', tools, true]]) {
        const name = mode + '-' + target;
        test(name + '-binding', url, async (page, f) => {
            await verifyFields(f);
            await f.values('Northwind', '2026-12-21');
            await f.edit('text', 'Fjord Ltd');
            await f.count('completed', 1);
            await f.edit('date', '2026-12-23');
            await f.count('completed', 2);
            await f.values('Fjord Ltd', '2026-12-23');
            await f.click('[data-submit]');
            await f.count('saved', changed);
            await f.count('saves', 1);
            await f.count('changes', 2);
            await f.count('writes', 0);
            if (hasTools) {
                await f.preview();
                await f.click(f.id('cancel-layout'));
                await f.ready();
            } else assert.equal(await f.field(f.id('personalize')).count(), 0);
            const assets = await page.evaluate(() => performance.getEntriesByType('resource')
                .map(e => new URL(e.name).pathname));
            assert.equal(assets.some(p => p.includes('Personalization.Configurator')), hasTools);
            assert.equal(assets.some(p => /Radzen|DateInput/.test(p)), mode === 'radzen' || mode === 'mixed');
            assert.ok(!assets.some(p => /PopupGuard|Personalization\.Native.*\.js/.test(p)));
        });

        for (const which of ['text', 'date'])
            test(name + '-pending-' + which, url, (page, f) => pending(f, which, hasTools));

        test(name + '-validation', url, async (page, f) => {
            await f.edit('text', '');
            await f.click('[data-submit]');
            const error = f.field(item('customer') + ' .validation-message');
            await error.waitFor();
            assert.equal(await error.count(), 1);
            assert.equal(await error.textContent(), 'Enter a customer.');
            await f.count('saves', 0);
            await f.count('saved', initial);
            // Field validation can appear before the rejected submit unlocks.
            await f.count('attempts', 1);
            await f.ready();
            await f.edit('text', 'Corrected');
            await error.waitFor({ state: 'detached' });
            await f.click('[data-submit]');
            await f.count('saves', 1);
            await f.count('saved', 'Corrected · 2026-12-21');
            await f.count('changes', 2);
            await f.count('attempts', 2);
        });
    }

    test(mode + '-layout', tools, async (page, f) => {
        await saveLayout(f);
        await f.preview();
        await f.click('[data-select-item=deliveryDate]');
        await f.field('[data-edit=group]').selectOption('details');
        await f.field('[data-group=details] ' + item('deliveryDate')).waitFor();
        await f.click(f.id('cancel-layout'));
        await f.field(moved).waitFor();
        await f.ready();
        await f.count('writes', 1);
        await f.values('Northwind', '2026-12-21');
        await f.edit('date', '2026-12-23');
        await f.click('[data-submit]');
        await f.count('saved', 'Northwind · 2026-12-23');
    });
}

// Prove exchange with actual exports from separate hosts. An incoming
// document must never count as a local write or carry editor metadata.
const destinations = [
    ['native-to-radzen', configured, new URL('/radzen', exchange), new URL('/radzen', combined)],
    ['radzen-to-native', new URL('/radzen', combined), native, configured],
    ['mixed-to-native', new URL('/mixed', combined), native, configured],
    ['native-to-mixed', configured, new URL('/mixed', exchange), new URL('/mixed', combined)]
];
for (const [name, source, plain, editable] of destinations) {
    test(name, source, async (page, f) => {
        const json = await saveLayout(f);
        for (const url of [plain, editable]) {
            await page.goto(url.href);
            await f.ready();
            await f.apply(json);
            await f.count('writes', 0);
            await f.count('changes', 0);
            await f.values('Northwind', '2026-12-21');
            await f.field(moved + ' label[for="first-deliveryDate"]').waitFor();
            assert.equal(await f.field(item('deliveryDate')).count(), 1);
            if (url === plain) {
                assert.equal(await f.field('#first-personalize').count(), 0);
                await f.edit('date', '2026-12-23');
                await f.click('[data-submit]');
                await f.count('saved', 'Northwind · 2026-12-23');
                await f.count('writes', 0);
                continue;
            }

            // Edit a different item on the receiving implementation.
            await f.preview();
            await f.click('[data-select-item=customer]');
            await f.field('[data-edit=width]').fill('35');
            await f.field('[data-edit=width]').press('Enter');
            await f.field(item('customer') + '[data-width="35"]').waitFor();
            await f.click('#first-save-layout');
            await f.count('writes', 1);
            await f.ready();
            const updated = await f.field('[data-json]').textContent();
            assert.deepEqual(JSON.parse(updated), {
                version: 1, components: { ...expected.components, customer: { widthPercent: 35 } }
            });
            await page.goto(source.href);
            await f.ready();
            await f.apply(updated);
            await f.field(item('customer') + '[data-width="35"]').waitFor();
            await f.count('writes', 0);
        }
    });
}

for (const [name, url] of [['plain', exchange], ['configured', combined]]) {
    test(name + '-reopen', url, async (page, f) => {
        if (url === combined) await saveLayout(f);
        else await f.apply(JSON.stringify(expected));
        await f.edit('text', 'New customer');
        await f.click('[data-switch=radzen]');
        await f.count('status', 'Finish editing before switching.');
        await f.values('New customer', '2026-12-21');
        await f.click('[data-submit]');
        await f.count('saves', 1);
        await f.ready();
        for (const next of ['radzen', 'mixed', 'native']) {
            await f.click('[data-switch=' + next + ']');
            await page.locator('#first-order[data-implementation=' + next + ']').waitFor();
            await f.ready();
            await f.field(moved).waitFor();
            assert.equal(await f.field('[data-date-editor]').count(), next === 'native' ? 0 : 1);
            await f.values('New customer', '2026-12-21');
            await f.count('changes', 1);
            await f.count('saves', 1);
            await f.count('writes', url === combined ? 1 : 0);
        }
    });
}

for (const [name, url] of [['native', configured], ['mixed', new URL('/mixed', combined)]]) {
    test(name + '-overlap', url, async (page, f) => {
        await f.click('[data-pause]');
        await f.edit('date', '2026-12-23');
        await f.field('[data-finish-date]:enabled').waitFor();
        await f.edit('text', 'Fjord Ltd');
        await f.field('[data-finish-text]:enabled').waitFor();
        await f.click('[data-finish-date]');
        await f.count('completed', 1);
        await f.click('[data-submit]');
        await f.field('[data-input-blocked]').waitFor();
        await f.count('attempts', 0);
        await f.click('[data-finish-text]');
        await f.count('completed', 2);
        await f.count('saves', 0);
        await f.click('[data-submit]');
        await f.count('saved', changed);
        await f.count('saves', 1);
        await f.count('changes', 2);
    });

    test(name + '-dirty-decisions', url, async (page, f) => {
        await f.edit('text', 'Fjord Ltd');
        await f.click('#first-personalize');
        await f.click('#first-stay');
        await f.field('#first-entry-prompt').waitFor({ state: 'detached' });
        await f.values('Fjord Ltd', '2026-12-21');
        await f.click('#first-personalize');
        await f.click('#first-discard');
        await f.field('[data-select-item=deliveryDate]').waitFor();
        await f.click('#first-cancel-layout');
        await f.ready();
        await f.values('Northwind', '2026-12-21');
        await f.count('saves', 0);
        await f.edit('date', '2026-12-23');
        await f.click('#first-personalize');
        await f.click('#first-save-record');
        await f.field('[data-select-item=deliveryDate]').waitFor();
        await f.click('#first-cancel-layout');
        await f.ready();
        await f.count('saved', 'Northwind · 2026-12-23');
        await f.count('saves', 1);
        await f.count('writes', 0);
    });

    test(name + '-same-field-replacement', url, async (page, f) => {
        await f.click('[data-pause]');
        await f.edit('date', '2026-12-23');
        await f.count('held', 1);
        await f.click('[data-replace]');
        await f.count('status', 'Replaced');
        await f.ready();
        await f.edit('date', '2026-12-24');
        await f.count('held', 2);
        await f.click('[data-finish-date]');
        await f.count('held', 1);
        await f.click('[data-submit]');
        await f.field('[data-input-blocked]').waitFor();
        await f.count('attempts', 0);
        await f.count('completed', 0);
        await f.values('Contoso', '2026-12-24');
        await f.click('[data-finish-date]');
        await f.count('held', 0);
        await f.count('completed', 1);
        await f.count('saves', 0);
        await f.click('[data-submit]');
        await f.count('saved', 'Contoso · 2026-12-24');
        await f.count('attempts', 1);
    });

    test(name + '-replacement', url, async (page, f) => {
        await f.click('[data-pause]');
        await f.edit('date', '2026-12-23');
        await f.field('[data-finish-date]:enabled').waitFor();
        await f.click('[data-replace]');
        await f.count('status', 'Replaced');
        await f.ready();
        await f.values('Contoso', '2026-12-22');
        await f.preview();
        await f.click('#first-cancel-layout');
        await f.ready();
        await f.edit('text', 'Another order');
        await f.field('[data-finish-text]:enabled').waitFor();
        await f.click('[data-finish-date]');
        await f.click('[data-submit]');
        await f.field('[data-input-blocked]').waitFor();
        await f.count('completed', 0);
        await f.click('[data-finish-text]');
        await f.count('completed', 1);
        await f.click('[data-submit]');
        await f.count('saved', 'Another order · 2026-12-22');
        await f.count('saves', 1);
    });
}

for (const [name, url] of [['plain', native], ['configured', configured]]) {
    test(name + '-attributes', url, async (page, f) => {
        assert.equal(await f.text.getAttribute('maxlength'), '64');
        assert.equal(await f.text.getAttribute('placeholder'), 'Customer name');
        await f.click('[data-readonly]');
        await f.field('#first-customer[readonly]').waitFor();
        await f.field('#first-deliveryDate[readonly]').waitFor();
        await f.click('[data-disabled]');
        await f.field('#first-customer:disabled').waitFor();
        await f.field('#first-deliveryDate:disabled').waitFor();
        await f.click('[data-disabled]');
        await f.click('[data-readonly]');
        await f.field('#first-customer:not([readonly])').waitFor();
        await f.field('#first-deliveryDate:not([readonly])').waitFor();
        await f.ready();
        await f.values('Northwind', '2026-12-21');
        await f.count('changes', 0);
    });

    test(name + '-date-validation', url, async (page, f) => {
        await f.apply(JSON.stringify(expected));
        await f.edit('date', '');
        await f.count('changes', 1);
        await f.click('[data-submit]');
        await f.count('attempts', 1);
        await f.ready();
        const error = f.field(moved + ' .validation-message');
        await error.waitFor();
        assert.equal(await error.textContent(), 'Choose a delivery date.');
        assert.equal(await f.date.getAttribute('aria-invalid'), 'true');
        await f.count('saves', 0);
        await f.edit('date', '2026-12-23');
        await error.waitFor({ state: 'detached' });
        await f.click('[data-submit]');
        await f.count('saved', 'Northwind · 2026-12-23');
        await f.count('saves', 1);
        await f.count('changes', 2);
    });

    test(name + '-independent', new URL('/pair', url), async (page, first) => {
        const second = form(page, 'second');
        await second.ready();
        await verifyFields(first);
        await verifyFields(second);
        await first.click('[data-pause]');
        await first.edit('text', 'First only');
        await first.field('[data-finish-text]:enabled').waitFor();
        await second.edit('date', '2026-12-23');
        await second.click('[data-submit]');
        await second.count('saved', 'Northwind · 2026-12-23');
        await second.count('saves', 1);
        await first.click('[data-submit]');
        await first.field('[data-input-blocked]').waitFor();
        await first.count('saves', 0);
        await first.click('[data-finish-text]');
        await first.count('completed', 1);
        await first.click('[data-submit]');
        await first.count('saved', 'First only · 2026-12-21');
        await second.values('Northwind', '2026-12-23');
    });

    test(name + '-native-options', new URL('/options', url), async page => {
        const at = selector => page.locator(selector);
        await at('#options-custom').waitFor();
        assert.equal(await at('label[for=options-custom]').textContent(), 'Name');
        assert.equal(await at(item('customer') + ' #options-custom').count(), 1);
        assert.equal(await at('#options-custom').getAttribute('aria-label'), 'Customer name');
        assert.ok(await at('#options-custom').evaluate(input => input.classList.contains('customer-name')));
        for (const [key, type, value, updated, result] of [
            ['day', 'date', '2026-12-21', '2026-12-25', '2026-12-25'],
            ['month', 'month', '2026-12', '2027-01', '2027-01'],
            ['time', 'time', '09:15', '16:20', '16:20']
        ]) {
            const input = at('#options-' + key);
            assert.equal(await input.getAttribute('type'), type);
            assert.equal(await input.inputValue(), value);
            await input.fill(updated);
            await input.press('Tab');
            await page.waitForFunction(([key, result]) =>
                document.querySelector('[data-' + key + ']').textContent === result, [key, result]);
        }
        assert.equal(await at('#options-stamp').getAttribute('type'), 'datetime-local');
        assert.equal(await at('#options-stamp').inputValue(), '2026-12-21T12:15');
        const fixed = [];
        for (const title of ['Fixed text', 'Fixed date']) {
            const label = page.getByText(title, { exact: true });
            const id = await label.evaluate(l => l.control.id);
            assert.ok(id.startsWith('options-'));
            assert.equal(await label.evaluate(l => l.closest('[data-sivas-item]').hasAttribute('data-item')), false);
            await label.click();
            assert.ok(await at('#' + id).evaluate(input => input === document.activeElement));
            fixed.push(id);
        }
        assert.notEqual(fixed[0], fixed[1]);
        await at('#options-custom').fill('');
        await at('#options-custom').press('Tab');
        await at(item('customer') + ' .validation-message').waitFor();
        assert.equal(await at('#options-custom').getAttribute('aria-invalid'), 'true');
        assert.equal(await at('[data-attributes]').textContent(), '3');
        await at('#options-custom').fill('Corrected');
        await at('#options-custom').press('Tab');
        await at(item('customer') + ' .validation-message').waitFor({ state: 'detached' });
        assert.equal(await at('#options-custom').getAttribute('aria-invalid'), null);
    });
}

test('native-parse-message', new URL('/options', native), async page => {
    const day = page.locator('#options-day');
    await day.waitFor();
    // Chrome normalizes an invalid type=date value. Supply a malformed
    // change deliberately to exercise InputDate's own error formatting.
    await day.evaluate(input => {
        input.type = 'text';
        input.value = 'unparseable';
        input.dispatchEvent(new Event('change', { bubbles: true }));
    });
    const error = page.locator(item('day') + ' .validation-message');
    await error.waitFor();
    assert.equal(await error.textContent(), 'Check Dispatch day.');
    assert.equal(await page.locator('[data-day]').textContent(), '2026-12-21');
    await day.fill('2026-12-22');
    await day.press('Tab');
    await error.waitFor({ state: 'detached' });
    assert.equal(await page.locator('[data-day]').textContent(), '2026-12-22');
});

test('native-preview-blocks-events', configured, async (page, f) => {
    await f.preview();
    for (const input of [f.text, f.date]) {
        assert.equal(await input.isDisabled(), true);
        assert.equal(await input.evaluate(el => {
            const original = el.value;
            let hits = 0;
            const onChange = () => hits++;
            el.addEventListener('change', onChange);
            try {
                el.value = el.type === 'date' ? '2026-12-24' : 'Blocked customer';
                if (el.value === original) throw new Error('Test requires a distinct value');
                el.dispatchEvent(new Event('change', { bubbles: true }));
                return hits;
            } finally {
                el.removeEventListener('change', onChange);
                el.value = original;
            }
        }), 0);
    }
    await f.field('form').evaluate(el => el.requestSubmit());
    await f.click('#first-cancel-layout');
    await f.ready();
    await f.count('attempts', 0);
    await f.count('changes', 0);
    await f.count('writes', 0);
    await f.values('Northwind', '2026-12-21');
});

const waitOutput = (page, name, value) => page.waitForFunction(([name, value]) =>
    document.querySelector('[data-' + name + ']').textContent === String(value), [name, value]);

test('native-command-ids', new URL('/options', configured), async page => {
    const at = selector => page.locator(selector);
    async function labelTarget(key, click = true) {
        const label = at(item(key) + ' label');
        const id = await label.evaluate(el => {
            const input = el.closest('[data-sivas-item]').querySelector('input');
            return el.control === input ? input.id : null;
        });
        assert.ok(id?.startsWith('options-'), key);
        assert.equal(await at('#' + id).count(), 1);
        if (click) {
            await label.click();
            assert.ok(await at('#' + id).evaluate(input => input === document.activeElement));
        }
    }
    await at('#options-reset:enabled').waitFor();
    await labelTarget('reset');
    await labelTarget('field-0-reset');
    await at('#options-custom').fill('Edited');
    await at('#options-custom').press('Tab');
    await at('#options-personalize').click();
    await at('#options-entry-prompt').waitFor();
    await labelTarget('discard');
    await labelTarget('save-record');
    await at('#options-stay').click();
    assert.equal(await at('#options-custom').inputValue(), 'Edited');
    await waitOutput(page, 'discards', 0);
    await waitOutput(page, 'attempts', 0);
    await at('#options-personalize').click();
    await at('#options-discard').click();
    await at('#options-save-layout').waitFor();
    await labelTarget('save-layout', false);
    await at('#options-cancel-layout').click();
    await waitOutput(page, 'discards', 1);
    assert.equal(await at('#options-custom').inputValue(), 'Northwind');
});

test('native-options-save', new URL('/options', configured), async page => {
    const at = selector => page.locator(selector);
    const input = at('#options-custom');
    await input.fill('');
    await input.press('Tab');
    await at('[data-submit]').click();
    await waitOutput(page, 'attempts', 1);
    await at('#options-custom:enabled').waitFor();
    assert.equal(await at(item('customer') + ' .validation-message').textContent(), 'Name required.');
    assert.equal(await at('[data-saves]').textContent(), '0');
    await input.fill('Valid');
    await input.press('Tab');
    await at('[data-submit]').click();
    await waitOutput(page, 'saves', 1);
    await at('#options-personalize:enabled').click();
    await at('#options-cancel-layout').click();
    await at('#options-custom:enabled').waitFor();
    assert.equal(await input.inputValue(), 'Valid');
    await input.fill('Updated');
    await input.press('Tab');
    await at('#options-personalize').click();
    await at('#options-save-record').click();
    await at('#options-cancel-layout').click();
    await waitOutput(page, 'saves', 2);
    await waitOutput(page, 'attempts', 3);
    await at('#options-custom:enabled').waitFor();
    assert.equal(await input.inputValue(), 'Updated');
});

test('native-event-overlap', new URL('/options', configured), async page => {
    const at = selector => page.locator(selector);
    const input = page.getByLabel('Fixed text');
    await at('[data-event]').selectOption('input');
    await input.fill('Held');
    await input.press('Tab');
    await waitOutput(page, 'held', 1);
    await at('[data-event]').selectOption('key');
    await input.press('ArrowLeft');
    await input.press('Tab');
    await waitOutput(page, 'held', 2);
    await at('[data-release]').click();
    await waitOutput(page, 'completed', 1);
    await waitOutput(page, 'held', 1);
    await at('[data-submit]').click();
    await at('[data-input-blocked]').waitFor();
    assert.equal(await at('[data-attempts]').textContent(), '0');
    await at('[data-release]').click();
    await waitOutput(page, 'completed', 2);
    await waitOutput(page, 'held', 0);
    await at('[data-submit]').click();
    await waitOutput(page, 'saves', 1);
    assert.equal(await at('[data-attempts]').textContent(), '1');
});

for (const [kind, payload] of Object.entries({
    input: 0, blur: 0, key: 0, pointer: 31, touch: 1, drop: 42, mouse: 3, clipboard: 0, untyped: 0
})) {
    test('native-event-' + kind, new URL('/options', configured), async page => {
        const at = selector => page.locator(selector);
        await at('[data-event]').selectOption(kind);
        // Prompt Save needs a real edit even if the held event only moved focus.
        await at('#options-custom').fill('Edited');
        await at('#options-custom').press('Tab');
        const input = page.getByLabel(kind === 'blur' ? 'Fixed date' : 'Fixed text');
        if (kind === 'input') {
            await input.fill('Held');
            await input.press('Tab');
        } else if (kind === 'blur') {
            await input.focus();
            await input.blur();
        } else if (kind === 'key') {
            await input.press('ArrowLeft');
            await input.press('Tab');
        } else {
            // Use real DOM events, including non-default data, to verify the
            // typed handler and its receiver survive attribute forwarding.
            const target = kind === 'untyped' ? page.getByLabel('Layout field') : input;
            await target.evaluate((el, kind) => {
                const opts = { bubbles: true, cancelable: true };
                const dispatch = {
                    pointer: () => new PointerEvent('pointerdown', { ...opts, pointerId: 31 }),
                    touch: () => new TouchEvent('touchstart', { ...opts,
                        touches: [new Touch({ identifier: 2, target: el })] }),
                    drop: () => new DragEvent('drop', { ...opts, clientX: 42, dataTransfer: new DataTransfer() }),
                    mouse: () => new MouseEvent('click', { ...opts, detail: 3 }),
                    clipboard: () => new ClipboardEvent('paste', opts),
                    untyped: () => new MouseEvent('dblclick', opts)
                };
                el.dispatchEvent(dispatch[kind]());
            }, kind);
        }
        await at('[data-release]:enabled').waitFor();
        assert.equal(await at('[data-payload]').textContent(), String(payload));
        await at('[data-submit]').click();
        await at('[data-input-blocked]').waitFor();
        assert.equal(await at('[data-saves]').textContent(), '0');
        await at('#options-personalize').click();
        await at('#options-save-record').click();
        await at('[data-input-blocked]').waitFor();
        assert.equal(await at('[data-select-item]').count(), 0);
        await at('[data-release]').click();
        await page.waitForFunction(() => document.querySelector('[data-completed]').textContent === '1');
        await at('#options-stay').click();
        await at('#options-entry-prompt').waitFor({ state: 'detached' });
        assert.equal(await at('[data-saves]').textContent(), '0');
        await at('[data-submit]').click();
        await page.waitForFunction(() => document.querySelector('[data-saves]').textContent === '1');
        assert.equal(await at('[data-completed]').textContent(), '1');
    });
}
async function run() {
    const names = process.argv.slice(2);
    const selected = cases.filter(c => !names.length || names.includes(c.name));
    assert.equal(new Set(cases.map(c => c.name)).size, cases.length);
    assert.ok(selected.length && (!names.length || names.length === selected.length));
    const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH, headless: true });
    let passed = 0, failed = 0;
    try {
        for (const { name, url, fn } of selected) {
            const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
            page.setDefaultTimeout(7500);
            const errors = [];
            page.on('pageerror', e => errors.push(e.name));
            page.on('console', m => {
                if (m.type() === 'error') errors.push(m.text().match(/ERR_[A-Z_]+/)?.[0] || 'Browser console error');
            });
            try {
                await page.goto(url.href);
                const f = form(page);
                if (url.pathname !== '/options') await f.ready();
                await fn(page, f);
                assert.deepEqual(errors, []);
                passed++;
                console.log('Passed', name);
            } catch (error) {
                failed++;
                console.log('FAIL', name, error.stack.split('\n').slice(0, 10).join('\n'));
            } finally { await page.close(); }
        }
        console.log('Passed:', passed, 'Failed:', failed);
        if (failed) process.exitCode = 1;
    } finally { await browser.close(); }
}

run();
