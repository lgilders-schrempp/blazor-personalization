import { connectProjected } from '../projected.js';

export function connect(overlay, bridge) {
    return connectProjected(overlay, bridge, () => ({
        pick(targets, x, y) {
            // Targets arrive in descending priority, including occluding groups.
            return targets.find(({ rect }) => x >= rect.left && x <= rect.right &&
                y >= rect.top && y <= rect.bottom);
        }
    }));
}
