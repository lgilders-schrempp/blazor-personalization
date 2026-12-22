// The wrapper arms its observer before rendering children. Track mounting
// and replacement without depending on how the application creates a form.
// A retried import can have a different URL. Share the claim across module instances.
const owner = Symbol.for('Sivas.Personalization.PopupGuard.owner');
const scope = '[data-sivas-popup-guard]';
const region = '[data-sivas-business]';
// Public Layer 2 browser contract. Only a connected fieldset can accept a panel.
const protection = Symbol.for('sivas.popup.protection.v1');
const fallback = '[data-sivas-popup-fallback]';

export function connect(surface, attachment) {
    // A reply may be lost after the observer was armed. Only the same mounted
    // component may recover that exact connection.
    if (surface.isConnected && attachment && surface[owner]?.attachment === attachment)
        return surface[owner].connection;
    if (!surface.isConnected || !surface.matches(scope) || surface[owner] || surface.parentElement?.closest(scope))
        throw new Error('Popup protection requires a unique, mounted scope.');

    const bindings = new Map();
    const mounts = new MutationObserver(refresh);
    const removed = new MutationObserver(() => {
        if (!surface.isConnected) dispose();
    });
    let enabled = true, disposed = false;

    function fields() {
        return [...surface.querySelectorAll(region)].filter(el => el.closest(scope) === surface);
    }

    function refresh() {
        if (disposed || !surface.isConnected) return dispose();
        const current = new Set(enabled ? fields() : []);
        for (const [root, binding] of bindings) {
            if (current.has(root)) continue;
            binding.dispose();
            bindings.delete(root);
        }
        for (const root of current)
            if (!bindings.has(root)) bindings.set(root, protect(root));
    }

    // Decide and switch in a single browser turn. A refused change leaves
    // the previous owner in place, including through dismissal animations.
    function trySetEnabled(next) {
        if (disposed || !surface.isConnected) return false;
        if (enabled === next) return true;
        refresh();
        for (const root of fields()) {
            if (root.disabled || root.inert || root.closest('[inert]') ||
                root.querySelector('[aria-haspopup][aria-expanded="true"]') ||
                [...root.querySelectorAll(fallback)].some(host => {
                    const id = host.getAttribute('data-sivas-popup-fallback');
                    const panel = id && document.getElementById(id);
                    return panel && !host.contains(panel) && panel.getClientRects().length;
                }) ||
                [...root.querySelectorAll('[aria-haspopup][aria-controls]')].some(trigger => {
                    const target = document.getElementById(trigger.getAttribute('aria-controls'));
                    return target && !root.contains(target) && target.getClientRects().length;
                }) ||
                bindings.get(root)?.busy()) return false;
        }
        enabled = next;
        refresh();
        return true;
    }

    function dispose() {
        if (disposed) return;
        disposed = true;
        mounts.disconnect();
        removed.disconnect();
        delete surface[owner];
        for (const binding of bindings.values()) binding.dispose();
        bindings.clear();
    }

    const connection = { trySetEnabled, dispose };
    surface[owner] = { attachment, connection };
    mounts.observe(surface, { childList: true, subtree: true });
    for (let node = surface.parentNode; node; node = node.parentNode)
        removed.observe(node, { childList: true });
    refresh();
    return connection;
}

function protect(root) {
    const moved = new WeakSet();
    const dismissals = new WeakSet();
    const held = new Map();
    const listeners = new AbortController();
    const watch = new MutationObserver(sync);
    const closing = new MutationObserver(sync);
    // CSS can finish hiding a portal without changing another attribute.
    const visibility = new ResizeObserver(() => {
        if (!disposed && !locked()) release();
    });
    let disposed = false;

    // The related list can be nested inside a detached panel. Accept a
    // search field as a second witness only if it controls the very same list.
    function filterOwnsList(panel, target) {
        if (target.role !== 'listbox' || panel.querySelector('[data-sivas-content]')) return false;
        const filters = panel.querySelectorAll('[role=combobox][aria-controls]');
        return filters.length === 1 && filters[0].getAttribute('aria-controls') === target.id;
    }

    // An editor with its own safeguard can offer one exact, independently
    // linked panel. Keep nested, ambiguous or locally inert panels local.
    function accepts(host, panel) {
        if (held.has(panel)) return true;
        if (!locked() || !panel || panel.inert || panel.parentElement !== document.body ||
            host.closest(region) !== root || host.getAttribute('data-sivas-popup-fallback') !== panel.id)
            return false;
        return [...host.querySelectorAll('[aria-haspopup][aria-controls]')].some(trigger =>
            trigger.getAttribute('aria-controls') === panel.id && trigger.getAttribute('aria-haspopup') === panel.role);
    }

    // Only expand a nested target to a body child with evidence of ownership.
    function* panels() {
        for (const trigger of root.querySelectorAll('[aria-haspopup][aria-controls]')) {
            const id = trigger.getAttribute('aria-controls');
            const target = document.getElementById(id);
            if (!target || target.role !== trigger.getAttribute('aria-haspopup') || root.contains(target)) continue;
            if (trigger.closest(region) !== root) continue;
            const local = trigger.closest(fallback);
            if (local && !accepts(local, target)) continue;
            const panel = target.closest('body > *');
            if (panel && (panel === target || moved.has(panel) || filterOwnsList(panel, target))) yield panel;
        }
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
                visibility.unobserve(panel);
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
                visibility.observe(panel);
                closing.observe(panel, { attributes: true, attributeFilter: ['class', 'style', 'hidden'] });
                continue;
            }
            visibility.unobserve(panel);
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
        delete root[protection];
        watch.disconnect();
        visibility.disconnect();
        listeners.abort();
        release(true);
    }

    for (const name of ['pointerdown', 'mousedown', 'click', 'beforeinput', 'input',
        'change', 'keydown', 'keyup', 'compositionstart', 'compositionend'])
        window.addEventListener(name, guard, { capture: true, signal: listeners.signal });
    // A portal can be attached after the business region has already locked.
    watch.observe(document.body, { childList: true });
    watch.observe(root, { subtree: true, childList: true, attributes: true,
        attributeFilter: ['inert', 'disabled', 'aria-controls', 'aria-expanded'] });
    root[protection] = accepts;
    sync([]);
    return {
        busy() {
            // A switch can beat delivery of the resize notification.
            if (!locked() && held.size) release();
            return held.size > 0 || [...panels()].some(panel => panel.getClientRects().length);
        },
        dispose
    };
}
