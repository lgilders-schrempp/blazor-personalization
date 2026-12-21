import { connect as preview } from '../preview.js';
import { resize } from '../interact.js';

export function connect(overlay, bridge) {
    return preview(overlay, bridge, attach);
}

function attach(api) {
    const { overlay, activate, point, moveKey, options } = api;
    const interact = globalThis.interact;
    const edges = resize(api);
    const zones = new Map();
    interact.dynamicDrop(true);
    const bodies = interact('[data-move-item]', { context: overlay }).styleCursor(false).draggable({
        listeners: {
            start(event) {
                if (!activate(event.target)) event.interaction.stop();
            },
            move: event => point(event.clientX, event.clientY, event.dropzone?.target),
            end: event => point(event.clientX, event.clientY, event.dropzone?.target, true)
        }
    });
    overlay.addEventListener('keydown', event => {
        if (event.key === 'ArrowUp' || event.key === 'ArrowDown') moveKey(event);
    }, options);

    function sync(groups) {
        for (const [group, zone] of zones) {
            if (groups.includes(group)) continue;
            zone.unset();
            zones.delete(group);
        }
        for (const group of groups) {
            if (!zones.has(group)) {
                zones.set(group, interact(group).dropzone({
                    accept: ({ draggableElement }) => overlay.contains(draggableElement), overlap: 'pointer'
                }));
            }
        }
    }
    return {
        sync,
        dispose() {
            sync([]);
            bodies.unset();
            edges.unset();
        }
    };
}
