// Read only the relative positions of inert Razor markers. The server owns the hierarchy,
// identities and eligibility. No editor DOM or application values are needed here.
export function createReader(registry) {
    let ordered = [];
    const follows = (a, b) => a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING;

    // A wrapper can move keyed, constant-parameter children without updating any declaration.
    // In that case Blazor has no registration or disposal event to signal the new order.
    const observer = new MutationObserver(records => {
        if (!records.some(record => record.removedNodes.length)) return;
        if (ordered.some(marker => !marker.isConnected)) {
            observer.disconnect();
            return;
        }
        if (ordered.some((marker, i) => i && !follows(ordered[i - 1], marker))) {
            observer.disconnect();
            registry.invokeMethodAsync('OrderChanged').catch(error => {
                if (ordered.some(marker => marker.isConnected)) console.error(error);
            });
        }
    });

    return {
        read(markers) {
            observer.disconnect();
            ordered = [];
            if (!markers.length || markers.some(marker => !marker?.isConnected)) return [];
            const order = markers.map((_, i) => i).sort((a, b) =>
                a === b ? 0 : follows(markers[a], markers[b]) ? -1 : 1);
            ordered = order.map(i => markers[i]);
            // Observe the smallest common ancestor, including any intervening wrapper elements.
            let parent = ordered[0].parentNode;
            while (!parent.contains(ordered.at(-1))) parent = parent.parentNode;
            observer.observe(parent, { childList: true, subtree: true });
            return order;
        },
        disconnect() {
            observer.disconnect();
            ordered = [];
        }
    };
}
