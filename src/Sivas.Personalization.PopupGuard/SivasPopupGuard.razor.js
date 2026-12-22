// The wrapper arms its observer before rendering children. Track mounting
// and replacement without depending on how the application creates a form.
// A retried import can have a different URL. Share the claim across module instances.
const owner = Symbol.for('Sivas.Personalization.PopupGuard.owner');
const scope = '[data-sivas-popup-guard]';
const region = '[data-sivas-business]';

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
    // CSS can show or finish hiding a portal without changing another attribute.
    const visibility = new ResizeObserver(() => sync(watch.takeRecords()));
    let disposed = false;

    // The related list can be nested inside a detached panel. Accept a
    // search field as a second witness only if it controls the very same list.
    function filterOwnsList(panel, target) {
        if (target.role !== 'listbox' || panel.querySelector('[data-sivas-content]')) return false;
        const filters = panel.querySelectorAll('[role=combobox][aria-controls]');
        return filters.length === 1 && filters[0].getAttribute('aria-controls') === target.id;
    }

    // Only expand a nested target to a body child with evidence of ownership.
    function* panels() {
        for (const trigger of root.querySelectorAll('[aria-haspopup][aria-controls]')) {
            const id = trigger.getAttribute('aria-controls');
            const target = document.getElementById(id);
            if (!target || target.role !== trigger.getAttribute('aria-haspopup') || root.contains(target)) continue;
            if (trigger.closest(region) !== root) continue;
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

    function hold(panel) {
        panel.inert = true;
        const observer = new MutationObserver(records => {
            if (records.some(change => change.attributeName === 'inert')) release(panel, true);
            else sync(watch.takeRecords());
        });
        observer.observe(panel, { attributeFilter: ['inert', 'class', 'style', 'hidden'] });
        visibility.observe(panel);
        held.set(panel, { observer, dismissing: false });
    }

    function release(panel, preserveInert = false) {
        const { observer } = held.get(panel);
        // A new application claim may still be waiting for observer delivery.
        const changed = observer.takeRecords().some(change => change.attributeName === 'inert');
        observer.disconnect();
        visibility.unobserve(panel);
        held.delete(panel);
        if (!preserveInert && !changed) panel.inert = false;
    }

    function sync(records) {
        if (disposed) return;
        remember(records);
        if (locked()) {
            for (const panel of panels())
                if (!held.has(panel) && !panel.inert) hold(panel);
        } else {
            // Only an explicit expansion after unlock can reopen a closing panel.
            for (let i = records.length - 1; i >= 0; i--) {
                const change = records[i];
                if (change.target === root && (change.attributeName === 'disabled' || change.attributeName === 'inert'))
                    break;
                if (change.attributeName !== 'aria-expanded' || change.oldValue === 'true' ||
                    change.target.getAttribute('aria-expanded') !== 'true') continue;
                const target = document.getElementById(change.target.getAttribute('aria-controls'));
                const panel = target?.closest('body > *');
                if (held.has(panel) && change.target.closest(region) === root &&
                    target.role === change.target.getAttribute('aria-haspopup')) release(panel);
            }
        }

        // A hidden panel can open during the lock, even just before unlock.
        // Check the panel itself because its trigger can disappear during dismissal.
        for (const [panel, claim] of held) {
            if (!panel.isConnected || !panel.getClientRects().length) {
                if (!panel.isConnected || !locked()) release(panel);
                else claim.dismissing = false;
                continue;
            }
            if (claim.dismissing) continue;
            claim.dismissing = true;
            // Ask the popup to close without bubbling to a surrounding application dialog.
            const escape = new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', cancelable: true });
            dismissals.add(escape);
            panel.dispatchEvent(escape);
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
        visibility.disconnect();
        listeners.abort();
        for (const panel of held.keys()) release(panel);
    }

    for (const name of ['pointerdown', 'mousedown', 'click', 'beforeinput', 'input',
        'change', 'keydown', 'keyup', 'compositionstart', 'compositionend'])
        window.addEventListener(name, guard, { capture: true, signal: listeners.signal });
    // A portal can be attached after the business region has already locked.
    watch.observe(document.body, { childList: true });
    watch.observe(root, { subtree: true, childList: true, attributes: true, attributeOldValue: true,
        attributeFilter: ['inert', 'disabled', 'aria-controls', 'aria-expanded'] });
    sync([]);
    return {
        busy() {
            // A switch can beat delivery of the resize notification.
            if (!locked() && held.size) sync(watch.takeRecords());
            return held.size > 0 || [...panels()].some(panel => panel.getClientRects().length);
        },
        dispose
    };
}
