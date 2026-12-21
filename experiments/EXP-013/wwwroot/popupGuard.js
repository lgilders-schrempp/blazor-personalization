// One application owner per business region. Activation can occur before
// MutationObserver delivery, so each event also checks the actual lock.
const owners = new WeakMap();

export function connect(surface) {
    const root = surface.querySelector('[data-sivas-business]');
    if (!root) throw new Error('Missing shipment fields.');
    if (owners.has(root)) throw new Error('Business fields already protected.');
    const moved = new WeakSet();
    const dismissals = new WeakSet();
    const held = new Map();
    const listeners = new AbortController();
    const watch = new MutationObserver(sync);
    const closing = new MutationObserver(sync);
    const removed = new MutationObserver(() => {
        if (!surface.isConnected || !root.isConnected) dispose();
    });
    let disposed = false;

    // The related list can be nested inside a detached panel. Accept a
    // search field as a second witness only if it controls the very same list.
    function filterOwnsList(panel, target) {
        if (target.role !== 'listbox' || panel.querySelector('[data-sivas-content]')) return false;
        const filters = panel.querySelectorAll('input[role=combobox][aria-controls]');
        return filters.length === 1 && filters[0].getAttribute('aria-controls') === target.id;
    }

    // Only expand a nested target to a body child with evidence of ownership.
    function* panels() {
        for (const trigger of root.querySelectorAll('[aria-haspopup][aria-controls]')) {
            const id = trigger.getAttribute('aria-controls');
            const target = document.getElementById(id);
            if (!target || target.role !== trigger.getAttribute('aria-haspopup') || root.contains(target)) continue;
            const panel = target.closest('body > *');
            if (panel && (panel === target || moved.has(panel) || filterOwnsList(panel, target))) yield panel;
        }
    }

    // Recreating a list can erase its focused search. Use the existing
    // unsettled-input contract until the user clears or leaves that field.
    function searchState() {
        const notice = root.querySelector('[data-popup-search]');
        if (!notice) return;
        const field = document.activeElement;
        const pending = field?.matches('input[role=combobox][aria-controls]') &&
            field.value.length > 0 && [...panels()].some(panel => panel.contains(field));
        notice.toggleAttribute('data-sivas-unsettled', !!pending);
        notice.hidden = !pending;
    }

    function locked() {
        return root.inert || root.disabled;
    }

    function remember(records) {
        for (const record of records) {
            if (!root.contains(record.target)) continue;
            for (const node of record.removedNodes)
                if (node.nodeType === Node.ELEMENT_NODE) moved.add(node);
        }
    }

    function sync(records) {
        if (disposed) return;
        remember(records);
        if (!locked()) {
            searchState();
            release();
            return;
        }
        for (const panel of panels()) {
            if (held.has(panel) || panel.inert) continue;
            // Block first. Escape asks the popup to close through its own
            // handler, without bubbling to a surrounding application dialog.
            panel.inert = true;
            const ownership = new MutationObserver(() => {
                ownership.disconnect();
                held.delete(panel);
            });
            ownership.observe(panel, { attributeFilter: ['inert'] });
            held.set(panel, ownership);
            if (panel.getClientRects().length) {
                const escape = new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', cancelable: true });
                dismissals.add(escape);
                panel.dispatchEvent(escape);
            }
        }
    }

    // A portal can still accept events after the form unlocks. A collapsed
    // trigger with a visible panel is still dismissing. Keep that panel inert.
    function dismissing(panel) {
        if (!panel.isConnected || !panel.getClientRects().length) return false;
        for (const trigger of root.querySelectorAll('[aria-controls][aria-expanded="false"]')) {
            const target = document.getElementById(trigger.getAttribute('aria-controls'));
            if (target && panel.contains(target)) return true;
        }
        return false;
    }

    function release(force = false) {
        closing.disconnect();
        for (const [panel, ownership] of held) {
            if (!force && dismissing(panel)) {
                closing.observe(panel, { attributes: true, attributeFilter: ['class', 'style', 'hidden'] });
                continue;
            }
            held.delete(panel);
            const changed = ownership.takeRecords().length > 0;
            ownership.disconnect();
            if (!changed) panel.inert = false;
        }
    }

    // Synchronous dispatch can beat MutationObserver delivery. Do not rely
    // on inert alone for programmatic activation or keyboard events.
    function guard(event) {
        if (dismissals.has(event) || (!locked() && !held.size)) return;
        const records = watch.takeRecords();
        if (records.length) sync(records);
        const protectedPanels = locked() ? new Set([...held.keys(), ...panels()]) : held.keys();
        for (const panel of protectedPanels) {
            if (!panel.contains(event.target)) continue;
            event.preventDefault();
            event.stopImmediatePropagation();
            break;
        }
    }

    function dispose() {
        if (disposed) return;
        disposed = true;
        watch.disconnect();
        removed.disconnect();
        owners.delete(root);
        listeners.abort();
        release(true);
    }

    for (const name of ['pointerdown', 'mousedown', 'click', 'beforeinput', 'input',
        'change', 'keydown', 'keyup', 'compositionstart', 'compositionend'])
        window.addEventListener(name, guard, { capture: true, signal: listeners.signal });
    for (const name of ['focusin', 'focusout', 'input'])
        window.addEventListener(name, searchState, { capture: true, signal: listeners.signal });
    // A portal can be attached after the business region has already locked.
    watch.observe(document.body, { childList: true });
    watch.observe(root, { subtree: true, childList: true, attributes: true,
        attributeFilter: ['inert', 'disabled', 'aria-controls', 'aria-expanded'] });
    for (let node = surface; node; node = node.parentNode)
        removed.observe(node, { childList: true });
    owners.set(root, dispose);
    sync([]);
    return { dispose };
}
