const assert = require('node:assert/strict');

async function denseMovement({ page, click }, singleGroup) {
    if (singleGroup) await page.locator('#single-group').check();
    await click('mount-dense-movement');
    const fixture = page.locator('[data-dense-movement]');
    const overlay = fixture.locator('[data-movement]');
    const buttons = overlay.locator('[data-move-item]');
    await fixture.locator('fieldset [data-item]').nth(399).waitFor({ state: 'attached', timeout: 20000 });
    await fixture.locator('#personalize').click();
    await buttons.nth(399).waitFor({ state: 'attached', timeout: 20000 });
    assert.equal(await buttons.count(), 400);

    const data = await overlay.evaluate((node, singleGroup) => {
        const { slots, targets } = JSON.parse(node.dataset.movement);
        const buttons = [...node.querySelectorAll('[data-move-item]')];
        const groups = new Set(Array.from({ length: 20 }, (_, i) => 'group' + i));
        const positions = (index, length) =>
            slots[index]?.length === length && slots[index].every((position, i) => position === i + 1);
        return {
            slots: slots.length,
            targets: targets.length,
            characters: buttons.reduce((total, { dataset }) =>
                total + dataset.positions.length + dataset.destinations.length, node.dataset.movement.length),
            valid: new Set(buttons.map(b => b.dataset.moveItem)).size === 400 && buttons.every(({ dataset }) => {
                const ids = JSON.parse(dataset.destinations);
                if (singleGroup) return positions(dataset.positions, 400) && ids.length === 0;
                const origin = 'group' + dataset.moveItem.slice('field'.length).split('-')[0];
                const destinations = ids.map(id => targets[id]);
                return positions(dataset.positions, 20) && destinations.length === 19 &&
                    new Set(destinations.map(target => target?.group)).size === 19 &&
                    destinations.every(target => groups.has(target?.group) && target.group !== origin &&
                        !target.error && positions(target.positions, 21));
            })
        };
    }, singleGroup);
    assert.ok(data.valid, JSON.stringify(data));
    if (singleGroup) {
        assert.equal(data.targets, 0);
        assert.equal(data.slots, 1);
    } else {
        assert.ok(data.slots <= 60 && data.targets <= 40 && data.characters < 120000, JSON.stringify(data));
    }

    const mover = fixture.locator('[data-move-item=field0-0]');
    await mover.waitFor({ timeout: 20000 });
    await mover.scrollIntoViewIfNeeded();
    if (singleGroup) {
        // The large single-group fixture also exercises pointer placement over a calculated edge.
        const from = await mover.boundingBox();
        const to = await fixture.locator('[data-item=field0-1]').boundingBox();
        assert.ok(from && to);
        await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
        await page.mouse.down();
        await page.mouse.move(to.x + to.width * 0.85, to.y + to.height / 2);
        await overlay.locator('[data-insertion]').waitFor();
        assert.equal(await overlay.locator('[data-feedback]').textContent(), 'Position 2');
        await page.mouse.up();
    } else {
        await mover.press('Alt+ArrowDown');
    }
    const moved = '[data-item=field0-0][data-order="2"]';
    await fixture.locator(moved).waitFor({ timeout: 20000 });
    await fixture.locator('#save-layout').click();
    await fixture.locator('fieldset:enabled ' + moved).waitFor();
    assert.equal(await fixture.locator('[data-move-item]').count(), 0);
}

async function SharedMovementTable(ctx) {
    await denseMovement(ctx, false);
}

async function DenseSingleGroupMove(ctx) {
    await denseMovement(ctx, true);
}

