import { connectProjected } from '../projected.js';
import { Droppable } from '../vendor/dnd-kit-dom.js';
import { Rectangle } from '../vendor/dnd-kit-geometry.js';
import { pointerIntersection } from '../vendor/dnd-kit-collision.js';
import { sortCollisions } from '../vendor/dnd-kit-abstract.js';

export function connect(overlay, bridge) {
    return connectProjected(overlay, bridge, createTargets);
}

// Detached droppables have no DOM observer, feedback or sortable plugin.
// Run the library detector and ranking synchronously with the release point.
function createTargets() {
    const pool = [];
    return {
        pick(targets, x, y) {
            const dragOperation = { position: { current: { x, y } } };
            const hits = [];
            for (const [id, target] of targets.entries()) {
                const droppable = pool[id] ??= new Droppable({
                    id, collisionDetector: pointerIntersection
                }, undefined);
                const r = target.rect;
                droppable.shape = new Rectangle(r.left, r.top, r.right - r.left, r.bottom - r.top);
                droppable.collisionPriority = targets.length - id;
                const hit = droppable.collisionDetector({ droppable, dragOperation });
                if (hit) hits.push({ ...hit, priority: droppable.collisionPriority });
            }
            return hits.length ? targets[hits.sort(sortCollisions)[0].id] : undefined;
        },
        dispose() {
            for (const target of pool) target.destroy();
        }
    };
}
