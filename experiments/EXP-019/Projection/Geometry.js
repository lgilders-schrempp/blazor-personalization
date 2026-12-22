// In both projections the header owns the logical group and width marker.
// The nested control uses the existing DOM paths.
function expGroup(item) {
    const parent = item.parentElement;
    if (!parent.matches('sivas-board')) return item.closest('[data-sivas-group]');
    return [...parent.children].find(header => header.dataset.zone === item.slot);
}

function expFields(item) {
    return item && expGroup(item)?.querySelector(':scope > [data-sivas-fields]');
}

function expMembers(container) {
    const header = container?.parentElement;
    if (!header?.dataset.zone) return Array.from(container?.children ?? []);
    return [...header.parentElement.children].filter(item => item.slot === header.dataset.zone);
}

function expBounds(group) {
    const card = group.assignedSlot?.parentElement;
    if (card) return card.getBoundingClientRect();
    const rect = group.getBoundingClientRect();
    if (!group.dataset.zone) return rect;
    const bottom = Math.max(rect.bottom, ...expMembers(group.lastElementChild)
        .map(item => item.getBoundingClientRect().bottom));
    return new DOMRect(rect.x, rect.y, rect.width, bottom - rect.y);
}