async function ProtectedArrival({ page, click }) {
    await click('mount-protected-movement');
    const fixture = page.locator('[data-protected-movement]');
    const moved = fixture.locator('[data-item=B]');
    await fixture.locator('#personalize').click();

    // A fragment without a label keeps its layout ID as the accessible fallback.
    const handle = fixture.getByRole('button', { name: 'Select B', exact: true });
    await handle.click();
    const panel = fixture.locator('.property-panel[data-field=B]');
    const group = panel.locator('[data-edit=group]');
    await group.waitFor();
    const before = await fixture.locator('[data-protected-export]').textContent();
    assert.equal(await group.inputValue(), 'g');
    assert.equal(await group.locator('option[value=h]').evaluate(option => option.disabled), true);
    assert.match(await group.locator('option[value=h]').getAttribute('title'), /protected/i);
    assert.equal(await group.locator('option[value=other]').evaluate(option => option.disabled), false);
    assert.equal(await handle.evaluate(el => {
        const { targets } = JSON.parse(el.closest('[data-movement]').dataset.movement);
        return JSON.parse(el.dataset.destinations).some(id => targets[id].group === 'h' && targets[id].error);
    }), true);

    // A delayed change event may still contain the unavailable destination.
    await group.evaluate(el => {
        el.value = 'h';
        el.dispatchEvent(new Event('change', { bubbles: true }));
    });
    await panel.getByRole('alert').waitFor();
    assert.equal(await group.inputValue(), 'g');
    assert.equal(await panel.locator('[data-effective=group]').getAttribute('data-group-name'), 'g');
    assert.equal(await panel.locator('[data-effective=group]').textContent(), 'Origin');
    assert.equal(await moved.evaluate(item => item.closest('[data-group]').dataset.group), 'g');

    const from = await handle.boundingBox();
    const target = fixture.locator('[data-group=h]');
    const to = await target.locator('h2').boundingBox();
    assert.ok(from && to);
    const x = from.x + from.width / 2;
    const y = from.y + from.height / 2;
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + 6, y);
    await panel.locator('fieldset:disabled').waitFor();
    await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2);
    await target.and(fixture.locator('.is-denied-target')).waitFor();
    assert.equal(await fixture.locator('[data-insertion]:visible').count(), 0);
    await page.mouse.up();
    await panel.locator('fieldset:enabled').waitFor();
    assert.equal(await moved.evaluate(item => item.closest('[data-group]').dataset.group), 'g');
    assert.equal(await fixture.locator('[data-protected-export]').textContent(), before);

    await group.selectOption('other');
    await fixture.locator('[data-group=other] [data-item=B]').waitFor();
    await fixture.locator('#save-layout').click();
    await fixture.locator('fieldset:enabled [data-group=other] [data-item=B]').waitFor();
    assert.equal(await moved.count(), 1);
    assert.equal(JSON.parse(await fixture.locator('[data-protected-export]').textContent()).components.B.container, 'other');
}

async function StandaloneLayoutRestrictions({ page, click }) {
    await click('mount-standalone-restrictions');
    for (const section of ['flat', 'preset']) {
        const first = page.locator('[data-section=' + section + '] [data-group=outer] [data-item=field]');
        await first.waitFor();
        assert.equal(await first.getAttribute('data-width'), '50');
        assert.equal(await first.getAttribute('data-order'), '1');
    }
    assert.equal(await page.locator('[data-section=flat] [data-group=outer] [data-item=second]')
        .getAttribute('data-order'), '2');
}

