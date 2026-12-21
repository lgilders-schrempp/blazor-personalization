// Layer 4 policy for an always-editable shipment. Use document focus and
// standard ARIA relationships. Do not dismiss a popup on the user's behalf.
export function connect(surface, receiver, automatic) {
    const listeners = new AbortController();
    const observer = new MutationObserver(reconsider);
    let waiting = false, held = false, disposed = false, frame = 0;
    const composing = new Set();

    function idle() {
        if (!surface.isConnected || surface.inert || surface.contains(document.activeElement)) return false;
        // A successful Save can still be releasing its business lock.
        if (surface.querySelector('fieldset[disabled], fieldset[inert]')) return false;
        for (const element of composing) {
            if (surface.contains(element)) return false;
            composing.delete(element);
        }
        for (const trigger of surface.querySelectorAll('[aria-haspopup], [aria-controls]')) {
            if (trigger.getAttribute('aria-expanded') === 'true') return false;
            const target = document.getElementById(trigger.getAttribute('aria-controls'));
            if (target && !surface.contains(target) && target.getClientRects().length) return false;
        }
        return true;
    }

    // Only the automatic policy waits for an idle edge. A frame allows
    // focus to settle when the user tabs or a popup returns focus.
    function reconsider() {
        if (!waiting || disposed || frame) return;
        frame = requestAnimationFrame(() => {
            frame = 0;
            if (!waiting || disposed || !idle()) return;
            waiting = false;
            receiver.invokeMethodAsync('InteractionEnded').catch(() => { /* Form removed. */ });
        });
    }

    function handle(event) {
        if (held) {
            event.preventDefault();
            event.stopImmediatePropagation();
            return;
        }
        if (event.type === 'compositionstart') composing.add(event.target);
        if (event.type === 'compositionend') composing.delete(event.target);
        reconsider();
    }

    function hold() {
        if (disposed || held) return false;
        waiting = automatic;
        if (!idle()) return false;
        // Check and exclude fresh interaction in the same browser turn.
        waiting = false;
        surface.inert = true;
        held = true;
        return true;
    }

    function release() {
        if (!held) return;
        held = false;
        surface.inert = false;
    }

    function dispose() {
        if (disposed) return;
        disposed = true;
        cancelAnimationFrame(frame);
        observer.disconnect();
        listeners.abort();
        release();
    }

    for (const name of ['focusin', 'focusout', 'pointerdown', 'mousedown', 'click', 'keydown',
        'keyup', 'beforeinput', 'input', 'change', 'compositionstart', 'compositionend', 'submit'])
        surface.addEventListener(name, handle, { capture: true, signal: listeners.signal });
    if (automatic) {
        observer.observe(surface, { subtree: true, childList: true, attributes: true,
            attributeFilter: ['aria-expanded', 'aria-controls', 'inert', 'disabled'] });
        // Visibility can change after the ARIA update during a closing animation.
        for (const type of ['animationend', 'transitionend', 'focusin'])
            document.addEventListener(type, reconsider, { capture: true, signal: listeners.signal });
    }
    return { hold, release, dispose };
}
