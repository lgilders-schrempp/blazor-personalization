// Technical isolation only. Applications own any input observations and
// may withhold permission synchronously at the point of acquisition.
const regions = new Map();
const latestLeases = new WeakMap();
const events = [
    'beforeinput', 'input', 'change', 'submit', 'click', 'keydown', 'keyup',
    'compositionstart', 'compositionend', 'blur', 'focusout'
];
let listeners;
let removalObserver;

// Preserve single-form IDs. A second unprefixed form gets a private prefix
// before it becomes interactive, without changing its layout keys.
export function watch(root) {
    if (!root?.isConnected) return false;
    if (regions.has(root)) return regions.get(root).duplicate;
    // The mounted owner keeps its claim across DOM reordering and module retries.
    // A detached root stops participating immediately, before asynchronous disposal.
    const unprefixed = root.hasAttribute('data-sivas-default-ids');
    const duplicate = unprefixed && !!root.ownerDocument.querySelector('[data-sivas-id-owner]');
    if (unprefixed && !duplicate) root.setAttribute('data-sivas-id-owner', '');
    regions.set(root, { duplicate, lease: null, inertOwnership: null });
    if (regions.size > 1) return duplicate;
    listeners = new AbortController();
    for (const name of events)
        window.addEventListener(name, onEvent, { capture: true, signal: listeners.signal });
    removalObserver = new MutationObserver(() => {
        for (const node of regions.keys()) if (!node.isConnected) dispose(node);
    });
    removalObserver.observe(document, { childList: true, subtree: true });
    return duplicate;
}

function onEvent(event) {
    for (const node of event.composedPath()) {
        const region = regions.get(node);
        if (!region || region.lease === null) continue;
        event.preventDefault();
        event.stopImmediatePropagation();
        return;
    }
}

// 0 = unavailable, 1 = acquired, 2 = application declined before focus changed.
export function tryLock(root, lease) {
    const region = regions.get(root);
    if (!region || !root.isConnected) return 0;
    if (region.lease === lease && lease !== null) return 1;
    if (region.lease !== null || !Number.isSafeInteger(lease) ||
        lease <= (latestLeases.get(root) ?? -Infinity)) return 0;
    latestLeases.set(root, lease);
    if (root.querySelector('[data-sivas-unsettled="busy"]')) return 0;
    if (!root.dispatchEvent(new CustomEvent('sivas-before-layout', { bubbles: true, cancelable: true })))
        return 2;

    region.lease = lease;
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
    if (!region || region.lease === null || region.lease !== lease) return;
    region.lease = null;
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
        catch { /* Optional focus must never hold the application reservation. */ }
    }
}

export function dispose(root) {
    const region = regions.get(root);
    if (!region) return;
    region.focus = null;
    release(root, region.lease);
    root.removeAttribute('data-sivas-id-owner');
    regions.delete(root);
    if (regions.size === 0) {
        removalObserver.disconnect();
        listeners.abort();
    }
}
