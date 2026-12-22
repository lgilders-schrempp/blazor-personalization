const assert = require('node:assert/strict');
const home = ['customer', 'quantity', 'memo', 'arrival', 'carrier', 'auto'];
const moved = ['arrival', 'customer', 'quantity', 'memo', 'carrier', 'auto'];
const metrics = page => page.locator('#metrics').evaluate(el => ({ ...el.dataset }));
const frame = page => page.evaluate(() => new Promise(resolve =>
    requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
const capture = async page => Object.fromEntries(await Promise.all(home.map(async id =>
    [id, await page.locator('#' + id).elementHandle()])));

async function expectNodes(page, prior, replaced = []) {
    const changed = await page.evaluate(nodes => Object.keys(nodes)
        .filter(id => !nodes[id].isConnected || document.getElementById(id) !== nodes[id]), prior);
    assert.deepEqual(changed.sort(), [...replaced].sort());
}

async function placed(page, cross) {
    await page.waitForFunction(({ id, group }) => {
        const item = document.querySelector('[data-item="' + id + '"]');
        const target = document.querySelector('[data-group="' + group + '"]');
        return item && target && (target.contains(item) || item.slot === target.dataset.zone);
    }, { id: 'arrival', group: cross ? 'details' : 'shipping' });
    await frame(page);
    assert.deepEqual(await page.locator('[data-sivas-item][data-item]').evaluateAll(items =>
        items.map(el => el.dataset.item)), cross ? moved : home);
}

module.exports = { home, moved, metrics, frame, capture, expectNodes, placed };
