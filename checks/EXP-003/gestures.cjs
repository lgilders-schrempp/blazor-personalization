const assert = require('node:assert/strict');

// Delay the call itself so cancellation and stale completions exercise the real .NET owner.
async function observe(page) {
    await page.route(url => url.pathname.endsWith('/SelectionLayer.razor.js') && !url.searchParams.has('original'),
        route => route.fulfill({
            contentType: 'text/javascript',
            body: `
                import { connect as original } from './SelectionLayer.razor.js?original';
                const probe = globalThis.gestureProbe = { calls: [] };
                export function connect(element, receiver) {
                    return original(element, {
                        async invokeMethodAsync(name, ...args) {
                            probe.calls.push(name);
                            const send = () => receiver.invokeMethodAsync(name, ...args);
                            if (name === 'EndGesture') {
                                probe.repeat = send;
                                if (probe.hold) {
                                    probe.hold = false;
                                    await new Promise(resolve => probe.release = resolve);
                                    return probe.result = await send();
                                }
                            }
                            if (name === 'CancelGesture') probe.cancelled = true;
                            return send();
                        }
                    });
                }
            `
        }));
}

async function FractionalResize({ page, controls, click, wait, width, read }) {
    await controls();
    await page.selectOption('#rule', 'fractional');
    await wait('resolutions', 2);
    await click('personalize');
    const handle = page.locator('[data-resize-item=quantity]');
    const item = page.locator('form [data-item=quantity]');
    await handle.waitFor();
    const box = await handle.boundingBox();
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await page.mouse.move(box.x + 200, box.y + box.height / 2, { steps: 15 });
    await page.waitForFunction(() => document.querySelector('[data-feedback]').textContent === '60.25%');
    await width('quantity', 60.25);
    assert.deepEqual(await page.evaluate(() => gestureProbe.calls), ['BeginGesture']);
    assert.equal(await item.getAttribute('data-width'), '45');
    await page.mouse.up();
    await wait('resolutions', 3);
    await width('quantity', 60.25);
    assert.equal(await page.evaluate(() => gestureProbe.repeat()), false, 'A duplicate completion has no owner');
    await handle.press('ArrowLeft');
    await wait('resolutions', 4);
    await width('quantity', 59.25);
    const second = await handle.boundingBox();
    await page.mouse.move(second.x + 5, second.y + 10);
    await page.mouse.down();
    await page.mouse.move(second.x - 350, second.y + 10);
    await page.mouse.up();
    await wait('resolutions', 5);
    await width('quantity', 25.5);
    assert.equal(await read('notifications'), '5 / 5');
    assert.equal(await read('changes'), '0 / 0');
    assert.equal(await read('submits'), '0 / 0');
}

async function CaptureLoss({ page, click, wait, read, width }) {
    await click('personalize');
    await wait('mode', 'Preview');
    const handle = page.locator('[data-resize-item=quantity]');
    await handle.waitFor();
    for (const reason of ['pointercancel', 'release']) {
        await handle.evaluate(button => button.addEventListener('pointerdown', e => {
            gestureProbe.pointer = e.pointerId;
            gestureProbe.cancelled = false;
        }, { once: true }));
        const box = await handle.boundingBox();
        await page.mouse.move(box.x + 5, box.y + 12);
        await page.mouse.down();
        await page.mouse.move(box.x - 100, box.y + 12);
        await page.locator('[data-feedback]:visible').waitFor();
        await handle.evaluate((button, reason) => {
            const pointerId = gestureProbe.pointer;
            if (reason === 'release') button.releasePointerCapture(pointerId);
            else button.dispatchEvent(new PointerEvent('pointercancel', { bubbles: true, pointerId }));
        }, reason);
        await page.mouse.move(box.x - 120, box.y + 12);
        await page.waitForFunction(() => gestureProbe.cancelled &&
            !document.querySelector('.property-panel fieldset').disabled);
        await page.mouse.up();
        await page.locator('[data-feedback]').waitFor({ state: 'hidden' });
        await width('quantity', 75);
        assert.equal(await read('resolutions'), '1');
    }
    assert.equal(await read('submits'), '0 / 0');
    assert.equal(await read('changes'), '0 / 0');
}

async function LateDrop({ page, click, wait, order, read }) {
    await click('personalize');
    await wait('mode', 'Preview');
    const handle = page.locator('[data-move-item=quantity]');
    await handle.waitFor();
    const before = await order();
    const start = await handle.boundingBox();
    const header = await page.locator('form [data-group=shipping] h2').boundingBox();
    await page.evaluate(() => { gestureProbe.hold = true; });
    await page.mouse.move(start.x + start.width / 2, start.y + start.height / 2);
    await page.mouse.down();
    await page.mouse.move(header.x + 30, header.y + 5);
    await page.locator('[data-feedback]:visible').waitFor();
    await page.mouse.up();
    await page.waitForFunction(() => !!gestureProbe.release);
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => gestureProbe.cancelled &&
        !document.querySelector('.property-panel fieldset').disabled);

    // A later panel edit belongs to the same preview. The cancelled callback must not supersede it.
    const input = page.locator('[data-edit=width]');
    await input.fill('35');
    await input.press('Enter');
    await wait('resolutions', 2);
    await page.evaluate(() => gestureProbe.release());
    await page.waitForFunction(() => gestureProbe.result === false);
    assert.equal(await order(), before);
    assert.equal(await page.locator('#quantity').count(), 1);
    assert.equal(await read('notifications'), '2 / 2');
    assert.deepEqual(JSON.parse(await page.locator('#generated-json').inputValue()),
        { version: 1, components: { quantity: { widthPercent: 35 } } });
    assert.equal(await read('changes'), '0 / 0');
    assert.equal(await read('submits'), '0 / 0');
}

module.exports = { observe, checks: [FractionalResize, CaptureLoss, LateDrop] };
