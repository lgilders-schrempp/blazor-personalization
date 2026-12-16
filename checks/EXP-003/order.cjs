const assert = require('node:assert/strict');

// Wrap the real module only in this test page. Count JS invocations, including redundant
// reads that produce no resolution. A test can also delay a reply after the DOM was read.
async function observeReads(page) {
    await page.route(url => url.pathname.endsWith('/SivasScreen.razor.js') && !url.searchParams.has('original'),
        route => route.fulfill({
            contentType: 'text/javascript',
            body: `
                import { createReader as create } from './SivasScreen.razor.js?original';
                const probe = globalThis.orderProbe = { form: 0, other: 0 };
                export function createReader(registry) {
                    const reader = create(registry);
                    const read = reader.read.bind(reader);
                    reader.read = (markers, ...args) => {
                        probe[markers[0]?.closest('form') ? 'form' : 'other']++;
                        const result = read(markers, ...args);
                        if (!probe.hold) return result;
                        probe.hold = false;
                        return new Promise(resolve => {
                            probe.release = () => { delete probe.release; resolve(result); };
                        });
                    };
                    return reader;
                }
            `
        }));
}

async function counts(page, form, other) {
    const actual = await page.evaluate(() => [orderProbe.form, orderProbe.other]);
    assert.deepEqual(actual, [form, other], 'Order reads for form and other screens');
}

async function DeclarationOrderCache({ page, vendor, controls, click, wait, apply, read, width, order }) {
    await page.locator('#local-note').waitFor({ state: 'attached' });
    const initial = vendor ? 2 : 1; // Switching carrier implementations replaces a declaration.
    await counts(page, initial, 1);
    await page.focus('#reference');
    await page.keyboard.press('End');
    await page.keyboard.type('abcde');
    await page.keyboard.press('ArrowLeft');
    await page.keyboard.press('Tab');
    await page.waitForFunction(() => document.querySelector('.inspector').dataset.reference.endsWith('abcde'));
    await counts(page, initial, 1);

    // Settle the business edit first. A successful save also reuses the order cache.
    await click('submit');
    await wait('submits', '1 / 0');
    await controls();
    await click('reapply');
    await wait('mode', 'Preview');
    await apply('Resized');
    await width('quantity', 100);
    await apply('Combined');
    assert.match(await order(), /\| quantity tracking \|/);
    await click('readonly');
    await page.waitForFunction(() => document.getElementById('quantity').readOnly);
    for (const id of ['hide', 'revoke']) {
        await click(id);
        await page.locator('#quantity').waitFor({ state: 'detached' });
        await click(id);
        await page.locator('#quantity').waitFor();
    }
    await width('quantity', 40);
    await counts(page, initial, 1);

    // Replacing an editor with the same public ID still changes its marker identity.
    await click('vendor');
    await page.locator(vendor ? '#carrier:not(.rz-textbox)' : '#carrier.rz-textbox').waitFor();
    await counts(page, initial + 1, 1);
    const before = Number(await read('resolutions'));
    await click('reverse');
    await wait('resolutions', before + 1);
    await counts(page, initial + 2, 1);
}

// Hold a real declaration read while the previous editor is still on screen.
async function StructuralEditBarrier({ page, controls, click, quantity, vendor, wait, read }) {
    await controls();
    for (const id of ['parent', 'vendor']) {
        await page.evaluate(() => { orderProbe.hold = true; });
        await click(id);
        await page.waitForFunction(() => !!orderProbe.release);
        try {
            await quantity.focus();
            assert.ok(await page.locator('fieldset.business').first().evaluate(f => f.inert || f.disabled),
                'The previous editor must stay locked until its replacement is rendered');
            assert.equal(await quantity.evaluate(el => el === document.activeElement), false);
        } finally {
            await page.evaluate(() => orderProbe.release());
        }
        await page.waitForFunction(() => !document.querySelector('.business').inert &&
            !document.querySelector('.business').disabled);
        assert.equal(await quantity.evaluate(el => el.closest('[data-group]').dataset.group), 'shipping');
        if (id === 'vendor') {
            assert.equal(await page.locator('#carrier').evaluate(el => el.matches('.rz-textbox')), !vendor);
        }
    }

    // Replacing an editor with the same layout must release the lock without a new resolution.
    assert.equal(await read('resolutions'), '2');
    await quantity.fill('23');
    await page.keyboard.press('Tab');
    await wait('model-quantity', '23');
    assert.equal(await read('changes'), '1 / 0');
}

async function StructuralOrderChanges({ page, click, wait, width }) {
    // The registration page has the mixed declarations and a separate callback fixture.
    await page.locator('[data-item=q]').waitFor();
    await wait('count', 1);
    await counts(page, 0, 2);
    await click('rerender');
    await wait('iteration', 1);
    await click('switch');
    await wait('count', 2);
    await width('c', 40);
    await counts(page, 0, 2);

    let callbacks = 2, reads = 2;
    for (const [action, expected] of [
        ['insert', 'a middle b'], ['insert', 'a b'], ['toggle-b', 'a'], ['toggle-b', 'a b'],
        ['swap', 'right left'], ['swap', 'left right'],
        // A late keyed-move signal would publish the new widths once in the old order.
        ['swap-resize', 'right left'], ['swap-resize', 'left right']
    ]) {
        await click(action);
        await wait('count', ++callbacks);
        const group = action.startsWith('swap') ? 'keyed' : 'first';
        const items = page.locator('[data-group=' + group + '] [data-item]');
        assert.equal(await items.evaluateAll(nodes => nodes.map(n => n.dataset.item).join(' ')), expected);
        if (action === 'swap-resize') {
            assert.equal(await page.locator('[data-item=a]').getAttribute('data-width'),
                expected === 'right left' ? null : '50');
        }
        await counts(page, 0, ++reads);
    }
    await click('revoke');
    await page.locator('#c').waitFor({ state: 'detached' });
    await wait('count', ++callbacks);
    await counts(page, 0, reads);
}

async function PendingOrderRead({ page, click, wait, width, read }) {
    const holdToggle = async () => {
        await page.evaluate(() => { orderProbe.hold = true; });
        await click('insert');
        await page.waitForFunction(() => !!orderProbe.release);
    };
    const release = () => page.evaluate(() => orderProbe.release());
    await page.locator('[data-item=q]').waitFor();
    await wait('count', 1);
    await holdToggle();
    await click('switch');
    await click('rerender');
    await wait('iteration', 1);
    await release();
    await wait('count', 2);
    await width('a', 50);
    await page.locator('[data-item=middle]').waitFor();
    await counts(page, 0, 3);

    // Remove, then replace the item before the removal's read returns. The new marker
    // needs a fresh order read even though the declaration returns to the same shape.
    await holdToggle();
    await click('insert');
    await page.waitForFunction(() => orderProbe.other >= 5);
    await release();
    await click('rerender');
    await wait('iteration', 2);
    await click('swap');
    await page.locator('[data-group=keyed] [data-item=right]:first-child').waitFor();
    await page.locator('[data-item=middle]').waitFor();
    assert.equal(await read('count'), '3');
    await counts(page, 0, 6);
}

module.exports = {
    observeReads,
    editorChecks: [DeclarationOrderCache, StructuralEditBarrier],
    registrationChecks: [StructuralOrderChanges, PendingOrderRead]
};
