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

run(promptCases);
