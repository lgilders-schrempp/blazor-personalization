const { assert, local, run } = require('../shared/browser.cjs');

const configuratorOnly = local(process.env.CONFIGURATOR_ONLY_URL || 'http://127.0.0.1:5369');
const vendor = local(process.env.RADZEN_ONLY_URL || 'http://127.0.0.1:5370');
const blazorOnly = local(process.env.BLAZOR_ONLY_URL || 'http://127.0.0.1:5371');
const currentCombined = local(process.env.CURRENT_COMBINED_URL || 'http://127.0.0.1:5372');
const nativeOnly = local(process.env.NATIVE_ONLY_URL || 'http://127.0.0.1:5373');
const nativeConfigured = local(process.env.NATIVE_CONFIGURED_URL || 'http://127.0.0.1:5374');
const standalone = local(process.env.CONFIGURATOR_URL || process.env.STANDALONE_URL || 'http://127.0.0.1:5187');
const item = '[data-sivas-item][data-item=deliveryDate]';
const moved = '[data-group=shipping] ' + item;

async function replay({ field, click }, json, width) {
    await field('#first-deliveryDate:enabled').waitFor();
    await field('[data-import]').fill(json);
    await click('[data-apply]');
    await field(moved + '[data-width="' + width + '"] #first-deliveryDate:enabled').waitFor();
    assert.equal(await field(item).count(), 1);
}

async function edit({ page, field, click }, width, move) {
    await field('#first-personalize:enabled').waitFor();
    const script = page.waitForResponse(response => response.url().endsWith('/SelectionLayer.razor.js'));
    await click('#first-personalize');
    await click('[data-select-item=deliveryDate]');
    await field('[data-edit=width]').fill(String(width));
    await field('[data-edit=width]').press('Enter');
    await field(item + '[data-width="' + width + '"]').waitFor();
    if (move) await field('[data-edit=group]').selectOption('shipping');
    await field(moved).waitFor();
    await click('#first-save-layout');
    await field('#first-deliveryDate:enabled').waitFor();
    await field('[data-json]:not(:empty)').waitFor();
    const json = await field('[data-json]').textContent();
    assert.deepEqual(JSON.parse(json), {
        version: 1, components: { deliveryDate: { container: 'shipping', widthPercent: width } }
    });
    return { json, script: await (await script).text() };
}

async function assets(page) {
    return page.evaluate(() => performance.getEntriesByType('resource').map(e => new URL(e.name).pathname));
}

async function dateStyle({ field }) {
    const result = await field('#first-deliveryDate').evaluate(input => {
        const picker = input.closest('.rz-datepicker');
        return [picker.offsetWidth, picker.parentElement.clientWidth,
            parseFloat(getComputedStyle(input).paddingRight) / parseFloat(getComputedStyle(document.documentElement).fontSize)];
    });
    assert.ok(result[0] > 0 && Math.abs(result[0] - result[1]) <= 1, 'Calendar fills its field');
    assert.equal(result[2], 4, 'Scoped trailing space for calendar buttons');
}