async function AutomaticFormIds({ page, click }) {
    await click('mount-scoped-forms');
    const original = page.locator('[data-form-scope=Original]');
    const input = original.locator('input:not([type=hidden])');
    await input.fill('Original draft');
    await input.press('Tab');
    const node = await input.elementHandle();

    async function checkIdsAndLabels(other) {
        const ids = await page.locator('[data-form-scope] [id]').evaluateAll(nodes => nodes.map(n => n.id));
        assert.equal(new Set(ids).size, ids.length);
        assert.equal(await input.getAttribute('id'), 'scoped-customer');
        assert.equal(await original.locator('#personalize').count(), 1);
        assert.ok(await node.evaluate(el => el.isConnected));
        for (const form of [original, other]) {
            const label = form.getByText('Customer', { exact: true });
            assert.ok(await label.evaluate(el => el.closest('[data-item]').contains(el.control)));
            await label.click();
            assert.ok(await form.locator('input:not([type=hidden])').evaluate(el => el === document.activeElement));
        }
    }

    for (let cycle = 0; cycle < 2; cycle++) {
        await click('prepend-form');
        const before = page.locator('[data-form-scope=Before]');
        await before.locator('input:enabled:not([type=hidden])').waitFor();
        await checkIdsAndLabels(before);
        await page.keyboard.type('Earlier');
        assert.equal(await input.inputValue(), 'Original draft');
        await click('prepend-form');
        await before.waitFor({ state: 'detached' });
    }

    await click('append-form');
    const after = page.locator('[data-form-scope=After]');
    await after.locator('input:enabled:not([type=hidden])').waitFor();
    await checkIdsAndLabels(after);
    await after.locator('[id$=personalize]').click();
    const handle = after.locator('[data-select-item=scoped-customer]');
    await handle.waitFor();
    await handle.press('Alt+ArrowRight');
    await after.locator('[data-item=scoped-customer][data-width="51"]').waitFor();
    assert.ok(await original.locator('#personalize').isEnabled());
    await after.locator('[id$=save-layout]').click();
    await after.locator('[data-sivas-business]:enabled [data-item=scoped-customer][data-width="51"]').waitFor();
    await original.locator('[data-sivas-business]:enabled [data-item=scoped-customer][data-width="50"]').waitFor();
    await checkIdsAndLabels(after);
    assert.equal(await input.inputValue(), 'Original draft');
}

async function WithdrawnConfiguratorDrag({ page, click }) {
    await page.setViewportSize({ width: 1440, height: 1100 });
    await click('mount-scoped-forms');
    await click('prepend-form');

    const before = page.locator('[data-form-scope=Before]');
    const original = page.locator('[data-form-scope=Original]');
    const originalOrder = ['scoped-customer', 'scoped-reference'];
    const order = form => form.locator('[data-item]').evaluateAll(items => items.map(el => el.dataset.item));
    const move = form => form.locator('[data-move-item=scoped-reference]');
    const target = form => form.locator('[data-item=scoped-customer]');
    const insertion = form => form.locator('[data-insertion]');

    async function enter(form) {
        await form.locator('[id$=personalize]').click();
        await move(form).waitFor();
    }

    async function drag(from, to) {
        await move(from).scrollIntoViewIfNeeded();
        const origin = await move(from).boundingBox();
        const destination = await target(to).boundingBox();
        assert.ok(origin && destination);
        const x = origin.x + origin.width / 2;
        const y = origin.y + origin.height / 2;
        await page.mouse.move(x, y);
        await page.mouse.down();
        await page.mouse.move(x + 6, y);
        await from.locator('.property-panel fieldset:disabled').waitFor();
        await page.mouse.move(destination.x + destination.width * 0.15, destination.y + destination.height / 2);
    }

    await enter(original);
    await enter(before);
    await drag(before, original);
    assert.equal(await page.locator('[data-insertion]:visible').count(), 0);

    // Remove the owner while its pointer is still held over the second form.
    await page.locator('#prepend-form').evaluate(button => button.click());
    await before.waitFor({ state: 'detached' });
    await page.mouse.up();
    assert.deepEqual(await order(original), originalOrder);
    await move(original).press('Alt+ArrowUp');
    await original.locator('[data-item=scoped-reference][data-order="1"]').waitFor();

    await click('prepend-form');
    await enter(before);
    assert.deepEqual(await order(before), originalOrder);
    await drag(before, before);
    await insertion(before).waitFor();
    await page.mouse.up();
    await before.locator('[data-item=scoped-reference][data-order="1"]').waitFor();
    for (const form of [before, original]) {
        await form.locator('[id$=cancel-layout]').click();
        await form.locator('[data-sivas-business]:enabled:not([inert])').waitFor();
        assert.deepEqual(await order(form), originalOrder);
    }
}

module.exports = [SharedMovementTable, DenseSingleGroupMove, ProtectedArrival, StandaloneLayoutRestrictions,
    AutomaticFormIds, WithdrawnConfiguratorDrag];
