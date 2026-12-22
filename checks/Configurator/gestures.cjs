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

// Use the rendered field rectangle to exercise the actual pointer targets.
async function FieldHitbox({ page, click, wait, read, order, width }) {
    await click('personalize');
    await wait('mode', 'Preview');
    const original = await order();
    const body = page.locator('[data-select-item=quantity]');
    const edge = page.locator('[data-resize-item=quantity]');
    await body.waitFor();
    const field = await page.locator('form [data-item=quantity]').boundingBox();
    const right = Math.floor(field.x + field.width);
    const y = Math.floor(field.y + field.height / 2);
    const panel = page.locator('.property-panel[data-field=quantity] fieldset');
    const calls = () => page.evaluate(() => gestureProbe.calls);
    const appearance = control => control.evaluate(button => {
        const css = getComputedStyle(button);
        return { cursor: css.cursor, outline: css.borderTopColor, background: css.backgroundColor, shadow: css.boxShadow };
    });

    assert.equal(await body.getAttribute('data-move-item'), 'quantity');
    const idle = await appearance(body);
    const idleEdge = await appearance(edge);
    assert.equal(idleEdge.background, 'rgba(0, 0, 0, 0)');
    assert.equal(idleEdge.shadow, 'none');
    for (const row of [Math.ceil(field.y) + 2, y, Math.floor(field.y + field.height) - 2]) {
        await page.mouse.move(right - 9, row);
        const hover = await appearance(body);
        assert.equal(hover.cursor, 'grab');
        assert.notEqual(hover.outline, idle.outline);
        assert.equal((await appearance(edge)).shadow, idleEdge.shadow);
        await page.mouse.move(right - 3, row);
        assert.equal((await appearance(edge)).cursor, 'ew-resize');
        assert.notEqual((await appearance(edge)).shadow, idleEdge.shadow);
    }

    // Slight movement on the edge is still selection, even if released over the body.
    await page.mouse.move(right - 6, y);
    await page.mouse.down();
    await page.mouse.move(right - 10, y);
    await page.mouse.up();
    await panel.waitFor();
    assert.equal(await body.getAttribute('aria-pressed'), 'true');
    assert.deepEqual(await calls(), []);

    await page.locator('[data-select-item=carrier]').click();
    await page.locator('.property-panel[data-field=carrier]').waitFor();
    const x = Math.floor(field.x + field.width / 3);
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + 4, y);
    await page.mouse.up();
    await panel.waitFor();
    assert.deepEqual(await calls(), []);
    assert.equal(await read('resolutions'), '1');

    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + 4, y);
    assert.deepEqual(await calls(), []);
    assert.ok(await panel.isEnabled());
    await page.mouse.move(x + 5, y);
    await page.locator('form [data-group=shipping].is-allowed-target').waitFor();
    assert.deepEqual(await calls(), ['BeginGesture']);
    await page.keyboard.press('Escape');
    await page.mouse.up();
    await page.waitForFunction(() => gestureProbe.cancelled && !document.querySelector('.property-panel fieldset').disabled);

    // The full height of the edge is active. The threshold counts from pointer-down.
    const top = Math.ceil(field.y) + 3;
    await page.mouse.move(right - 4, top);
    await page.mouse.down();
    await page.mouse.move(right - 8, top);
    assert.deepEqual(await calls(), ['BeginGesture', 'CancelGesture']);
    await page.mouse.move(right - 9, top);
    await panel.and(page.locator('[disabled]')).waitFor();
    assert.deepEqual(await calls(), ['BeginGesture', 'CancelGesture', 'BeginGesture']);
    await page.mouse.move(right - 4 - field.width / 3, top);
    await page.locator('[data-feedback]:visible').waitFor();
    await width('quantity', 50);
    await page.mouse.up();
    await wait('notifications', '2 / 2');
    assert.equal(await order(), original);
    assert.equal(await read('changes'), '0 / 0');
    assert.equal(await read('submits'), '0 / 0');
}