// Cold start the production renderer with no optional libraries. A missing
// isolation module must have no bearing on delivery, independent IDs or submit.
async function layoutOnlyColdStart({ page, field, click, wait }) {
    let isolation = 0;
    await page.route(url => url.pathname.endsWith('/SivasPersonalization.razor.js'), route => {
        isolation++;
        return route.abort();
    });
    await page.goto(blazorOnly);
    await field('[data-form="0"] [data-width="50"] input:enabled').waitFor();
    await field('[data-form="1"] [data-width="50"] input:enabled').waitFor();
    const ids = await page.locator('[data-form] [data-item=field] input').evaluateAll(inputs => inputs.map(input => input.id));
    assert.equal(ids.length, 2);
    assert.equal(new Set(ids).size, 2);
    assert.ok(ids.includes('name') && ids.every(Boolean));
    assert.equal(await field('#personalize, [data-sivas-retry]').count(), 0);
    for (const i of [1, 0]) {
        const scope = '[data-form="' + i + '"] ';
        const value = 'Document ' + i;
        await click(scope + 'label');
        assert.equal(await page.evaluate(() => document.activeElement.id), ids[i]);
        await field(scope + '[data-item=field] input').fill(value);
        await click(scope + '[data-apply]');
        await wait(scope + '[data-applied]', 'True');
        await field(scope + '[data-group=second] [data-item=field][data-width="75"]').waitFor();
        assert.equal(await field(scope + '[data-item=field] input').inputValue(), value);
        assert.equal(await field(scope + '[data-item=field] input').getAttribute('id'), ids[i]);
        await click(scope + 'button[type=submit]');
        await wait(scope + '[data-saved]', value);
        if (i === 1) await field('[data-form="0"] [data-group=first] [data-width="50"]').waitFor();
    }
    assert.equal(isolation, 0);
    assert.ok(!(await assets(page)).some(p => /Configurator|SelectionLayer|Radzen|PopupGuard/i.test(p)));
}

async function currentCombinedReplay(ctx) {
    const { page, field, wait } = ctx;
    assert.equal(page.url(), currentCombined);
    const { json } = await edit(ctx, 40, true);
    await wait('[data-value]', '2026-12-21');
    const requests = await assets(page);
    assert.ok(requests.some(p => p.endsWith('/SelectionLayer.razor.js')));
    assert.ok(!requests.some(p => /DateInput\.razor\.js|PopupGuard/.test(p)));
    for (const target of [configuratorOnly, vendor]) {
        await page.goto(target);
        await replay(ctx, json, 40);
    }
}

// Both hosts use the shipping Native library without Radzen or PopupGuard.
async function nativeIdentities({ page, field }) {
    await field('#first-deliveryDate:enabled').waitFor();
    const ids = [];
    for (const [label, expected] of [['Delivery date', 'first-deliveryDate'], ['Customer', 'explicit-customer'],
        ['Fixed text'], ['Fixed time']]) {
        const element = page.getByText(label, { exact: true });
        const id = await element.evaluate(el => el.control.id);
        if (expected) assert.equal(id, expected);
        else {
            assert.ok(id.startsWith('first-'));
            assert.equal(await element.evaluate(el => el.closest('[data-sivas-item]').hasAttribute('data-item')), false);
        }
        await element.click();
        assert.equal(await page.evaluate(() => document.activeElement.id), id);
        ids.push(id);
    }
    assert.equal(new Set(ids).size, 4);
    assert.equal(await field('#explicit-customer').getAttribute('maxlength'), '20');
    assert.equal(await field('#' + ids[2]).evaluate(el => el.readOnly), true);
    assert.equal(await field('#' + ids[3] + '[type=time]').inputValue(), '10:30');
    return ids;
}

