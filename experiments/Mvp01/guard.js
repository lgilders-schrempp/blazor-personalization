// Track browser edits independently of the EditContext and retain flags only.
const regions = new Map();
const latestLeases = new WeakMap();
const events = [
    'beforeinput', 'input', 'change', 'submit', 'click', 'keydown', 'keyup',
    'compositionstart', 'compositionend', 'blur', 'focusout'
];
let listeners;
let removalObserver;

// Scope the revision or request ID to this event's delivery through Blazor.
// A second click cannot replace the revision already taken by the first handler.
const deliveries = new WeakMap();
function beginDelivery(event, receiver, method, id) {
    const mark = starting => receiver.invokeMethodAsync(method, id, starting)
        .catch(() => { /* The owner may have disconnected. */ });
    deliveries.set(event, mark);
    mark(true);
}

function endDelivery(event) {
    const mark = deliveries.get(event);
    if (mark) {
        deliveries.delete(event);
        mark(false);
    }
}

// Preserve single-form IDs. A second unprefixed form gets a private prefix
// before it becomes interactive, without changing its layout keys.
export function watch(root, receiver) {
    if (!root?.isConnected) return false;
    if (regions.has(root)) return regions.get(root).duplicate;
    // The mounted owner keeps its claim across DOM reordering and module retries.
    // A detached root stops participating immediately, before asynchronous disposal.
    const unprefixed = root.hasAttribute('data-sivas-default-ids');
    const duplicate = unprefixed && !!root.ownerDocument.querySelector('[data-sivas-id-owner]');
    if (unprefixed && !duplicate) root.setAttribute('data-sivas-id-owner', '');
    regions.set(root, {
        duplicate,
        receiver,
        generation: root.dataset.sivasRecord,
        edited: false,
        revision: 0,
        pending: new Set(),
        rejected: new Set(),
        composing: new Set(),
        lease: null,
        inertOwnership: null
    });

    if (regions.size > 1) return duplicate;

    // Blazor delegates some events in document capture. Intercept them before they
    // reach Blazor, including submit events whose target is the descendant form.
    listeners = new AbortController();
    for (const name of events) {
        window.addEventListener(name, onEvent, { capture: true, signal: listeners.signal });
    }

    window.addEventListener('change', endDelivery, { signal: listeners.signal });
    window.addEventListener('click', endDelivery, { signal: listeners.signal });
    removalObserver = new MutationObserver(removeDetachedElements);
    removalObserver.observe(document, { childList: true, subtree: true });
    return duplicate;
}

// A new logical record must not inherit edits from its predecessor. Inspect
// the rendered generation synchronously, before counting the first new edit.
function syncRecord(root, region) {
    if (region.generation === root.dataset.sivasRecord) return;
    region.generation = root.dataset.sivasRecord;
    region.edited = false;
    region.decision = null;
    region.editor = region.returnTarget = null;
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
    // Keyboard activation of a button produces the same click event.
    if (event.type === 'click' && owner.receiver && target.closest?.('button[type=button], input[type=button]'))
        beginDelivery(event, owner.receiver, 'ButtonActivation', owner.revision);
    if (!target.matches?.('input, textarea, select')) return;

    switch (event.type) {
        case 'input':
            owner.editor = target;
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
            if (decision && decision.revision === owner.revision && owner.pending.has(target))
                beginDelivery(event, owner.receiver, 'BufferedChange', decision.requestId);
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
export function editStamp(root, requestId = null) {
    const region = regions.get(root);
    if (!region || !root.isConnected) return null;
    syncRecord(root, region);
    const revision = region.revision;
    region.decision = requestId != null && region.pending.size === 1
        ? { requestId, revision } : null;
    if (requestId != null)
        region.returnTarget = root.contains(document.activeElement) ? document.activeElement :
            region.editor ?? document.activeElement;
    // A setup veto alone must never start a business decision. Retain the
    // distinction between buffered text and edits already delivered on blur.
    const edited = region.edited || region.composing.size > 0 || hasRejectedInput(root) ||
        !!root.querySelector('[data-sivas-unsettled]:not([data-sivas-unsettled="busy"])');
    return { revision, pendingInput: region.pending.size > 0, edited };
}

// Restore keyboard position only after the prompt and the lock have gone.
export function restoreFocus(root, invalid) {
    const region = regions.get(root);
    if (!region || !root.isConnected || region.lease !== null) return;
    const error = invalid && root.querySelector('input.invalid, textarea.invalid, select.invalid, [aria-invalid=true], input:invalid, select:invalid, textarea:invalid');
    const previous = region.returnTarget;
    region.returnTarget = null;
    const target = [error, previous, root.querySelector('input:not([type=hidden]), textarea, select, button')]
        .find(node => node?.isConnected && node !== document.body && !node.matches(':disabled') && !node.closest('[inert]') && node.getClientRects().length);
    if (target && target !== document.body) target.focus();
}

function hasRejectedInput(root) {
    return Array.from(root.querySelectorAll('input, textarea, select')).some(input =>
        input.validity?.badInput || input.validity?.customError);
}

function settled(root, region) {
    // Composed editors can veto a clean lock or Save synchronously, including
    // an edit which is invisible to native validity and the EditContext.
    return !root.querySelector('[data-sivas-unsettled]') &&
        ![...region.pending, ...region.composing, ...region.rejected].some(target => root.contains(target)) &&
        !hasRejectedInput(root);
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
    // A disconnected reply can leave the browser holding the requested lease.
    if (region && root.isConnected && region.lease === lease && lease !== null) return true;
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
    root.removeAttribute('data-sivas-id-owner');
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
