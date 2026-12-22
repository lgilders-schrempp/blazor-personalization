// Only the fallback creates shadow content. Blazor remains the sole owner
// of light-DOM headings and fields, including every editor and binding.
customElements.define('sivas-board', class extends HTMLElement {
    #watch = new MutationObserver(() => this.#sync());

    connectedCallback() {
        this.#watch.observe(this, { childList: true, subtree: true, characterData: true,
            attributes: true, attributeFilter: ['data-mode', 'data-zone'] });
        this.#sync();
    }

    disconnectedCallback() { this.#watch.disconnect(); }

    #sync() {
        if (this.dataset.mode !== 'slots') return;
        if (!this.shadowRoot) {
            const root = this.attachShadow({ mode: 'open' });
            const style = document.createElement('style');
            style.textContent = document.querySelector('#card-style').textContent;
            root.append(style);
        }

        // Reuse cards on field moves. Never move a Blazor-managed node.
        const root = this.shadowRoot;
        const cards = new Map([...root.querySelectorAll('section')].map(card => [card.dataset.zone, card]));
        let previous = root.firstElementChild;
        for (const header of this.querySelectorAll(':scope > [data-zone]')) {
            const name = header.dataset.zone;
            let card = cards.get(name);
            if (!card) {
                card = document.createElement('section');
                card.className = 'sivas-group';
                card.dataset.zone = name;
                card.setAttribute('role', 'group');
                const title = document.createElement('slot');
                title.name = header.slot;
                const fields = document.createElement('div');
                fields.className = 'sivas-fields';
                const slot = document.createElement('slot');
                slot.name = name;
                fields.append(slot);
                card.append(title, fields);
            }
            card.setAttribute('aria-label', header.textContent.trim());
            if (previous.nextElementSibling !== card) previous.after(card);
            previous = card;
            cards.delete(name);
        }
        for (const card of cards.values()) card.remove();
    }
});
