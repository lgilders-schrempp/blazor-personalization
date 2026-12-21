// Shipment policy only. The optional guard does not read or classify input.
class ShipmentSearchRule extends HTMLElement {
    connectedCallback() {
        this.listeners?.abort();
        this.listeners = new AbortController();
        const fields = this.closest('[data-sivas-business]');
        const update = () => {
            const field = document.activeElement;
            const pending = field?.matches('input[role=combobox][aria-controls]') &&
                field.value.length > 0 && [...fields.querySelectorAll('[aria-haspopup=listbox]')]
                    .some(trigger => trigger.getAttribute('aria-controls') === field.getAttribute('aria-controls'));
            this.toggleAttribute('data-sivas-unsettled', !!pending);
            this.hidden = !pending;
        };
        for (const name of ['focusin', 'focusout', 'input'])
            window.addEventListener(name, update, { capture: true, signal: this.listeners.signal });
        update();
    }

    disconnectedCallback() {
        this.listeners.abort();
    }
}

customElements.define('shipment-search-rule', ShipmentSearchRule);
