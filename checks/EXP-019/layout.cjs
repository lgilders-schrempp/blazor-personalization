const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { home, moved, metrics, frame, capture, expectNodes, placed } = require('./common.cjs');

const widths = [320, 375, 390, 819, 820, 821, 1280, 1440];
const reference = new Map();

// Measure actual inputs and label ownership. The shadow tree only supplies boxes.
async function measure(page) {
    await frame(page);
    return page.evaluate(() => {
        const rect = node => {
            const { x, y, width, height } = node.getBoundingClientRect();
            return [x, y, width, height];
        };
        const items = [...document.querySelectorAll('[data-item]')].map(node => {
            const label = node.querySelector('label');
            const editor = node.querySelector('input');
            const bounds = node.getBoundingClientRect();
            const input = editor.getBoundingClientRect();
            return {
                id: node.dataset.item, box: rect(node), label: label?.control === editor,
                fits: input.left >= bounds.left - 1 && input.right <= bounds.right + 1 &&
                    input.width > 0 && editor.scrollWidth <= editor.clientWidth + 1
            };
        });
        const groups = [...document.querySelectorAll('[data-sivas-group]')].map(group =>
            rect(group.assignedSlot?.parentElement ?? group));
        return { items, groups, overflow: document.documentElement.scrollWidth > innerWidth + 1 };
    });
}

async function geometry({ page, adapter, mode, snapshots }) {
    const overflows = [];
    let identicalScreens = 0;
    for (const cross of [false, true]) {
        if (cross) {
            await page.click('#deliver');
            await placed(page, true);
            await page.click('#extra');
            await page.locator('[data-group=extra]').waitFor();
        }
        const original = await capture(page);
        for (const width of widths) {
            await page.setViewportSize({ width, height: 1180 });
            const { items, groups, overflow } = await measure(page);
            const key = [adapter, cross ? 'moved' : 'home', width].join('-');
            assert.deepEqual(items.map(i => i.id), cross ? moved : home);
            assert.deepEqual(items.filter(i => !i.label || !i.fits).map(i => i.id), [], key);
            assert.equal(groups.length, cross ? 3 : 2);
            if (overflow) overflows.push(width);
            const flatLimit = mode === 'flat' && cross && width > 820;
            assert.equal(overflow, flatLimit, key + ' horizontal overflow');
            if (width <= 820) assert.ok(groups[1][1] > groups[0][1] && groups[0][0] === groups[1][0]);
            else assert.ok(groups[1][0] > groups[0][0] && groups[1][1] === groups[0][1]);
            if (cross && !flatLimit) assert.ok(groups[2][1] > groups[1][1]);
            // Compare every boundary, including the automatic-width route and the
            // uneven rows after moving three fields in one direction and one back.
            const boxes = [...groups, ...items.map(i => i.box)].flat();
            if (mode === 'nested') reference.set(key, boxes);
            if (mode === 'slots') {
                const expected = reference.get(key);
                assert.ok(expected && boxes.length === expected.length &&
                    boxes.every((v, i) => Math.abs(v - expected[i]) <= 1), key + ' geometry');
            }
            if ([390, 821, 1440].includes(width)) {
                const image = await page.locator('[data-sivas-section]').screenshot({ animations: 'disabled' });
                fs.writeFileSync(path.join(snapshots, mode + '-' + key + '.png'), image);
                if (mode !== 'nested' && image.equals(fs.readFileSync(path.join(snapshots, 'nested-' + key + '.png'))))
                    identicalScreens++;
            }
            await expectNodes(page, original);
        }
    }
    return { widths: widths.length, overflows, identicalScreens: mode === 'nested' ? null : identicalScreens };
}

async function follow(page, direction, expected) {
    // Radzen's clear button and native date subfields can add real stops within a field.
    const forward = direction === 'Tab';
    const end = forward ? 'submit' : 'release';
    await page.focus(forward ? '#release' : '#submit');
    const visited = [];
    for (let i = 0; i < 32; i++) {
        await page.keyboard.press(direction);
        const item = await page.evaluate(() => {
            const active = document.activeElement;
            return active.closest('[data-item]')?.dataset.item ?? active.id;
        });
        if (item === end) {
            assert.deepEqual(visited, expected, direction);
            return;
        }
        if (visited.at(-1) !== item) visited.push(item);
    }
    assert.fail(direction + ' did not reach the other end of the form');
}

async function order({ page }) {
    for (const width of [390, 821, 1440]) {
        await page.setViewportSize({ width, height: 1060 });
        for (const cross of [true, false]) {
            await page.click('#deliver');
            await placed(page, cross);
            const expected = cross ? moved : home;
            const { items, groups } = await measure(page);
            assert.equal(await page.locator('[tabindex]').evaluateAll(nodes => nodes.some(el => el.tabIndex > 0)), false);
            const column = box => width <= 820 ? 0 : Number(box[0] > groups[1][0] - 10);
            const visual = [...items].sort((a, b) => column(a.box) - column(b.box) ||
                a.box[1] - b.box[1] || a.box[0] - b.box[0]);
            assert.deepEqual(visual.map(i => i.id), expected, 'visual reading order');
            assert.ok(items.every(i => i.label));
            assert.deepEqual(await page.locator('[data-sivas-group] h2').allTextContents(),
                ['Order details', 'Delivery']);
            await follow(page, 'Tab', expected);
            await follow(page, 'Shift+Tab', [...expected].reverse());
        }
    }
}

