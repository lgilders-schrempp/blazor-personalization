// A native editor can contain input that has not raised change or reached EditContext.
// Keep flags on the mounted form. No draft text is stored or restored.
const edited = new WeakSet();
const pending = new WeakSet();
const locked = new WeakSet();

// Disabled controls stop user interaction, but component scripts can still emit DOM
// events. Intercept those before Blazor's document listener, only for a locked form.
for (const name of ['beforeinput', 'input', 'change', 'submit']) {
    window.addEventListener(name, event => {
        if (!event.composedPath().some(node => locked.has(node))) return;
        event.preventDefault();
        event.stopPropagation();
    }, true);
}

export function watch(fields) {
    fields.addEventListener('input', ({ target }) => {
        edited.add(fields);
        pending.add(target);
    }, true);
    fields.addEventListener('change', ({ target }) => {
        edited.add(fields);
        pending.delete(target);
    }, true);
    // A user can also type the original value again. Blur then produces no change.
    fields.addEventListener('focusout', ({ target }) => pending.delete(target), true);
}

export function tryLock(fields, saving) {
    if (!fields?.isConnected || (!saving && edited.has(fields))) return false;
    if (fields.querySelector('[data-sivas-unsettled]') || pending.has(document.activeElement)) return false;
    for (const input of fields.querySelectorAll('input[type=number],input[type=date]')) {
        if (input.validity.badInput || input.value === '') return false;
    }

    // Close the gap between the browser check and the server rendering disabled controls.
    locked.add(fields);
    fields.inert = true;
    return true;
}

export function release(fields, committed) {
    if (!fields?.isConnected) return;
    if (committed) edited.delete(fields);
    locked.delete(fields);
    fields.inert = false;
}
