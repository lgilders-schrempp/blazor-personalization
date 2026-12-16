// The browser owns text that has not raised change yet. Keep it local to this edit session.
export function watch(root) {
    if (!root?.isConnected) return { disconnect() {} };
    const controller = new AbortController();
    const options = { capture: true, signal: controller.signal };
    const pending = new Map();
    const selector = 'input:not([type]),input[type=text],input[type=number],textarea';
    let focused;
    let revision = root.dataset.layout;
    const changingLayout = () => revision !== root.dataset.layout;

    function field(element) {
        return element.matches?.(selector) && element.closest('[data-sivas]')?.dataset.sivas;
    }

    function remember({ target }) {
        const key = field(target);
        if (changingLayout() && focused?.key === key) return;
        if (key) focused = {
            key, target, start: target.selectionStart, end: target.selectionEnd, direction: target.selectionDirection
        };
    }

    for (const event of ['focusin', 'select', 'keyup', 'pointerup', 'keydown'])
        root.addEventListener(event, remember, options);

    root.addEventListener('input', event => {
        const key = field(event.target);
        if (!key) return;
        pending.set(key, { target: event.target, text: event.target.value });
        remember(event);
    }, options);

    // Blazor captures change on document. Intercept earlier, only for this section.
    window.addEventListener('change', event => {
        if (!root.contains(event.target)) return;
        const key = field(event.target);
        // A keyed permutation can remove and reinsert the very same input. Chrome fires
        // change during removal, while that input still has a live Blazor event handler.
        if (changingLayout() && pending.has(key)) {
            event.stopPropagation();
            pending.get(key).restored = true;
            return;
        }
        pending.delete(key);
    }, options);

    function commitRestored(target) {
        const key = field(target);
        const draft = pending.get(key);
        if (!draft?.restored || draft.target !== target || !target.isConnected || !root.contains(target) ||
            target.closest('[hidden]') || target.matches(':disabled') || target.readOnly) return;
        pending.delete(key);
        target.dispatchEvent(new Event('change', { bubbles: true }));
    }

    // Programmatic restoration resets the browser's change tracking. Deliver the pending edit
    // before Blazor receives submit, even on Enter or when another field has focus after reveal.
    window.addEventListener('submit', event => {
        for (const { target } of pending.values())
            if (target.form === event.target) commitRestored(target);
    }, options);

    root.addEventListener('focusout', ({ target }) => {
        if (changingLayout()) return;
        queueMicrotask(() => {
            if (!target.isConnected) return;
            if (focused?.target === target) focused = undefined;
            if (document.activeElement !== target) commitRestored(target);
        });
    }, options);

    const observer = new MutationObserver(() => {
        const changed = changingLayout();
        revision = root.dataset.layout;
        if (!pending.size && !focused) return;
        const items = new Map([...root.querySelectorAll('[data-sivas]')].map(e => [e.dataset.sivas, e]));
        for (const [key, draft] of pending) {
            const item = items.get(key);
            if (!item) {
                pending.delete(key);
                continue;
            }
            const editor = item.querySelector(selector);
            if (editor && editor !== draft.target && !editor.disabled && !editor.readOnly) {
                editor.value = draft.text;
                draft.target = editor;
                draft.restored = true;
            }
        }

        if (!focused || (!changed && focused.target.isConnected)) return;
        const { key, start, end, direction } = focused;
        focused = undefined;
        const editor = items.get(key)?.querySelector(selector);
        if (!editor || editor.disabled) return;
        if (document.activeElement === document.body) editor.focus({ preventScroll: true });
        if (document.activeElement !== editor) return;
        if (start !== null) editor.setSelectionRange(start, end, direction);
        remember({ target: editor });
    });
    observer.observe(root, { subtree: true, childList: true, attributes: true, attributeFilter: ['data-layout'] });
    return {
        disconnect() {
            observer.disconnect();
            controller.abort();
            pending.clear();
            focused = undefined;
        }
    };
}
