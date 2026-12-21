import { connectProjected } from '../projected.js';
import '../vendor/interactjs.js';

export function connect(overlay, bridge) {
    return connectProjected(overlay, bridge, createZones);
}

// Reuse detached interactables per form. Center overlap includes the exact
// quarter boundary. The source rectangle represents the current pointer.
function createZones() {
    const interact = globalThis.interact;
    const element = () => document.createElement('span');
    const source = interact(element());
    let pointer;
    source.rectChecker(() => pointer);
    const zone = () => interact(element()).dropzone({ overlap: 'center' });
    const edge = zone(), group = zone();
    return {
        pick(targets, x, y) {
            pointer = { left: x, right: x, top: y, bottom: y };
            for (const target of targets) {
                const receiver = target.edge ? edge : group;
                // The pinned drop plugin accepts an explicit measured rectangle.
                // Run the same engine on release even without a dragmove frame.
                if (receiver.dropCheck(null, null, source, source.target, receiver.target, target.rect))
                    return target;
            }
        },
        dispose() {
            for (const item of [edge, group, source]) item.unset();
        }
    };
}