async function nativeEdits(ctx, ids, json, written) {
    const { page, field, click, wait } = ctx;
    const date = field('#first-deliveryDate');
    await field(moved + ' input[type=date]:enabled').waitFor();
    assert.deepEqual(await nativeIdentities(ctx), ids);
    const requests = await assets(page);
    assert.ok(!requests.some(p => /Radzen|PopupGuard/i.test(p)));
    assert.equal(requests.some(p => /Configurator|SelectionLayer/.test(p)), written);

    // Keep an application validation error attached while the text editor moves.
    const customer = field('#explicit-customer');
    await customer.fill('');
    await customer.press('Tab');
    await wait('[data-item=reference] .validation-message', 'Enter a customer.');
    const next = JSON.parse(json);
    next.components.reference = { container: 'shipping' };
    await field('[data-import]').fill(JSON.stringify(next));
    await click('[data-apply]');
    await wait('[data-group=shipping] [data-item=reference] .validation-message', 'Enter a customer.');
    assert.equal(await customer.getAttribute('aria-invalid'), 'true');
    await wait('[data-attributes]', 4);
    assert.deepEqual(await nativeIdentities(ctx), ids);
    await customer.fill('North');
    await customer.press('Tab');
    await wait('[data-text]', 'North/2');
    await field('[data-item=reference] .validation-message').waitFor({ state: 'detached' });
    assert.equal(await customer.getAttribute('aria-invalid'), null);

    // Bypass Chrome date normalization to reach the real InputDate parsing path.
    await date.evaluate(input => {
        input.type = 'text';
        input.value = 'unparseable';
        input.dispatchEvent(new Event('change', { bubbles: true }));
    });
    await wait(moved + ' .validation-message', 'Check Dispatch day.');
    await wait('[data-day]', '2026-12-21/0');
    await date.fill('2026-12-22');
    await date.press('Tab');
    await wait('[data-day]', '2026-12-22/1');
    await field(moved + ' .validation-message').waitFor({ state: 'detached' });
    assert.equal(await field('[data-json]').textContent(), written ? json : '');
    // A missing nullable value reaches the host. A malformed value above stayed in InputDate.
    await date.fill('');
    await date.press('Tab');
    await wait('[data-day]', '/2');
    await field('form').evaluate(el => el.requestSubmit());
    await wait('[data-submits]', 1);
    await wait(moved + ' .validation-message', 'Choose a delivery date.');
    assert.equal(await date.getAttribute('aria-invalid'), 'true');
    assert.equal(await field('[data-saved]').textContent(), '');
    await date.fill('2026-12-23');
    await date.press('Tab');
    await wait('[data-day]', '2026-12-23/3');
    await field(moved + ' .validation-message').waitFor({ state: 'detached' });
    await field('form').evaluate(el => el.requestSubmit());
    await wait('[data-submits]', 2);
    await wait('[data-saved]', 'North/2026-12-23');
    await date.press('F7');
    await wait('[data-key]', 'F7');
    await date.press('F8');
    await wait('[data-failure]', 'Rejected F8');
}

