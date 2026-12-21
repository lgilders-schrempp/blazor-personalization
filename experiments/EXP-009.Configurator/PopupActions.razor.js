// SivasForm places its actions before its region. Use the closest following
// region within the nearest common ancestor, independent of presentation CSS.
function contentFor(anchor) {
    const selector = '[data-sivas-region] > [data-sivas-content]';
    for (let branch = anchor; branch; branch = branch.parentElement) {
        for (let node = branch.nextElementSibling; node; node = node.nextElementSibling) {
            const content = node.querySelector(selector);
            if (content) return content;
        }
    }
    throw new Error('Missing layout content.');
}

export function connect(anchor) {
    const root = contentFor(anchor);
    const moved = new WeakSet();
    const dismissals = new WeakSet();
    const held = new Map();
    const listeners = new AbortController();
    const watch = new MutationObserver(sync);
    const removed = new MutationObserver(() => {
        if (!anchor.isConnected || !root.isConnected) dispose();
    });
    let disposed = false;

    // An add-on can be mounted after the panel has moved. Accept an external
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

    function locked() {
        return root.inert || root.disabled;
    }

    function remember(records) {
        for (const record of records)
            for (const node of record.removedNodes)
                if (node.nodeType === Node.ELEMENT_NODE) moved.add(node);
    }

    function sync(records) {
        if (disposed) return;
        remember(records);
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
        listeners.abort();
        release();
    }

    for (const name of ['pointerdown', 'mousedown', 'click', 'input', 'change', 'keydown', 'keyup'])
        window.addEventListener(name, guard, { capture: true, signal: listeners.signal });
    watch.observe(root, { subtree: true, childList: true, attributes: true,
        attributeFilter: ['inert', 'disabled', 'aria-controls', 'aria-expanded'] });
    for (let node = anchor.parentNode; node; node = node.parentNode)
        removed.observe(node, { childList: true });
    sync([]);
    return { dispose };
}
