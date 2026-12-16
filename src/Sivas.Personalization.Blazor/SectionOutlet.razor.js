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
        if (key) focused = { key, target, start: target.selectionStart, end: target.selectionEnd };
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

    root.addEventListener('focusout', ({ target }) => {
        if (changingLayout()) return;
        queueMicrotask(() => {
            if (!target.isConnected) return;
            if (focused?.target === target) focused = undefined;
            const key = field(target);
            if (pending.get(key)?.restored && !target.disabled && !target.readOnly && document.activeElement !== target)
                target.dispatchEvent(new Event('change', { bubbles: true }));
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
        const { key, start, end } = focused;
        focused = undefined;
        const editor = items.get(key)?.querySelector(selector);
        if (!editor || editor.disabled) return;
        if (document.activeElement === document.body) editor.focus({ preventScroll: true });
        if (document.activeElement !== editor) return;
        if (start !== null) editor.setSelectionRange(start, end);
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
