// Application-owned policy for one shipment. Adapt the EXP-009 panel
// discovery to the public business region, independent of configurator UI.
export function connect(surface, protect) {
    const root = surface.querySelector('[data-sivas-business]');
    if (!root) throw new Error('Missing shipment fields.');
    const moved = new WeakSet();
    const dismissals = new WeakSet();
    const held = new Map();
    const listeners = new AbortController();
    const watch = new MutationObserver(sync);
    const visibility = new MutationObserver(sync);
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

    // B. A browser veto covers submit, API Save and clean navigation.
    // The application rechecks in its callback because Discard bypasses it.
    function active() {
        for (const trigger of root.querySelectorAll('[aria-haspopup]'))
            if (trigger.getAttribute('aria-expanded') === 'true') return true;
        for (const panel of panels())
            if (panel.getClientRects().length) return true;
        return false;
    }

    function markInteraction() {
        const notice = root.querySelector('[data-popup-notice]');
        if (!notice) return;
        visibility.disconnect();
        for (const panel of panels())
            visibility.observe(panel, { attributes: true, attributeFilter: ['class', 'style', 'hidden'] });
        const busy = active();
        notice.hidden = !busy;
        notice.toggleAttribute('data-sivas-unsettled', busy);
    }

    // C. Read the actual browser lock. A managed callback starts too late.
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
        if (!protect) return markInteraction();
        if (!locked()) {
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

    function release() {
        for (const [panel, ownership] of held) {
            const changed = ownership.takeRecords().length > 0;
            ownership.disconnect();
            if (!changed) panel.inert = false;
        }
        held.clear();
    }

    // Synchronous dispatch can beat MutationObserver delivery. Do not rely
    // on inert alone for programmatic activation or keyboard events.
    function guard(event) {
        if (!locked() || dismissals.has(event)) return;
        const records = watch.takeRecords();
        if (records.length) sync(records);
        for (const panel of new Set([...held.keys(), ...panels()])) {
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
        visibility.disconnect();
        listeners.abort();
        release();
    }

    if (protect) {
        for (const name of ['pointerdown', 'mousedown', 'click', 'beforeinput', 'input',
            'change', 'keydown', 'keyup', 'compositionstart', 'compositionend'])
            window.addEventListener(name, guard, { capture: true, signal: listeners.signal });
    }
    // A portal can be attached after the business region has already locked.
    watch.observe(document.body, { childList: true });
    watch.observe(root, { subtree: true, childList: true, attributes: true,
        attributeFilter: ['inert', 'disabled', 'aria-controls', 'aria-expanded'] });
    for (let node = surface; node; node = node.parentNode)
        removed.observe(node, { childList: true });
    sync([]);
    return { active, dispose };
}
