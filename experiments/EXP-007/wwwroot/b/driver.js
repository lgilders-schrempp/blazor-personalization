import { connect as preview } from '../preview.js';
import { resize, tolerance } from '../interact.js';
import { DragDropManager, Draggable, Droppable, KeyboardSensor,
    PointerSensor, PointerActivationConstraints } from '../vendor/dnd-kit-dom.js';
import { pointerIntersection } from '../vendor/dnd-kit-collision.js';

export function connect(overlay, bridge) {
    return preview(overlay, bridge, attach);
}

// The standard sensor transfers capture to document.body and suppresses all
// clicks during a drag. Retain the form-local capture so independent controls
// (including a live permission change) continue to receive their events.
class FormPointerSensor extends PointerSensor {
    handleStart(source, event) {
        if (!this.initialCoordinates || !this.manager.dragOperation.status.idle) return;
        const controller = this.manager.actions.start({
            source, event, coordinates: this.initialCoordinates
        });
        if (controller.signal.aborted) this.cleanup();
        else event.preventDefault();
    }
}

function attach(api) {
    const { overlay, activate, point, cancel, moveKey, waiting } = api;
    const edges = resize(api);
    const bodies = new Map();
    const zones = new Map();
    // Feedback would move Blazor nodes. Accessibility would overwrite selection's
    // aria-pressed. Keep the existing named buttons, shortcuts and live output.
    const manager = new DragDropManager({
        plugins: [],
        sensors: [
            { plugin: FormPointerSensor, options: {
                activationConstraints: [new PointerActivationConstraints.Distance({ value: tolerance })],
                activatorElements: source => [source.data.button],
                preventActivation: (_, source) => !waiting(source.data.button)
            } },
            KeyboardSensor.configure({
                keyboardCodes: {
                    start: ['ArrowUp', 'ArrowDown'], end: [], cancel: ['Escape'],
                    up: [], down: [], left: [], right: []
                },
                preventActivation: (event, source) => event.target !== source.data.button && !event.altKey
            })
        ]
    });
    const monitor = manager.monitor;
    const abort = () => manager.actions.stop({ canceled: true });

    // A move may begin and end between two scheduled frames. Resolve the last
    // pointer against current group shapes, innermost first, even on pointerup.
    function move(event, last = false) {
        const { clientX: x, clientY: y } = event;
        const dragOperation = { position: { current: { x, y } } };
        const target = Array.from(zones.values()).findLast(droppable => {
            droppable.refreshShape();
            return pointerIntersection({ dragOperation, droppable });
        });
        point(x, y, target?.element, last);
    }
    monitor.addEventListener('beforedragstart', event => {
        const { activatorEvent, source } = event.operation;
        if (activatorEvent instanceof PointerEvent && !activate(source.data.button)) event.preventDefault();
    });
    monitor.addEventListener('dragstart', ({ nativeEvent }) => {
        if (nativeEvent instanceof KeyboardEvent) {
            // One keystroke requests one legal slot, independent of pixel distances.
            moveKey(nativeEvent);
            manager.actions.stop({ event: nativeEvent });
        } else move(nativeEvent);
    });
    monitor.addEventListener('dragmove', ({ nativeEvent }) => {
        if (nativeEvent instanceof PointerEvent) move(nativeEvent);
    });
    monitor.addEventListener('dragend', ({ nativeEvent, canceled }) => {
        if (canceled) void cancel();
        else if (nativeEvent instanceof PointerEvent) move(nativeEvent, true);
    });

    let serial = 0;
    function sync(groups) {
        const buttons = Array.from(overlay.querySelectorAll('[data-move-item]'));
        reconcile(bodies, buttons, button => new Draggable({
            id: button.dataset.moveItem, element: button.parentElement, data: { button }
        }, manager));
        reconcile(zones, groups, element => new Droppable({
            id: 'zone-' + ++serial, element, collisionDetector: pointerIntersection
        }, manager));
    }
    return {
        sync, abort,
        dispose() {
            abort();
            manager.destroy();
            edges.unset();
        }
    };
}

function reconcile(registry, elements, create) {
    for (const [element, instance] of registry) {
        if (!elements.includes(element)) {
            instance.destroy();
            registry.delete(element);
        }
    }
    for (const element of elements) {
        if (!registry.has(element)) registry.set(element, create(element));
    }
}
