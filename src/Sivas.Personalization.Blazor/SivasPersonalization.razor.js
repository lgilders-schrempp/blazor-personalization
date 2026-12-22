// Technical isolation only. Applications own any input observations and
// may withhold permission synchronously at the point of acquisition.
const regions = new WeakMap();
const latestLeases = new WeakMap();
const events = [
    'beforeinput', 'input', 'change', 'submit', 'click', 'keydown', 'keyup',
    'compositionstart', 'compositionend', 'blur', 'focusout'
];

// 0 = unavailable, 1 = acquired, 2 = application declined before focus changed.
export function tryLock(root, lease, generation) {
    // The fieldset can outlive its record. Reject stale calls before asking for a veto.
    if (!root?.isConnected || root.dataset.sivasRecord !== String(generation)) return 0;
    const previous = regions.get(root);
    if (previous) return previous.lease === lease ? 1 : 0;
    if (!Number.isSafeInteger(lease) || lease <= (latestLeases.get(root) ?? -Infinity)) return 0;
    latestLeases.set(root, lease);
    if (!root.dispatchEvent(new CustomEvent('sivas-before-layout', { bubbles: true, cancelable: true })))
        return 2;

    // Only an active live preview intercepts form events.
    const region = { lease, listeners: new AbortController() };
    regions.set(root, region);
    const intercept = event => {
        if (!event.composedPath().includes(root)) return;
        event.preventDefault();
        event.stopImmediatePropagation();
    };
    for (const name of events)
        window.addEventListener(name, intercept, { capture: true, signal: region.listeners.signal });
    region.removed = new MutationObserver(() => {
        if (!root.isConnected) dispose(root);
    });
    region.removed.observe(root.ownerDocument, { childList: true, subtree: true });
    region.focus = root.contains(document.activeElement) ? document.activeElement : null;
    if (!root.inert) {
        root.inert = true;
        // An application update to inert supersedes the guard's ownership.
        const ownership = new MutationObserver(() => {
            ownership.disconnect();
            region.inertOwnership = null;
        });
        ownership.observe(root, { attributeFilter: ['inert'] });
        region.inertOwnership = ownership;
    }
    return 1;
}

export function release(root, lease) {
    const region = regions.get(root);
    if (!root || !Number.isSafeInteger(lease)) return;
    // A release can beat a delayed acquisition after an interop timeout.
    latestLeases.set(root, Math.max(lease, latestLeases.get(root) ?? -Infinity));
    if (region?.lease !== lease) return;
    regions.delete(root);
    region.removed.disconnect();
    region.listeners.abort();
    const focus = region.focus;
    region.focus = null;
    const ownership = region.inertOwnership;
    if (!ownership) return;
    const changed = ownership.takeRecords().length > 0;
    ownership.disconnect();
    region.inertOwnership = null;
    if (!changed) root.inert = false;
    if (focus?.isConnected && document.activeElement === document.body && !root.inert) {
        try { focus.focus({ preventScroll: true }); }
        catch { /* Focus restoration is best effort. */ }
    }
}

export function dispose(root) {
    if (!root) return;
    latestLeases.set(root, Infinity);
    const region = regions.get(root);
    if (!region) return;
    region.focus = null;
    release(root, region.lease);
}
