// A keyed move can skip every component's parameter callback. Signal it during the DOM
// update, before Blazor Server acknowledges the render. A MutationObserver runs too late
// when that same render changes both the declaration order and the preferences.
if (!customElements.get('sivas-order-marker')) {
    customElements.define('sivas-order-marker', class extends HTMLElement {
        connectedCallback() {
            this.dispatchEvent(new Event('sivas-connected'));
        }
    });
}

export function createReader(registry) {
    let ordered = [];
    let version;
    const follows = (a, b) => a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING;

    function disconnect() {
        for (const marker of ordered) marker.removeEventListener('sivas-connected', moved);
        ordered = [];
    }

    function moved() {
        // The server already tracks newly mounted and disposed declarations. Only compare
        // live markers that were reattached, never the application's editor DOM.
        if (ordered.some(marker => !marker.isConnected)) return;
        if (!ordered.some((marker, i) => i && !follows(ordered[i - 1], marker))) return;

        const previous = ordered;
        disconnect();
        registry.invokeMethodAsync('OrderChanged', version).catch(error => {
            if (previous.some(marker => marker.isConnected)) console.error(error);
        });
    }

    return {
        read(markers, revision) {
            disconnect();
            if (!markers.length || markers.some(marker => !marker?.isConnected)) return [];
            version = revision;
            const order = markers.map((_, i) => i).sort((a, b) =>
                a === b ? 0 : follows(markers[a], markers[b]) ? -1 : 1);
            ordered = order.map(i => markers[i]);
            for (const marker of ordered) marker.addEventListener('sivas-connected', moved);
            return order;
        },
        disconnect
    };
}
