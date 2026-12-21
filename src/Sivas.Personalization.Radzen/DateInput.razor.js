// Radzen.Blazor 13.6.1 moves the calendar outside its locked fieldset.
// Follow the popup instance referenced by this trigger, including lazy rendering.
const protection = Symbol.for('sivas.popup.protection.v1');

// A lost interop reply can leave the first attachment active. Reuse its listeners.
const connections = new WeakMap();
export function connect(host) {
    if (connections.has(host)) return connections.get(host);
    const root = host.closest('[data-sivas-business]');
    if (!root) throw new Error('Missing business fieldset.');
    if (host.hasAttribute('data-inline')) return { dispose() {} };

    const input = host.querySelector('input');
    const trigger = host.querySelector('[aria-haspopup=dialog]');
    const id = trigger?.getAttribute('aria-controls') || host.querySelector('.rz-datepicker-popup-container')?.id;
    let popup = id && document.getElementById(id);
    if (!id || (popup && !host.contains(popup)) || (!popup && !host.hasAttribute('data-lazy')))
        throw new Error('Cannot identify the calendar.');

    // Offer only the verified instance. The decision must be synchronous:
    // an event may arrive before either mutation observer runs.
    host.setAttribute('data-sivas-popup-fallback', id);
    function delegated(panel) {
        return root[protection]?.(host, panel) === true;
    }

    const listeners = new AbortController();
    const observer = new MutationObserver(sync);
    const removed = new MutationObserver(() => {
        if (!host.isConnected || !root.contains(host)) dispose();
    });
    let disposed = false;

    function locked() {
        return !host.isConnected || root.inert || root.disabled || input?.disabled ||
            host.hasAttribute('data-sivas-unsettled') || host.hasAttribute('data-blocked');
    }

    // Do not release an application-owned restriction. A later write of the
    // attribute also takes ownership, even if it leaves the value unchanged.
    let ownership;
    function releasePanel() {
        if (!ownership) return;
        const changed = ownership.takeRecords().length > 0;
        ownership.disconnect();
        ownership = null;
        if (!changed) popup.inert = false;
    }

    function sync() {
        if (disposed) return;
        const current = document.getElementById(id);
        if (current !== popup) {
            releasePanel();
            popup = current;
            if (popup) observer.observe(popup, { attributes: true, attributeFilter: ['style'] });
        }
        if (!popup || delegated(popup)) return;
        const blocked = locked();
        if (!blocked) releasePanel();
        else if (!popup.inert) {
            popup.inert = true;
            ownership?.disconnect();
            ownership = new MutationObserver(() => {
                ownership?.disconnect();
                ownership = null;
            });
            ownership.observe(popup, { attributeFilter: ['inert'] });
        }
        if (blocked && popup.style.display !== 'none' && !popup.classList.contains('rz-close')) {
            // On-demand pickers need the registered close callback to reopen.
            // Suppress focus restoration while the form owns focus.
            const registration = Radzen.popups?.find(p => p.id === id);
            Radzen.closePopup(id, registration?.instance, registration?.callback, null, true);
        }
    }

    function guard(event) {
        const target = event.target;
        if (!locked()) return;
        if (!host.contains(target)) {
            const panel = document.getElementById(id);
            if (!panel?.contains(target) || delegated(panel)) return;
        }
        if (input?.readOnly && target === input && !root.inert && !root.disabled &&
            (event.type !== 'keydown' || !['Enter', 'ArrowDown'].includes(event.key))) return;
        event.preventDefault();
        event.stopImmediatePropagation();
    }

    function dispose() {
        if (disposed) return;
        disposed = true;
        releasePanel();
        connections.delete(host);
        listeners.abort();
        observer.disconnect();
        removed.disconnect();
        if (!host.isConnected && popup?.parentElement === document.body && document.getElementById(id) === popup)
            Radzen.destroyPopup(id);
    }

    for (const type of ['pointerdown', 'mousedown', 'click', 'input', 'change', 'keydown', 'keyup'])
        window.addEventListener(type, guard, { capture: true, signal: listeners.signal });
    observer.observe(document.body, { childList: true });
    observer.observe(root, { attributes: true, attributeFilter: ['inert', 'disabled'] });
    observer.observe(host, { attributes: true, attributeFilter: ['data-sivas-unsettled', 'data-blocked'], childList: true, subtree: true });
    if (input) observer.observe(input, { attributes: true, attributeFilter: ['disabled', 'readonly'] });
    if (popup) observer.observe(popup, { attributes: true, attributeFilter: ['style'] });
    for (let node = host.parentNode; node; node = node.parentNode)
        removed.observe(node, { childList: true });
    sync();
    const connection = { dispose };
    connections.set(host, connection);
    return connection;
}