async function drag(page, from, to) {
    const x = from.x + from.width / 2;
    const y = from.y + from.height / 2;
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + 7, y);
    await page.mouse.move(to.x, to.y, { steps: 5 });
}

async function tools({ page, mode }) {
    await page.setViewportSize({ width: 1440, height: 1100 });
    await page.click('#extra');
    await page.locator('[data-group=extra]').waitFor();
    await page.click('#enter');
    const select = page.locator('[data-select-item=customer]');
    const slot = page.locator('[data-item=customer]');
    await select.waitFor();
    const original = await capture(page);
    assert.ok(await page.isDisabled('#submit'));
    await select.press('Alt+ArrowLeft');
    await page.locator('[data-item=customer][data-width="99"]').waitFor();
    await select.press('Alt+ArrowDown');
    await page.locator('[data-item=customer][data-order="2"]').waitFor();
    await expectNodes(page, original);
    await frame(page);
    const edge = await page.locator('[data-resize-item=customer]').boundingBox();
    await drag(page, edge, { x: edge.x - 70, y: edge.y + edge.height / 2 });
    await page.mouse.up();
    await page.waitForFunction(() => Number(document.querySelector('[data-item=customer]').dataset.width) < 95);
    await expectNodes(page, original);
    // Move back before Quantity by pointer, after reordering by keyboard.
    await frame(page);
    const previous = await page.locator('[data-item=quantity]').boundingBox();
    await drag(page, await select.boundingBox(), { x: previous.x + 3, y: previous.y + previous.height / 2 });
    await page.locator('[data-insertion]').waitFor();
    await page.mouse.up();
    await page.locator('[data-item=customer][data-order="1"]').waitFor();
    await expectNodes(page, original);
    // Flat columns cannot show the third group on a wide viewport.
    if (mode === 'flat') await page.setViewportSize({ width: 810, height: 1320 });
    await frame(page);
    const target = await page.locator('[data-group=extra] h2').boundingBox();
    await drag(page, await select.boundingBox(), { x: target.x + 12, y: target.y + 8 });
    await page.locator('[data-insertion]').waitFor();
    assert.ok(await page.locator('[data-group=extra]').evaluate(el => el.classList.contains('is-allowed-target')));
    await page.mouse.up();
    await page.waitForFunction(() => JSON.parse(document.querySelector('#layout').textContent).components.customer?.container === 'extra');
    await frame(page);
    const box = await slot.boundingBox();
    const overlay = await select.boundingBox();
    assert.ok(Math.abs(box.x - overlay.x) <= 1 && Math.abs(box.y - overlay.y) <= 1);
    await expectNodes(page, original, mode === 'nested' ? ['customer'] : []);
    await select.click();
    await page.locator('[data-field=customer] [data-edit=group]').selectOption('details');
    await page.waitForFunction(() => JSON.parse(document.querySelector('#layout').textContent).components.customer?.container !== 'extra');
    await page.click('#cancel');
    await placed(page, false);
    assert.equal((await metrics(page)).count, '0');
}

async function popup({ page, mode, adapter }) {
    const prior = await capture(page);
    if (adapter === 'native') {
        await page.click('#cross');
        await placed(page, true);
        assert.ok(await page.isDisabled('#arrival'));
        await page.click('#accept');
        await page.locator('#arrival:enabled').waitFor();
        await page.fill('#arrival', '2026-12-24');
        await page.press('#arrival', 'Tab');
    } else {
        const button = page.locator('[data-item=arrival] [aria-controls][aria-haspopup=dialog]');
        const id = await button.getAttribute('aria-controls');
        await button.click();
        await page.locator('[id="' + id + '"]').waitFor();
        await page.locator('#cross').evaluate(el => el.click());
        await placed(page, true);
        await page.waitForFunction(id => {
            const panel = document.getElementById(id);
            return !panel?.getClientRects().length || !!panel.closest('[inert]');
        }, id);
        await page.click('#accept');
        await page.locator('#arrival:enabled').waitFor();
        assert.equal((await button.getAttribute('aria-controls')) === id, mode !== 'nested');
        await button.click();
        const active = await button.getAttribute('aria-controls');
        await page.locator('[id="' + active + '"] [id$="-day-2026-12-24"]').click();
    }
    await expectNodes(page, prior, mode === 'nested' ? ['customer', 'quantity', 'memo', 'arrival'] : []);
    await page.click('#submit');
    await page.locator('[data-saved="1"][data-date="2026-12-24"]').waitFor();
}

module.exports = { geometry, order, tools, popup };
