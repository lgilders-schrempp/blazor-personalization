// A connected form with the default IDs owns them until it leaves the document.
// Repeated calls on the same fieldset are safe even after a lost interop reply.
export function needsPrefix(root) {
    if (!root?.isConnected || root.hasAttribute('data-sivas-id-owner')) return false;
    if (root.ownerDocument.querySelector('[data-sivas-id-owner]')) return true;
    root.setAttribute('data-sivas-id-owner', '');
    return false;
}
