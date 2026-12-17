// Track browser edits independently of the EditContext and retain flags only.
const regions = new Map();
const latestLeases = new WeakMap();
const events = [
    'beforeinput', 'input', 'change', 'submit', 'click', 'keydown', 'keyup',
    'compositionstart', 'compositionend', 'blur', 'focusout'
];
let listeners;
let removalObserver;

// Bracket only the original buffered change around Blazor's document listener.
// A missing boundary (teardown or stopped propagation) cannot authorize an edit.
const deliveries = new WeakMap();
function markDelivery(decision, starting) {
    decision.owner.invokeMethodAsync('BufferedChange', decision.requestId, starting)
        .catch(() => { /* The owner may have disconnected. */ });
}

function afterChange(event) {
    const decision = deliveries.get(event);
    if (decision) {
        deliveries.delete(event);
        markDelivery(decision, false);
    }
}

export function watch(root, owner) {
    if (!root?.isConnected || regions.has(root)) return;
    regions.set(root, {
        owner,
        generation: root.dataset.sivasRecord,
        edited: false,
        revision: 0,
        pending: new Set(),
        rejected: new Set(),
        composing: new Set(),
        lease: null,
        inertOwnership: null
    });

    if (regions.size > 1) return;

    // Blazor delegates some events in document capture. Intercept them before they
    // reach Blazor, including submit events whose target is the descendant form.
    listeners = new AbortController();
    for (const name of events) {
        window.addEventListener(name, onEvent, { capture: true, signal: listeners.signal });
    }

    window.addEventListener('change', afterChange, { signal: listeners.signal });
    removalObserver = new MutationObserver(removeDetachedElements);
    removalObserver.observe(document, { childList: true, subtree: true });
}

// A new logical record must not inherit edits from its predecessor. Inspect
// the rendered generation synchronously, before counting the first new edit.
function syncRecord(root, region) {
    if (region.generation === root.dataset.sivasRecord) return;
    region.generation = root.dataset.sivasRecord;
    region.edited = false;
    region.actionRevision = null;
    region.decision = null;
    region.pending.clear();
    region.rejected.clear();
    region.composing.clear();
}

function onEvent(event) {
    let owner;
    for (const node of event.composedPath()) {
        const region = regions.get(node);
        if (!region) continue;

        syncRecord(node, region);
        owner ??= region;
        if (region.lease !== null) {
            // Inert can end a composition during discard. Its suppressed change
            // leaves the editor unsettled if that discard is later rejected.
            if (event.type === 'compositionend' && region.composing.delete(event.target)) {
                region.pending.add(event.target);
            }
            event.preventDefault();
            event.stopImmediatePropagation();
            return;
        }
    }

    const target = event.target;
    if (!owner) return;
    // The server can receive a Restore click after the user has resumed typing.
    // Remember the revision at activation, including keyboard-activated buttons.
    if (event.type === 'click' && target.closest?.('button[type=button], input[type=button]'))
        owner.actionRevision = owner.revision;
    if (!target.matches?.('input, textarea, select')) return;

    switch (event.type) {
        case 'input':
            owner.revision++;
            owner.edited = true;
            owner.pending.add(target);
            if (event.isComposing) owner.composing.add(target);
            break;
        case 'change':
            // A blur may commit an input we already counted before a dialog opened.
            if (!owner.pending.has(target)) owner.revision++;
            owner.edited = true;
            // A partial number or date is exposed as an empty string. Forwarding
            // that value to InputNumber<T?> would commit null and erase badInput.
            if (target.validity?.badInput) {
                owner.rejected.add(target);
                event.stopImmediatePropagation();
                break;
            }
            const decision = owner.decision;
            owner.decision = null;
            if (decision && decision.revision === owner.revision && owner.pending.has(target)) {
                deliveries.set(event, decision);
                markDelivery(decision, true);
            }
            owner.rejected.delete(target);
            owner.pending.delete(target);
            break;
        case 'compositionstart':
            owner.revision++;
            owner.composing.add(target);
            break;
        case 'compositionend':
            owner.composing.delete(target);
            if (!target.matches(':focus')) owner.pending.delete(target);
            break;
        case 'focusout':
            // Clearing a previously rejected value can produce the same empty
            // string on blur. Deliver the correction once if no change fired.
            if (owner.rejected.has(target) && !target.validity?.badInput &&
                owner.pending.has(target) && !owner.composing.has(target)) {
                target.dispatchEvent(new Event('change', { bubbles: true }));
            }
            // Returning to the original value emits no change on native blur.
            if (!owner.composing.has(target)) owner.pending.delete(target);
            break;
    }
}

// Capture edits that have not reached the EditContext, without reading values.
export function editStamp(root, ordinaryDiscard = false, requestId = null) {
    const region = regions.get(root);
    if (!region || !root.isConnected) return null;
    syncRecord(root, region);
    const revision = ordinaryDiscard ? region.actionRevision ?? region.revision : region.revision;
    region.actionRevision = null;
    region.decision = requestId != null && region.pending.size === 1
        ? { owner: region.owner, requestId, revision } : null;
    return { revision };
}

function settled(root, region) {
    return ![...region.pending, ...region.composing, ...region.rejected].some(target => root.contains(target)) &&
        !Array.from(root.querySelectorAll('input')).some(input => input.validity?.badInput);
}

// A caller may acknowledge Discard before replacing the invalid editor.
// Verify the actual rendered region while the original lease is still held.
export function confirmed(root, lease) {
    const region = regions.get(root);
    return !!region && root.isConnected && region.lease === lease &&
        root.dataset.sivasRecord === region.lockedGeneration &&
        region.revision === region.lockedRevision && settled(root, region);
}

export function tryLock(root, lease, mode, expectedRevision) {
    const region = regions.get(root);
    if (!region || !root.isConnected || !Number.isSafeInteger(lease) ||
        lease <= (latestLeases.get(root) ?? -Infinity) ||
        (mode !== 'clean' && mode !== 'save' && mode !== 'discard')) return false;

    latestLeases.set(root, lease);
    if (region.lease !== null) return false;

    syncRecord(root, region);
    if (expectedRevision != null && expectedRevision !== region.revision) return false;
    if (mode !== 'discard') {
        if (mode === 'clean' && region.edited) return false;
        if (!settled(root, region)) return false;
    }

    region.lease = lease;
    region.lockedGeneration = region.generation;
    region.lockedRevision = region.revision;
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
    return true;
}

export function release(root, lease, committed) {
    const region = regions.get(root);
    if (!region || region.lease === null || region.lease !== lease) return;

    region.lease = null;
    syncRecord(root, region);
    if (committed && region.lockedGeneration === region.generation && region.lockedRevision === region.revision) {
        region.edited = false;
        region.pending.clear();
        region.rejected.clear();
        region.composing.clear();
    }

    const ownership = region.inertOwnership;
    if (!ownership) return;
    const changed = ownership.takeRecords().length > 0;
    ownership.disconnect();
    region.inertOwnership = null;
    if (!changed) root.inert = false;
}

export function dispose(root) {
    const region = regions.get(root);
    if (!region) return;

    release(root, region.lease, false);
    regions.delete(root);
    if (regions.size === 0) {
        removalObserver.disconnect();
        listeners.abort();
    }
}

function removeDetachedElements() {
    for (const [root, region] of regions) {
        if (!root.isConnected) {
            dispose(root);
            continue;
        }

        // A keyed EditForm can be replaced while its business region stays put.
        for (const tracked of [region.pending, region.composing, region.rejected]) {
            for (const target of tracked) {
                if (!root.contains(target)) tracked.delete(target);
            }
        }
    }
}
