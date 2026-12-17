const assert = require('node:assert/strict');
const run = require('./business.cjs');

const first = '[data-owner="first"]';

// Queue both decisions in one browser turn, before the server can replace the
// buttons. A later inspector event confirms the circuit has processed the clicks.
async function staleDecision({ page }, trigger, invalidate, action) {
    const order = page.locator(first);
    const field = id => order.locator('#' + id);
    await order.getByText('Experiment controls', { exact: true }).click();
    await field('quantity').fill('32');
    await field('quantity').press('Tab');
    await page.waitForFunction(scope => document.querySelector(scope + ' #model-quantity')?.innerText === '32', first);
    await field(trigger).click();
    await field('entry-prompt').waitFor();
    const queued = await order.evaluate((root, [invalidate, action]) => {
        const old = root.querySelector('#' + action);
        if (invalidate === 'replace') document.getElementById('replace-first').click();
        else {
            root.querySelector('#stay').click();
            if (invalidate === 'reopen') root.querySelector('[data-dataset="Default"]').click();
        }
        const queued = old.isConnected && !old.disabled;
        old.click();
        root.querySelector('#external-echo').click();
        return queued;
    }, [invalidate, action]);
    assert.ok(queued, 'The stale action must reach the original button');
    await page.waitForFunction(scope => {
        const root = document.querySelector(scope);
        return root.querySelector('#external-deliveries')?.innerText === '1' &&
            !root.querySelector('fieldset.business')?.inert;
    }, first);
    const replaced = invalidate === 'replace';
    assert.equal(await field('submits').innerText(), '0 / 0');
    assert.equal(await field('status').innerText(), 'Ready to edit');
    assert.equal(await order.locator('.inspector').getAttribute('data-record'), replaced ? '2' : '1');
    assert.equal(await field('quantity').inputValue(), replaced ? '7' : '32');
    assert.equal(await field('model-quantity').innerText(), replaced ? '7' : '32');
    assert.equal(await field('entry-prompt').count(), invalidate === 'reopen' ? 1 : 0);
    if (invalidate === 'reopen') await field('stay').click();
    assert.equal(await field('quantity').isEditable(), true);
}

const promptCases = [
    ['personalize', 'replace', 'save-order'],
    ['personalize', 'stay', 'discard'],
    ['personalize', 'stay', 'save-order'],
    ['personalize', 'reopen', 'discard'],
    ['next-record', 'replace', 'save-order'],
    ['next-record', 'stay', 'discard']
].map(([trigger, invalidate, action]) => [
    [trigger, invalidate, action].join(' / '), '/isolation',
    ctx => staleDecision(ctx, trigger, invalidate, action)
]);

async function appliedOnce(page, scope) {
    await page.waitForFunction(scope => {
        const root = document.querySelector(scope);
        const region = root.querySelector('fieldset.business');
        return root.querySelector('#active')?.innerText === 'Relocated' &&
            root.querySelector('#resolutions')?.innerText === '2' && !region.inert && !region.disabled;
    }, scope);
    const order = page.locator(scope);
    assert.equal(await order.locator('#accepted').innerText(), 'Relocated');
    assert.equal(await order.locator('#deferred').count(), 0);
    assert.equal(await order.locator('#mode').innerText(), 'Editing');
    assert.equal(await order.locator('#submits').innerText(), '0 / 0');
    assert.equal(await order.locator('#notifications').innerText(), '2 / 2');
    assert.equal(await order.locator('[data-group="shipping"] #quantity').count(), 1);
}

async function duringStartup({ page, click, field, wait }) {
    await field('personalize').waitFor();
    const guard = url => url.pathname.endsWith('/SivasPersonalization.razor.js');
    let resume;
    const held = new Promise(resolve => { resume = resolve; });
    await page.route(guard, async route => {
        await held;
        await route.continue();
    });
    try {
        const requested = page.waitForRequest(req => guard(new URL(req.url())));
        await page.reload({ waitUntil: 'domcontentloaded' });
        await requested;
        await wait('resolutions', '1');
        await page.getByText('Experiment controls', { exact: true }).click();
        await click('external-resize');
        await click('external');
        await wait('external-deliveries', '2');
        assert.equal(await field('personalize').isDisabled(), true);
        assert.equal(await field('active').innerText(), 'Default');
        assert.match(await field('deferred').innerText(), /Relocated/);
    } finally {
        resume();
    }
    await appliedOnce(page, 'main');
}

async function afterReplacement({ page, click }) {
    const order = page.locator(first);
    const field = id => order.locator('#' + id);
    await order.getByText('Experiment controls', { exact: true }).click();
    await field('pause-save').click();
    await field('quantity').fill('26');
    await field('personalize').click();
    await field('save-order').click();
    await field('complete-save').waitFor();
    await click('replace-first');
    await order.locator('.inspector[data-record="2"][data-ready="1"]').waitFor();
    await page.waitForFunction(scope => !document.querySelector(scope + ' fieldset.business').inert, first);
    await field('external').click();
    await field('deferred').waitFor();
    assert.equal(await field('mode').innerText(), 'Saving');
    assert.equal(await field('active').innerText(), 'Default');
    await field('complete-save').click();
    await appliedOnce(page, first);
    assert.equal(await field('quantity').inputValue(), '7');
    assert.equal(await order.locator('.inspector').getAttribute('data-record'), '2');
}