async function PendingPress({ page, click, wait, read, order, controls }) {
    await controls();
    await click('personalize');
    await wait('mode', 'Preview');
    const body = page.locator('[data-select-item=quantity]');
    await body.waitFor();
    const original = await order();
    const box = await body.boundingBox();
    const x = Math.round(box.x + box.width / 2);
    const y = Math.round(box.y + box.height / 2);
    for (const reason of ['escape', 'change']) {
        await page.mouse.move(x, y);
        await page.mouse.down();
        await page.mouse.move(x + 3, y);
        if (reason === 'escape') {
            await page.keyboard.press('Escape');
        } else {
            await page.locator('#rule').evaluate(rule => {
                rule.value = 'no-resize';
                rule.dispatchEvent(new Event('change', { bubbles: true }));
            });
            await wait('notifications', '2 / 2');
        }
        await page.mouse.move(x + 18, y);
        await page.mouse.up();
        assert.deepEqual(await page.evaluate(() => gestureProbe.calls), []);
        assert.equal(await body.getAttribute('aria-pressed'), 'false');
        assert.equal(await order(), original);
        await wait('mode', 'Preview');
    }

    // A group veto removes just the resize zone. Its last pixels still move the field.
    const carrier = page.locator('[data-select-item=carrier]');
    assert.equal(await page.locator('[data-resize-item=carrier]').count(), 0);
    const target = await carrier.boundingBox();
    await page.mouse.move(target.x + target.width - 3, target.y + target.height / 2);
    await page.mouse.down();
    await page.mouse.move(target.x + target.width - 15, target.y + target.height / 2);
    await page.locator('.property-panel[data-field=carrier] fieldset[disabled]').waitFor();
    assert.deepEqual(await page.evaluate(() => gestureProbe.calls), ['BeginGesture']);
    await page.mouse.up();
    await page.waitForFunction(() => gestureProbe.cancelled);
    await body.click();
    await page.locator('.property-panel[data-field=quantity]').waitFor();
    assert.equal(await read('resolutions'), '2');
    assert.equal(await order(), original);
}

async function overlayRecovery(ctx, failure) {
    const { page, click, wait, read, order } = ctx;
    const before = await order();
    const firstImport = url => url.pathname.endsWith('/SelectionLayer.razor.js') && !url.search;
    const connectFailure = `
        import { connect as original } from './SelectionLayer.razor.js?original';

        let prior;
        export function connect(...args) {
            const connection = original(...args);
            if (!prior) {
                prior = connection;
                throw new Error('Selection connection reply interrupted');
            }
            window.sameSelectionConnection = connection === prior;
            return connection;
        }
    `;
    await page.route(firstImport, route => route.fulfill({
        contentType: 'text/javascript',
        body: failure === 'connect' ? connectFailure : 'throw new Error("Selection import interrupted");'
    }));
    await click('personalize');
    await page.locator('[data-selection-unavailable]').waitFor();
    assert.equal(await order(), before);
    assert.ok(await page.locator('form #submit').isDisabled());

    if (failure !== 'cancel') {
        await page.locator('[data-selection-retry]').click();
        await page.locator('[data-selection-unavailable]').waitFor({ state: 'detached' });
        const handle = page.locator('[data-select-item=reference]');
        await handle.waitFor();
        await handle.press('Alt+ArrowUp');
        await page.locator('form [data-item=reference][data-order="3"]').waitFor();
        await wait('notifications', '2 / 2');
        if (failure === 'connect') assert.equal(await page.evaluate(() => window.sameSelectionConnection), true);
    }

    await click('cancel-layout');
    await wait('mode', 'Editing');
    await page.locator('fieldset[aria-label="Order fields"]:enabled:not([inert])').waitFor();
    assert.equal(await read('accepted'), 'Default');
    assert.equal(await order(), before);
    await click('submit');
    await wait('submits', '1 / 0');
}

async function OverlayImportRetry(ctx) {
    await overlayRecovery(ctx, 'import');
}

async function OverlayConnectRetry(ctx) {
    await overlayRecovery(ctx, 'connect');
}

async function OverlayCancel(ctx) {
    await overlayRecovery(ctx, 'cancel');
}

async function KeyboardGestureFocus({ page, click, wait }) {
    await page.locator('#personalize').press('Enter');
    const button = page.getByRole('button', { name: /^Select quantity$/i });
    await button.waitFor();
    await button.press('Enter');
    const selected = page.getByRole('button', { name: /^Select quantity$/i, pressed: true });
    const checkFocus = async () => {
        await selected.waitFor();
        assert.ok(await selected.evaluate(el => document.activeElement === el));
        const shortcuts = (await selected.getAttribute('aria-keyshortcuts')).split(' ');
        assert.deepEqual(new Set(shortcuts),
            new Set(['Alt+ArrowUp', 'Alt+ArrowDown', 'Alt+ArrowLeft', 'Alt+ArrowRight']));
    };
    await checkFocus();
    await page.keyboard.press('Alt+ArrowUp');
    const field = page.locator('form [data-item=quantity][data-order="1"]');
    await field.waitFor();
    await checkFocus();
    await page.keyboard.press('Alt+ArrowRight');
    await field.and(page.locator('[data-width="76"]')).waitFor();
    await checkFocus();
    await click('cancel-layout');
    await wait('mode', 'Editing');
    await page.locator('form [data-item=quantity][data-order="2"][data-width="75"]').waitFor();
    await page.waitForFunction(() => document.activeElement?.id === 'personalize');
}

module.exports = {
    observe,
    checks: [FieldHitbox, PendingPress, FractionalResize, CaptureLoss, LateDrop],
    recoveryChecks: [OverlayImportRetry, OverlayConnectRetry, OverlayCancel, KeyboardGestureFocus]
};
