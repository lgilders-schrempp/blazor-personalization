// The order requires a real ISO calendar date. Validate the original text
// before the picker can normalize it. Empty input belongs to the order's required rule.
customElements.define('order-date-rule', class extends HTMLElement {
    connectedCallback() {
        const listeners = this.listeners = new AbortController();
        const error = this;
        const field = () => document.getElementById(this.getAttribute('for'));
        const complete = value => {
            if (!value) return true;
            if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith('0000')) return false;
            const date = new Date(value + 'T00:00:00Z');
            return !Number.isNaN(date.valueOf()) && date.toISOString().slice(0, 10) === value;
        };
        function validate(input, show = true) {
            const invalid = !complete(input.value);
            input.setCustomValidity(invalid ? error.textContent : '');
            if (show || !invalid) error.hidden = !invalid;
            return !invalid;
        }
        function guard(event) {
            const input = field();
            if (!input || input.closest('[inert]') || input.matches(':disabled') || input.readOnly) return;
            if (event.target === input && (event.type === 'input' || event.type === 'change' ||
                event.type === 'keydown' && event.key === 'Enter')) {
                if (validate(input, event.type !== 'input') || event.type === 'input') return;
                event.preventDefault();
                event.stopImmediatePropagation();
            }
        }
        for (const name of ['input', 'change', 'keydown'])
            window.addEventListener(name, guard, { capture: true, signal: listeners.signal });
    }

    // Calendar selection updates the accepted order value without an input event.
    static observedAttributes = ['accepted', 'reselected'];
    attributeChangedCallback(name, previous) {
        const input = document.getElementById(this.getAttribute('for'));
        if (input?.validity.customError && name === 'reselected' && previous !== null)
            input.value = this.getAttribute('accepted') || '';
        input?.setCustomValidity('');
        this.hidden = true;
    }

    disconnectedCallback() {
        this.listeners.abort();
    }
});
