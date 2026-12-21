import './vendor/interactjs.js';

// Both libraries use a strict greater-than test. Include exactly five CSS pixels.
export const tolerance = 5 - Number.EPSILON * 4;
const interact = globalThis.interact;
interact.pointerMoveTolerance(tolerance);

export function resize({ overlay, activate, point }) {
    return interact('[data-resize-item]', { context: overlay }).styleCursor(false).resizable({
        edges: { right: '[data-resize-item]' },
        // Allow negative rectangles so a long leftward drag can still reach the minimum.
        invert: 'negate',
        listeners: {
            start(event) {
                if (!activate(event.target)) event.interaction.stop();
            },
            move: event => point(event.clientX, event.clientY),
            end: event => point(event.clientX, event.clientY, null, true)
        }
    });
}
