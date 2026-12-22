// This sample has one workspace. Track uncommitted browser edits only on its forms.
window.documents = (() => {
    const edits = new WeakMap();
    const locks = new WeakMap();
    const selector = '[data-documents] [data-sivas-business] form';
    const formOf = root => root.querySelector(selector);
    function state(form) {
        if (!edits.has(form)) edits.set(form, { pending: false });
        return edits.get(form);
    }

    for (const type of ['input', 'change', 'compositionstart']) {
        document.addEventListener(type, event => {
            const field = event.target;
            const form = field.closest?.(selector);
            if (!form || form.closest('[inert]')) return;
            edits.set(form, { field, pending: type !== 'change' });
            // Keep the native partial value intact until the user completes or discards it.
            if (type === 'change' && field.validity?.badInput) event.stopImmediatePropagation();
        }, true);
    }
    document.addEventListener('focusout', event => {
        const form = event.target.closest?.(selector);
        if (form && state(form).field === event.target) state(form).pending = false;
    }, true);

    // Both sample date pickers render a dialog up front. Only rely on PopupGuard
    // when the trigger still identifies that dialog inside the editor or under body.
    function panel(editor) {
        const id = editor.querySelector('[aria-haspopup="dialog"]')?.getAttribute('aria-controls');
        const target = id && document.getElementById(id);
        return target?.role === 'dialog' && (editor.contains(target) || target.parentElement === document.body)
            ? target : null;
    }

    // Selecting a day or clearing the date invokes a binding without a DOM change.
    // Record the action synchronously, including the trip to the server for preview.
    function calendarEdit(event) {
        if (event.type === 'keydown' && !['Enter', ' '].includes(event.key)) return;
        const target = event.target;
        const cell = target.closest?.('[role="gridcell"]');
        const button = target.closest?.('button:not([aria-haspopup])');
        if (!cell && !button) return;
        const form = document.querySelector(selector);
        const editor = form?.querySelector('[data-date-editor]');
        if (!editor || form.closest('[inert]')) return;
        const popup = panel(editor);
        if (cell ? popup?.contains(cell) : editor.contains(button) && !popup?.contains(button))
            edits.set(form, { field: editor.querySelector('input'), pending: false });
    }
    document.addEventListener('click', calendarEdit, true);
    document.addEventListener('keydown', calendarEdit, true);

    function check(form, operation, allowDraft) {
        const editor = form.querySelector('[data-date-editor]');
        if (editor && !panel(editor)) return 'calendar';
        const edit = state(form);
        if (operation === 'Discard') return null;
        if (operation === 'Review' || (operation === 'Leave' && edit.field)) return 'review';
        if ([...form.elements].some(e => e.validity?.badInput || e.validity?.customError)) return 'invalid';
        if (edit.pending || (operation !== 'Save' && edit.field && !allowDraft)) return 'pending';
        return null;
    }
    document.addEventListener('sivas-before-layout', event => {
        const form = formOf(event.target);
        if (form && check(form, 'Preview', form.closest('[data-allow-draft]'))) event.preventDefault();
    });

    function focus(root, invalid) {
        const form = formOf(root);
        const edit = state(form);
        root.querySelector('dialog:modal')?.close();
        const target = invalid && form.querySelector('.invalid, [aria-invalid=true], input:invalid');
        try { (target || edit.field)?.focus({ preventScroll: true }); }
        catch { /* Focus is advisory, including after failed validation. */ }
        return edit.pending;
    }

    return {
        show(dialog) {
            if (!dialog?.isConnected || dialog.open) return;
            dialog.oncancel = event => {
                event.preventDefault();
                dialog.querySelector('#stay').click();
            };
            dialog.showModal();
        },
        focus,
        acquire(root, operation, token, allowDraft) {
            const form = formOf(root);
            const region = form.closest('[data-sivas-business]');
            if (region.inert || region.disabled || token <= (locks.get(root)?.token ?? 0)) return 'busy';
            const reason = check(form, operation, allowDraft);
            if (reason) return reason;
            locks.set(root, { token, held: true });
            region.inert = region.disabled = true;
            return 'held';
        },
        // Retire even an unanswered acquisition. Cleanup can be repeated after a
        // lost reply without clearing a later edit or another operation's lock.
        release(root, completed, restoreFocus, token) {
            const lock = locks.get(root);
            if (lock && lock.token > token) return;
            if (lock?.token !== token || !lock.held) {
                locks.set(root, { token });
                return;
            }
            const form = formOf(root);
            const region = form.closest('[data-sivas-business]');
            if (completed) edits.delete(form);
            region.disabled = region.inert = false;
            locks.set(root, { token });
            if (!completed && restoreFocus) focus(root, true);
        }
    };
})();