// Exercise the browser's real association rules. Scoped input locators alone
// cannot detect a label or ARIA reference that resolves to the other screen.
async function assertAssociations(page) {
    const issues = await page.evaluate(() => {
        const ids = new Set();
        const problems = [];
        for (const element of document.querySelectorAll('[id]')) {
            if (ids.has(element.id)) problems.push('Duplicate ' + element.id);
            ids.add(element.id);
        }
        for (const scope of document.querySelectorAll('[data-owner]')) {
            for (const label of scope.querySelectorAll('label[for]')) {
                if (!label.control || !scope.contains(label.control))
                    problems.push('Misplaced label ' + label.htmlFor);
            }
            for (const element of scope.querySelectorAll('[aria-describedby], [aria-labelledby]')) {
                for (const attribute of ['aria-describedby', 'aria-labelledby']) {
                    for (const id of (element.getAttribute(attribute) || '').split(/\s+/).filter(Boolean)) {
                        if (!scope.contains(document.getElementById(id))) problems.push('Misplaced reference ' + id);
                    }
                }
            }
        }
        return problems;
    });
    assert.deepEqual(issues, []);
}

async function labelActivation({ page, click }) {
    const a = page.locator(first);
    const b = page.locator('[data-owner="second"]');
    const quantity = '[data-item="quantity"] input';
    const label = '[data-item="quantity"] label';
    await a.locator(quantity + ':enabled').waitFor();
    await b.locator(quantity + ':enabled').waitFor();
    for (const order of [a, b]) {
        await order.locator(label).click();
        assert.equal(await order.locator(quantity).evaluate(editor => editor === document.activeElement), true);
    }
    await page.keyboard.press('Control+a');
    await page.keyboard.type('31');
    await page.keyboard.press('Tab');
    await page.waitForFunction(() => document.querySelector('[data-owner="second"] [id$="model-quantity"]').innerText === '31');
    assert.equal(await a.locator(quantity).inputValue(), '7');
    assert.equal(await a.locator('[id$="model-quantity"]').innerText(), '7');
    assert.equal(await b.locator(quantity).inputValue(), '31');
    await click('toggle-first');
    await a.locator(quantity).waitFor({ state: 'detached' });
    await click('toggle-first');
    await a.locator(quantity + ':enabled').waitFor();
    await b.locator(label).click();
    assert.equal(await b.locator(quantity).evaluate(editor => editor === document.activeElement), true);
    await assertAssociations(page);
}

async function composedAssociations({ page }) {
    const a = page.locator(first);
    const b = page.locator('[data-owner="second"]');
    await a.locator('[data-item="carrier"] input:enabled').waitFor();
    await b.getByText('Use Radzen for carrier', { exact: true }).click();
    const carrier = b.locator('[data-item="carrier"]');
    await carrier.locator('input.rz-textbox:enabled').waitFor();
    await carrier.locator('label').click();
    assert.equal(await carrier.locator('input').evaluate(editor => editor === document.activeElement), true);
    await assertAssociations(page);
    for (const order of [a, b]) {
        await order.locator('[data-item="quantity"] input').fill('14');
        await order.getByRole('button', { name: 'Personalize', exact: true }).click();
        await order.getByRole('button', { name: 'Keep editing' }).waitFor();
    }
    await assertAssociations(page);
    for (const order of [a, b]) {
        await order.getByRole('button', { name: 'Discard changes', exact: true }).click();
        await order.getByRole('button', { name: 'Save layout', exact: true }).waitFor();
    }
    await assertAssociations(page);
    const json = await b.locator('textarea[readonly]').inputValue();
    assert.equal(JSON.parse(json).components.quantity.widthPercent, 100);
    assert.equal(await b.locator('[data-item="quantity"]').getAttribute('data-width'), '100');
    assert.equal(await a.locator('[data-item="quantity"]').getAttribute('data-width'), '75');
}

async function pairedAssociations({ page }) {
    for (const owner of ['order', 'checklist']) {
        const scope = page.locator('[data-owner="' + owner + '"]');
        await scope.locator('form input:enabled:visible').first().waitFor();
        await scope.getByRole('button', { name: 'Personalize', exact: true }).click();
        await scope.getByRole('button', { name: 'Save layout', exact: true }).waitFor();
    }
    await assertAssociations(page);
}

const suites = {
    identity: [
        ['Labels follow the intended order before and after remount', '/isolation', labelActivation],
        ['Native and Radzen label targets remain local with two previews', '/isolation', composedAssociations],
        ['Order and checklist controls have distinct IDs', '/paired', pairedAssociations]
    ],
    prompts: promptCases,
    delivery: [
        ['Apply the latest startup layout when the guard becomes ready', '/', duringStartup],
        ['Apply a waiting layout when the previous record finishes saving', '/isolation', afterReplacement]
    ]
};

run(process.argv[2] ? suites[process.argv[2]] : Object.values(suites).flat());