async function nativeOptions({ page, field, wait }) {
    const ids = await nativeIdentities({ page, field });
    assert.equal(await field('#explicit-customer.customer-name').getAttribute('aria-label'), 'Customer name');
    assert.equal(await field('#first-stamp[type=datetime-local]').inputValue(), '2026-12-21T12:15');
    const month = field('#first-month[type=month]');
    const reference = field('#first-reset[placeholder="Reference"]');
    for (const [button, attribute] of [['readonly', 'readOnly'], ['disabled', 'disabled']]) {
        for (const expected of [true, false]) {
            await field('[data-' + button + ']').click();
            await page.waitForFunction(([key, value]) => ['first-month', 'first-reset'].every(id =>
                document.getElementById(id)[key] === value), [attribute, expected]);
        }
    }
    assert.equal(await reference.inputValue(), '');
    assert.equal(await month.inputValue(), '2026-12');
    await month.fill('2027-01');
    await month.press('Tab');
    await wait('[data-options]', '2027-01/10:30');
    const time = field('#' + ids[3]);
    await time.fill('16:20');
    await time.press('Tab');
    await wait('[data-options]', '2027-01/16:20');
    await wait('[data-event]', 'blur');
    await reference.fill('North');
    await wait('[data-event]', 'input-North');

    // Verify that captured DOM events reach the original receiver with their payload.
    for (const [kind, expected] of Object.entries({
        pointer: 'pointer-31', touch: 'touch-1', drop: 'drop-42', mouse: 'mouse-3', clipboard: 'paste', untyped: 'untyped'
    })) {
        const input = kind === 'untyped' ? page.getByLabel('Save field') : field('#' + ids[2]);
        await input.evaluate((el, kind) => {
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
        await wait('[data-event]', expected);
    }
}

async function nativePreviewIsolation({ page, field, click, wait }) {
    await field('#first-personalize:enabled').waitFor();
    const keys = ['reset', 'field-0-reset', 'save-layout'];
    async function labelTargets(preview) {
        const ids = [];
        for (const key of keys) {
            const label = field('[data-item="' + key + '"] label');
            const id = await label.evaluate(el => el.control === el.closest('[data-item]').querySelector('input')
                ? el.control.id : null);
            assert.ok(id?.startsWith('first-field-'), key);
            assert.equal(await field('#' + id).count(), 1);
            if (!preview) {
                await label.click();
                assert.equal(await page.evaluate(() => document.activeElement.id), id);
            }
            ids.push(id);
        }
        assert.equal(new Set(ids).size, keys.length);
        return ids;
    }
    const ids = await labelTargets(false);
    await click('#first-personalize');
    await field('#first-save-layout:enabled').waitFor();
    assert.deepEqual(await labelTargets(true), ids);
    for (const input of [field('#explicit-customer'), field('#first-deliveryDate')]) {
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
    await field('form').evaluate(el => el.requestSubmit());
    await click('#first-cancel-layout');
    await field('#first-deliveryDate:enabled').waitFor();
    assert.deepEqual(await labelTargets(false), ids);
    await wait('[data-text]', 'West/0');
    await wait('[data-day]', '2026-12-21/0');
    await wait('[data-submits]', 0);
    assert.equal(await field('[data-json]').textContent(), '');
}

async function nativeConfiguredReplay(ctx) {
    const ids = await nativeIdentities(ctx);
    const { json } = await edit(ctx, 40, true);
    await nativeEdits(ctx, ids, json, true);
    await ctx.page.goto(vendor);
    await replay(ctx, json, 40);
    await dateStyle(ctx);
}

async function nativeOnlyReplay(ctx) {
    const { json } = await edit(ctx, 40, true);
    await ctx.page.goto(nativeOnly);
    const ids = await nativeIdentities(ctx);
    assert.equal(await ctx.field('#first-personalize').count(), 0);
    await replay(ctx, json, 40);
    await nativeEdits(ctx, ids, json, false);
}

// Send the exported JSON from the native editor to both Radzen hosts and back.
// Both consumers use the same local ID and capabilities as the combined order.
async function crossEditorReplay(ctx) {
    const { page, field, click, wait } = ctx;
    await field('#first-deliveryDate[type=date]:enabled').waitFor();
    const first = await edit(ctx, 40, true);
    assert.ok(!(await assets(page)).some(p => /Radzen/i.test(p)));

    await page.goto(vendor);
    await replay(ctx, first.json, 40);
    assert.equal(await field('#first-personalize').count(), 0);
    await dateStyle(ctx);
    await click(moved + ' [aria-haspopup=dialog]');
    await click('body > [role=dialog]:visible [id$="-day-2026-12-23"]');
    await wait('[data-value]', '2026-12-23');
    assert.ok(!(await assets(page)).some(p => /Configurator|SelectionLayer/.test(p)));

    await page.goto(currentCombined);
    await field('#first-personalize:enabled').waitFor();
    await click('summary');
    await click('[data-toggle]');
    await field('#first-personalize').waitFor({ state: 'detached' });
    await replay(ctx, first.json, 40);
    await dateStyle(ctx);
    assert.ok(!(await assets(page)).some(p => /SelectionLayer/.test(p)));
    await click('[data-toggle]');
    const second = await edit(ctx, 35, false);
    assert.ok(first.script === second.script, 'Same configurator JavaScript on both hosts');
    await wait('[data-writes]', 1);
    await wait('[data-saves]', 0);

    await page.goto(configuratorOnly);
    await replay(ctx, second.json, 35);
    await field(moved + ' input[type=date]').waitFor();
}

// No vendor assembly or assets are present in this process.
async function isolatedReorder({ page, field, click }) {
    const group = '[data-group=details] [data-sivas-item]';
    const order = async expected => page.waitForFunction(([selector, ids]) =>
        Array.from(document.querySelectorAll(selector), el => el.dataset.item).join(',') === ids,
        [group, expected]);
    await order('deliveryDate,reference');
    await field(item + '[data-width="50"]').waitFor();
    for (const save of [false, true]) {
        await click('#first-personalize');
        await click('[data-select-item=deliveryDate]');
        await field('[data-edit=position]').selectOption('2');
        await order('reference,deliveryDate');
        await click(save ? '#first-save-layout' : '#first-cancel-layout');
        await field('#first-deliveryDate:enabled').waitFor();
        await order(save ? 'reference,deliveryDate' : 'deliveryDate,reference');
        if (!save) assert.equal(await field('[data-json]').textContent(), '');
    }
    await field('[data-json]:not(:empty)').waitFor();
    const json = await field('[data-json]').textContent();
    assert.equal(JSON.parse(json).components.deliveryDate.order, 2);
    await page.reload();
    await order('deliveryDate,reference');
    await field('#first-personalize:enabled').waitFor();
    await field('[data-import]').fill(json);
    await click('[data-apply]');
    await order('reference,deliveryDate');
    assert.ok(!(await assets(page)).some(p => /Radzen/i.test(p)));
}

// Compare the native Radzen controls with their wrappers in one circuit.
async function parameterParity({ page, field, click, wait }) {
    await field('#adapted-date:enabled').waitFor();
    await field('#adapted-simple-date:enabled').waitFor();
    await field('[data-item=text][data-width="50"]').waitFor();
    for (const suffix of ['text', 'simple', 'date', 'simple-date']) {
        const inspect = input => input.evaluate(el => ({
            value: el.value, disabled: el.disabled, readOnly: el.readOnly,
            classes: el.className, placeholder: el.placeholder, size: el.maxLength, tabIndex: el.tabIndex,
            autoComplete: el.autocomplete, aria: el.getAttribute('aria-label'),
            sample: el.getAttribute('data-sample'),
            toggle: el.closest('.rz-datepicker')?.querySelector('[aria-haspopup]')?.getAttribute('aria-label')
        }));
        const get = prefix => field('input[name="' + prefix + '-' + suffix + '"]');
        const actual = await inspect(get('adapted')), expected = await inspect(get('plain'));
        assert.deepEqual(actual, expected, suffix + ' ' + JSON.stringify({ actual, expected }));
    }
    assert.equal(await field('[data-item=text] label').evaluate(el => el.control?.name), 'adapted-text');
    assert.equal(await field('[data-item=date] label').evaluate(el => el.control?.name), 'adapted-date');

    for (const prefix of ['plain', 'adapted']) {
        const root = prefix === 'plain' ? '[data-original]' : '[data-adapted]';
        const text = field('input[name="' + prefix + '-text"]');
        await text.fill('');
        await text.press('Tab');
        await wait(root + ' .validation-message', 'Company required');
        await text.fill('  West  ');
        await text.press('Tab');
        await wait(root + ' [data-events]', 'West/2/2026-12-21/0');
        await field(root + ' .validation-message').waitFor({ state: 'hidden' });
        const date = field('#' + prefix + '-date');
        assert.equal(await date.inputValue(), '21.12.2026');
        await click(root + ' [aria-label="Choose shipment"]');
        const calendar = 'body > [role=dialog]:visible';
        await field(calendar + ' [data-footer]').waitFor();
        await click(calendar + ' [id$="-day-2026-12-23"]');
        await wait(root + ' [data-events]', 'West/2/2026-12-23/1');
        // The output and the input can arrive in separate server render batches.
        await page.waitForFunction(id => document.getElementById(id)?.value === '23.12.2026', prefix + '-date');
        assert.equal(await date.inputValue(), '23.12.2026');
    }
    assert.ok(!(await assets(page)).some(p => /Configurator|SelectionLayer/.test(p)));
}

async function popupModes({ page, field, click }) {
    await field('#lazy:enabled').waitFor();
    await field('[data-item=inline] [role=gridcell]').first().waitFor();
    assert.equal(await field('[data-date-unavailable]').count(), 0);
    await click('[data-item=lazy] [aria-haspopup]');
    const popup = field('body > [role=dialog]:visible');
    await popup.waitFor();
    assert.equal(await popup.evaluate(el => el.inert), false);
    // The host can close the panel itself. There is no adapter guard script.
    assert.ok(!(await assets(page)).some(p => /DateInput\.razor\.js/.test(p)));
    await popup.locator('[id$="-day-2026-12-23"]').click();
    await popup.waitFor({ state: 'hidden' });
    // Disabling text entry must still allow selection from the calendar.
    await click('[data-item=calendar] [aria-haspopup]');
    await popup.waitFor();
    await popup.locator('[id$="-day-2026-12-23"]').click();
    await popup.waitFor({ state: 'hidden' });
    assert.match(await field('#calendar').inputValue(), /23/);
}

async function standaloneSession({ field, click, wait }) {
    const root = field('[data-standalone]');
    const trigger = root.locator('[aria-haspopup=dialog]');
    await field('#standalone-date:enabled').waitFor();
    await trigger.click();
    const popup = field('body > [id="' + await trigger.getAttribute('aria-controls') + '"]');
    await popup.waitFor();
    await popup.locator('[id$="-day-2026-12-23"]').click();
    await field('[data-finish]:enabled').waitFor();
    await click('[data-probe]');
    await wait('[data-attempts]', 1);
    await wait('[data-locks]', 0);
    await click('[data-finish]');
    await field('#standalone-date:enabled').waitFor();
    await click('[data-probe]');
    await wait('[data-attempts]', 2);
    await wait('[data-locks]', 1);
}

// The standalone host can refuse for a business callback. Explicit delivery
// while previewing must fail without a deferred update on cancellation.
async function standaloneReadiness({ field, click, wait }) {
    const text = field('#standalone-text');
    await text.fill('West Freight');
    await text.press('Tab');
    await field('[data-finish]:enabled').waitFor();
    await click('[data-probe]');
    await wait('[data-attempts]', 1);
    await wait('[data-locks]', 0);
    await click('[data-finish]');
    await field('[data-finish]:disabled').waitFor();
    await click('[data-probe]');
    await wait('[data-locks]', 1);
    await click('[data-apply-standalone]');
    await wait('[data-delivery]', 'Refused');
    await click('[data-cancel-standalone]');
    await field('#standalone-text:enabled').waitFor();
    const half = field('[data-item=standalone-text][data-width="50"]');
    assert.equal(await half.count(), 0);
    await click('[data-apply-standalone]');
    await wait('[data-delivery]', 'Applied');
    await half.waitFor();
    assert.equal(await text.inputValue(), 'West Freight');
}

async function standaloneVeto({ field, click, wait }) {
    await field('#personalize:enabled').waitFor();
    const editor = field('[data-sivas-business] #deliveryDate');
    await editor.evaluate(input => input.setAttribute('data-sivas-unsettled', ''));
    await click('#personalize');
    await click('#save-order');
    await wait('#submits', '0 / 1');
    assert.equal(await field('#cancel-layout').count(), 0);
    await editor.evaluate(input => input.removeAttribute('data-sivas-unsettled'));
    await click('#personalize');
    await click('#cancel-layout');
    await editor.waitFor();
}

const radzenContract = local('/contract', vendor);
run([
    // Install the request interception before navigating to the cold-start fixture.
    ['layoutOnlyColdStart', null, layoutOnlyColdStart],
    ['currentCombinedReplay', currentCombined, currentCombinedReplay],
    ['nativeOptions', nativeOnly, nativeOptions],
    ['nativePreviewIsolation', nativeConfigured, nativePreviewIsolation],
    ['nativeConfiguredReplay', nativeConfigured, nativeConfiguredReplay],
    ['nativeOnlyReplay', currentCombined, nativeOnlyReplay],
    ['parameterParity', radzenContract, parameterParity],
    ['popupModes', radzenContract, popupModes],
    ['isolatedReorder', configuratorOnly, isolatedReorder],
    ['crossEditorReplay', configuratorOnly, crossEditorReplay],
    ['standaloneSession', vendor, standaloneSession],
    ['standaloneReadiness', vendor, standaloneReadiness],
    ['standaloneVeto', standalone, standaloneVeto]
]);
