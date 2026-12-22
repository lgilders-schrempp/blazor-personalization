// The reference application chooses clean entry and owns its business lock.
// Track input outside the EditContext, including the last browser round trip.
window.documents = (() => {
    const edits = new WeakMap();
    function state(form) {
        if (!edits.has(form)) edits.set(form, { revision: 0, pending: false });
        return edits.get(form);
    }
    function formOf(root) { return root.querySelector('[data-sivas-business] form'); }
    for (const type of ['input', 'change', 'compositionstart']) {
        document.addEventListener(type, event => {
            const field = event.target;
            const form = field.closest?.('[data-sivas-business] form');
            if (!form || form.closest('[inert]')) return;
            const edit = state(form);
            if (type !== 'change' || !edit.pending || edit.field !== field) edit.revision++;
            edit.pending = type !== 'change';
            edit.field = field;
            if (type === 'change' && field.validity?.badInput) event.stopImmediatePropagation();
        }, true);
    }
    document.addEventListener('focusout', event => {
        const form = event.target.closest?.('[data-sivas-business] form');
        if (form && state(form).field === event.target) state(form).pending = false;
    }, true);
    const invalid = form => [...form.elements].some(e => e.validity?.badInput || e.validity?.customError);
    // Last client-side check for both preview and incoming changes. No event
    // arriving before the browser actually locks may invalidate a clean entry.
    function safe(form, allowDraft = !!form.closest('[data-allow-draft]')) {
        const edit = state(form);
        return !edit.pending && !invalid(form) && (!edit.revision || allowDraft);
    }
    document.addEventListener('sivas-before-layout', event => {
        const form = formOf(event.target);
        if (form && !safe(form)) event.preventDefault();
    });
    function focus(root, invalid) {
        const form = formOf(root);
        const edit = state(form);
        const target = invalid && form.querySelector('.invalid, [aria-invalid=true], input:invalid');
        (target || edit.field)?.focus({ preventScroll: true });
        return edit.pending;
    }
    return {
        review: root => state(formOf(root)).revision,
        focus,
        acquire(root, expected, save) {
            const form = formOf(root);
            const region = form.closest('[data-sivas-business]');
            const edit = state(form);
            if (region.inert || region.disabled || (expected != null && expected !== edit.revision) ||
                (save && (edit.pending || invalid(form)))) return false;
            region.inert = region.disabled = true;
            return true;
        },
        acquireLayout(root, allowDraft) {
            return safe(formOf(root), allowDraft) && window.documents.acquire(root, null, false);
        },
        release(root, completed, restoreFocus = true) {
            const form = formOf(root);
            const region = form.closest('[data-sivas-business]');
            if (completed) edits.delete(form);
            region.disabled = region.inert = false;
            if (!completed && restoreFocus) focus(root, true);
        }
    };
})();
