const selectedClass = 'is-selected-group';
const allowedClass = 'is-allowed-target';
const deniedClass = 'is-denied-target';
const highlightClasses = new Set([selectedClass, allowedClass, deniedClass]);

function classesWithoutHighlight(value) {
    return (value ?? '').split(/\s+/).filter(name => name && !highlightClasses.has(name)).join(' ');
}

// A lost setup reply can leave working listeners on this exact overlay.
const connections = new WeakMap();
export function connect(overlay, bridge) {
    if (connections.has(overlay)) return connections.get(overlay);
    const region = overlay?.parentElement;
    const content = region?.querySelector(':scope > [data-sivas-content]');
    if (!overlay?.isConnected || !content) return { refresh() {}, dispose() {} };

    let frame;
    let disposed = false;
    let highlightedGroup;
    let observedSizes = new Set();
    let items = new Map();
    let groups = [];
    const gestures = bridge && connectGestures(overlay, bridge, id => items.get(id), () => groups, refresh);

    const resizeObserver = new ResizeObserver(refresh);
    const contentObserver = new MutationObserver(records => {
        if (records.some(({ target, attributeName, oldValue }) => attributeName !== 'class' ||
            classesWithoutHighlight(oldValue) !== classesWithoutHighlight(target.getAttribute('class')))) refresh();
    });
    const removalObserver = new MutationObserver(watchAncestors);

    function refresh() {
        if (!disposed && frame === undefined) frame = requestAnimationFrame(positionTargets);
    }

    // Use only visible label text, never an editor value. Layout keys remain the fallback
    // for unlabeled content and the only identifiers used in commands and JSON.
    function displayNames(positions) {
        const panel = region.querySelector(':scope > [data-field]');
        for (const { target, bounds } of positions) {
            if (!bounds) continue;
            const id = target.dataset.target;
            const label = items.get(id).querySelector(':scope > label');
            const name = label && !label.hidden
                ? [...label.childNodes].filter(n => n.nodeType === Node.TEXT_NODE)
                    .map(n => n.data).join(' ').trim() || id : id;
            const select = target.querySelector('[data-select-item]');
            const resize = target.querySelector('[data-resize-item]');
            if (select.ariaLabel !== 'Select ' + name) select.ariaLabel = 'Select ' + name;
            if (resize && resize.ariaLabel !== 'Resize ' + name) resize.ariaLabel = 'Resize ' + name;
            if (panel?.dataset.field === id) caption(panel.querySelector('[data-field-name]'), name);
        }
        if (!panel) return;
        const names = new Map(groups.map(group => [group.dataset.group,
            group.querySelector(':scope > h2')?.textContent.trim() || group.dataset.group]));
        for (const el of panel.querySelectorAll('[data-group-name], [data-edit=group] option')) {
            const id = el.dataset.groupName ?? el.value;
            if (id) caption(el, names.get(id) || id);
        }
    }

    // Retain the renderer's text node and the option's explicit value.
    function caption(element, name) {
        const text = element?.firstChild;
        if (text?.nodeType === Node.TEXT_NODE && text.data !== name) text.data = name;
    }

    function positionTargets() {
        frame = undefined;
        if (!overlay.isConnected || overlay.parentElement !== region) {
            dispose();
            return;
        }

        items = new Map();
        groups = [];
        const nextSizes = new Set([region, content]);
        for (const element of content.querySelectorAll('[data-sivas-group], [data-sivas-item][data-item]')) {
            if (element.closest('[data-sivas-region]') !== region) continue;
            nextSizes.add(element);
            if (element.matches('[data-sivas-group]')) groups.push(element);
            else items.set(element.dataset.item, element);
        }

        // Apply the provisional field width before measuring the resulting flex layout.
        const preview = gestures?.prepare();

        // Read every field rectangle before writing overlay geometry or highlighting a group.
        const origin = overlay.getBoundingClientRect();
        let selectedGroup;
        const positions = [];
        for (const target of overlay.children) {
            if (!target.hasAttribute('data-target')) continue;
            const item = items.get(target.dataset.target);
            const bounds = item?.getBoundingClientRect();
            const visible = bounds?.width > 0 && bounds.height > 0;
            positions.push({ target, bounds: visible ? bounds : null });
            if (visible && target.querySelector('[data-select-item][aria-pressed="true"]')) {
                selectedGroup = item.closest('[data-sivas-group]');
            }
        }

        for (const { target, bounds } of positions) {
            if (bounds) {
                target.style.left = (bounds.left - origin.left) + 'px';
                target.style.top = (bounds.top - origin.top) + 'px';
                target.style.width = bounds.width + 'px';
                target.style.height = bounds.height + 'px';
            }
            target.style.visibility = bounds ? 'visible' : 'hidden';
        }

        displayNames(positions);
        gestures?.show(preview, origin, positions);

        if (highlightedGroup !== selectedGroup) {
            highlightedGroup?.classList.remove(selectedClass);
            highlightedGroup = selectedGroup;
        }
        if (highlightedGroup && !highlightedGroup.classList.contains(selectedClass)) {
            highlightedGroup.classList.add(selectedClass);
        }

        // Individual wrappers can resize while the overall form keeps the same size.
        for (const element of observedSizes) {
            if (!nextSizes.has(element)) resizeObserver.unobserve(element);
        }
        for (const element of nextSizes) {
            if (!observedSizes.has(element)) resizeObserver.observe(element, { box: 'border-box' });
        }
        observedSizes = nextSizes;
    }

    function watchAncestors() {
        if (!overlay.isConnected || overlay.parentElement !== region) {
            dispose();
            return;
        }

        // Watch only the attachment path so DOM removal cleans up after circuit loss.
        removalObserver.disconnect();
        for (let ancestor = region; ancestor; ancestor = ancestor.parentNode) {
            removalObserver.observe(ancestor, { childList: true });
        }
    }

    function dispose() {
        if (disposed) return;
        disposed = true;
        connections.delete(overlay);
        gestures?.dispose();
        if (frame !== undefined) cancelAnimationFrame(frame);
        resizeObserver.disconnect();
        contentObserver.disconnect();
        removalObserver.disconnect();
        window.removeEventListener('resize', refresh);
        window.removeEventListener('scroll', refresh, true);
        observedSizes.clear();
        highlightedGroup?.classList.remove(selectedClass);
    }

    contentObserver.observe(content, { subtree: true, childList: true, characterData: true, attributes: true, attributeOldValue: true });
    watchAncestors();
    window.addEventListener('resize', refresh);
    window.addEventListener('scroll', refresh, { capture: true, passive: true });
    refresh();

    const connection = { refresh, dispose };
    connections.set(overlay, connection);
    return connection;
}

function connectGestures(overlay, bridge, getItem, getGroups, refresh) {
    const beginMethod = 'BeginGesture';
    const endMethod = 'EndGesture';
    const cancelMethod = 'CancelGesture';
    const feedback = overlay.querySelector('[data-feedback]');
    const insertion = overlay.querySelector('[data-insertion]');
    const listeners = new AbortController();
    const options = { signal: listeners.signal };
    let serial = 0;
    const dragThreshold = 5;
    let pending;
    let active;
    let suppressClick = false;
    let highlightedDestinations = new Map();

    const recovery = overlay.parentElement.querySelector(':scope > [data-gesture-recovery]');
    const retry = recovery.querySelector('[data-gesture-retry]');
    let interrupted;
    async function invoke(method, ...args) {
        try {
            return await bridge.invokeMethodAsync(method, ...args);
        } catch {
            // Failure to receive a reply says nothing about whether the server ran it.
            // Never replay an edit. Reconcile only the token belonging to this gesture.
            interrupted = args[0];
            recovery.hidden = false;
            return false;
        }
    }

    retry.addEventListener('click', async () => {
        if (interrupted === undefined || retry.disabled) return;
        retry.disabled = true;
        const token = interrupted;
        if (await invoke(cancelMethod, token) !== false && interrupted === token) {
            interrupted = undefined;
            recovery.hidden = true;
            refresh();
        }
        retry.disabled = false;
    }, options);

    function attached(gesture) {
        return overlay.isConnected && overlay.contains(gesture.handle) && !gesture.handle.disabled &&
            handleItem(gesture.handle, gesture.kind) === gesture.id && getItem(gesture.id) === gesture.item &&
            gesture.item.closest('[data-sivas-fields]') === gesture.container && gesture.item.isConnected;
    }

    function valid(gesture) {
        return Number(overlay.dataset.generation) === gesture.generation && attached(gesture);
    }

    function handleItem(handle, kind) {
        return kind === 'move' ? handle.dataset.moveItem : handle.dataset.resizeItem;
    }

    function start(kind, handle, focus, pointer) {
        if (active || pending || interrupted !== undefined || handle.disabled) return;
        const id = handleItem(handle, kind);
        const item = getItem(id);
        const container = item?.closest('[data-sivas-fields]');
        const generation = Number(overlay.dataset.generation);
        if (!container || !Number.isSafeInteger(generation) || !overlay.contains(handle) ||
            !item.isConnected || item.dataset.item !== id) return;

        let details;
        if (kind === 'move') {
            const slots = placement(handle);
            const destinations = new Map(JSON.parse(handle.dataset.destinations ?? '[]').map(index => {
                const target = movement.targets[index];
                return [target.group ?? null, { ...target, positions: movement.slots[target.positions] ?? [] }];
            }));
            const sourceGroup = item.closest('[data-sivas-group]');
            if (!sourceGroup || (!slots.positions.includes(slots.order) && !destinations.size)) return;
            details = { ...slots, sourceGroup, destinations, unnamedHomeKey: handle.dataset.unnamedHomeKey };
        } else {
            details = resizeOptions(handle, item, container);
            if (!details) return;
        }
        const gesture = {
            ...details, serial: ++serial, generation, id, kind, handle, focus, item, container,
            pointerId: pointer?.pointerId, startX: pointer?.clientX, startY: pointer?.clientY
        };
        if (pointer) pending = gesture;
        else begin(gesture);
        return gesture;
    }

    function begin(gesture) {
        active = gesture;
        gesture.begun = invoke(beginMethod, gesture.serial, gesture.generation, gesture.id, gesture.kind);
        void checkBegin(gesture);
    }

    function resizeOptions(handle, item, container) {
        const containerWidth = container.getBoundingClientRect().width;
        if (!containerWidth) return;
        const automatic = handle.dataset.width === undefined;
        const renderedWidth = item.getBoundingClientRect().width;
        const automaticStart = automatic ? Math.round(renderedWidth * 100 / containerWidth) : 0;
        const baseline = automatic ? automaticStart : Number(handle.dataset.width);
        const maximum = Number(handle.dataset.max);
        const minimum = Math.min(maximum, Number(handle.dataset.min) || 1);
        if (!renderedWidth || !Number.isFinite(baseline) || !Number.isFinite(maximum) || maximum <= 0) return;

        return {
            automaticStart, baseline, minimum, maximum, originalWidth: item.style.getPropertyValue('width'),
            originalPriority: item.style.getPropertyPriority('width')
        };
    }

    // Resolve only the active handle against this publication's shared tables.
    let movement, movementVersion;
    function placement(handle) {
        if (!movement || movementVersion !== overlay.dataset.generation) {
            movement = JSON.parse(overlay.dataset.movement);
            movementVersion = overlay.dataset.generation;
        }
        const order = Number(handle.dataset.order);
        const positions = movement.slots[handle.dataset.positions] ?? [];
        return { order, positions };
    }

    function destinationFor(gesture, group) {
        const section = group.closest('[data-sivas-section]');
        if (!section || section !== gesture.sourceGroup.closest('[data-sivas-section]')) return;
        const id = group.dataset.group;
        if (id !== undefined) return gesture.destinations.get(id);

        // Only the declaration's actual unnamed home maps to the return-home destination.
        if (gesture.unnamedHomeKey && group.dataset.unnamedGroupKey === gesture.unnamedHomeKey) {
            return gesture.destinations.get(null);
        }
    }

    function paintDestinations(gesture) {
        const next = new Map();
        if (gesture) {
            for (const group of getGroups()) {
                if (group === gesture.sourceGroup) continue;
                const destination = destinationFor(gesture, group);
                next.set(group, destination && !destination.error ? allowedClass : deniedClass);
            }
        }
        for (const [group, style] of highlightedDestinations) {
            if (next.get(group) !== style) group.classList.remove(style);
        }
        for (const [group, style] of next) {
            if (!group.classList.contains(style)) group.classList.add(style);
        }
        highlightedDestinations = next;
    }

    function containsPoint(bounds, x, y) {
        return bounds.width > 0 && bounds.height > 0 && x >= bounds.left && x <= bounds.right &&
            y >= bounds.top && y <= bounds.bottom;
    }

    function readMembers(container) {
        return Array.from(container?.children ?? [])
            .filter(item => item.matches('[data-sivas-item][data-order]') && !item.hidden)
            .map(item => ({ item, order: Number(item.dataset.order), bounds: item.getBoundingClientRect() }))
            .filter(({ bounds }) => bounds.width > 0 && bounds.height > 0);
    }

    function readEdge(members, x, y) {
        const member = members.find(({ bounds }) => containsPoint(bounds, x, y));
        if (!member) return;
        const { bounds } = member;
        const fraction = (x - bounds.left) / bounds.width;
        if (fraction > 0.25 && fraction < 0.75) return;
        const after = fraction >= 0.75;
        return { ...member, boundary: member.order + (after ? 1 : 0), left: after ? bounds.right : bounds.left };
    }

    function withinGroupTarget(gesture) {
        const { clientX, clientY, container, order, positions } = gesture;
        if (!positions.includes(order)) return;
        const edge = readEdge(readMembers(container), clientX, clientY);
        if (!edge || edge.item === gesture.item || !positions.includes(edge.order)) return;

        // Count legal slots before the edge, then remove the source's contribution.
        const preceding = positions.filter(position => position < edge.boundary).length;
        const position = positions[preceding - (order < edge.boundary ? 1 : 0)];
        if (position !== undefined && position !== order) return { position, bounds: edge.bounds, left: edge.left };
    }

    function betweenGroupsTarget(gesture, group, groupBounds) {
        const destination = destinationFor(gesture, group);
        if (!destination || destination.error || destination.order == null) return;

        const container = group.querySelector(':scope > [data-sivas-fields]');
        const members = readMembers(container);
        const edge = destination.canReorder ? readEdge(members, gesture.clientX, gesture.clientY) : undefined;
        const position = edge && destination.positions.includes(edge.order) ?
            destination.positions.find(slot => slot >= edge.boundary) : undefined;
        const displayPosition = position ?? destination.order;
        const label = 'Position ' + displayPosition + ' · ' + (destination.width == null ? 'Auto' : destination.width + '%');

        if (position !== undefined && position === edge.boundary) {
            return { group: group.dataset.group ?? '', position, label, bounds: edge.bounds, left: edge.left };
        }

        // A fixed resident can move the legal slot past the hovered edge.
        // Anchor that slot and automatic drops to the next visible field or row end.
        const next = members.find(member => member.order >= displayPosition);
        const anchor = next ?? members.at(-1);
        const bounds = anchor?.bounds ?? groupBounds;
        const left = next ? bounds.left : anchor ? bounds.right : container?.getBoundingClientRect().left ?? bounds.left;
        return { group: group.dataset.group ?? '', position, label, bounds, left };
    }

    function moveTarget(gesture) {
        const groups = getGroups();
        // An inner section can overlap the outer group's rectangle.
        for (let index = groups.length - 1; index >= 0; index--) {
            const group = groups[index];
            if (!group.isConnected) continue;
            const bounds = group.getBoundingClientRect();
            if (!containsPoint(bounds, gesture.clientX, gesture.clientY)) continue;
            return group === gesture.sourceGroup ?
                withinGroupTarget(gesture) : betweenGroupsTarget(gesture, group, bounds);
        }
    }

    async function checkBegin(gesture) {
        if (!await gesture.begun && active === gesture && !gesture.cancelled) clear(gesture);
    }

    function pointerDelta(gesture) {
        const width = gesture.container.getBoundingClientRect().width;
        if (!width) return 0;
        const distance = gesture.clientX - gesture.startX;
        return Math.sign(distance) * Math.round(Math.abs(distance) * 100 / width);
    }

    function requestedWidth(gesture, delta) {
        const clamp = width => Math.max(gesture.minimum, Math.min(gesture.maximum, width));
        const width = clamp(gesture.baseline + delta);
        return delta && width !== clamp(gesture.baseline) ? width : undefined;
    }

    // Compare the invariant decimal widths exactly, even a fraction of a point from a limit.
    const point = 10n ** 28n;
    function scaledWidth(value) {
        const [whole, fraction = ''] = value.split('.');
        return BigInt(whole + fraction.padEnd(28, '0'));
    }

    // The last clamped step replaces all earlier steps. Send only its limit and the
    // remaining whole points so the server can use its own decimal bounds.
    function resizeKey(batch, delta) {
        const next = batch.width + BigInt(delta) * point;
        if (next < batch.minimum || next > batch.maximum) {
            batch.limit = next < batch.minimum ? 'minimum' : 'maximum';
            batch.width = batch[batch.limit];
            batch.delta = 0;
        } else {
            batch.width = next;
            batch.delta += delta;
        }
        if (batch.width === batch.start) {
            batch.limit = undefined;
            batch.delta = 0;
        }
    }

    function removeWidth(gesture) {
        if (gesture.previewWidth === undefined) return;
        gesture.item.style.setProperty('width', gesture.originalWidth, gesture.originalPriority);
        gesture.previewWidth = undefined;
    }

    function clearPreview(gesture) {
        removeWidth(gesture);
        paintDestinations();
        if (feedback) feedback.hidden = true;
        if (insertion) insertion.hidden = true;
        if (gesture.pointerId !== undefined && gesture.handle.hasPointerCapture(gesture.pointerId)) {
            gesture.handle.releasePointerCapture(gesture.pointerId);
        }
        refresh();
    }

    function clear(gesture) {
        if (active === gesture) active = undefined;
        clearPreview(gesture);
    }

    async function cancel() {
        if (pending) {
            const press = pending;
            pending = undefined;
            clearPreview(press);
            return;
        }
        const gesture = active;
        if (!gesture || gesture.cancelled) return;
        gesture.cancelled = true;
        clearPreview(gesture);

        // Cancel only after Begin has settled so it cannot leave a late start active.
        if (await gesture.begun) await invoke(cancelMethod, gesture.serial);
        await gesture.commit;
        if (active === gesture) active = undefined;
    }

    async function finish(gesture, intent) {
        gesture.finishing = true;
        gesture.intent = intent;
        if (!intent || !valid(gesture)) {
            await cancel();
            return;
        }
        refresh();

        if (!await gesture.begun || gesture.cancelled || active !== gesture) return;
        if (!valid(gesture)) {
            await cancel();
            return;
        }
        const document = overlay.ownerDocument;
        const restoreFocus = gesture.kind === 'move' && gesture.pointerId === undefined &&
            document.activeElement === gesture.focus;
        gesture.commit = invoke(endMethod, gesture.serial, gesture.generation, intent.delta ?? 0,
            gesture.automaticStart ?? 0, intent.limit ?? intent.group ?? null, intent.position ?? null);
        const accepted = await gesture.commit;
        if (!gesture.cancelled) clear(gesture);

        // A zero-net key batch publishes nothing. A real resize publishes once.
        // Never continue after another edit, focus loss or cancellation.
        const publications = gesture.kind === 'resize' && !intent.limit && intent.delta === 0 ? 0 : 1;
        const queued = gesture.queued;
        if (accepted && !gesture.cancelled && queued && queued.width !== queued.start && document.activeElement === gesture.focus &&
            Number(overlay.dataset.generation) === gesture.generation + publications && attached(gesture)) {
            const next = start('resize', gesture.handle, gesture.focus);
            if (next) void finish(next, queued);
        }

        // A keyed DOM move can blur the control even though it remains in the overlay.
        if (accepted && restoreFocus && overlay.isConnected && document.hasFocus() &&
            document.activeElement === document.body) {
            const target = overlay.querySelector('[data-target="' + CSS.escape(gesture.id) + '"]');
            target?.querySelector('[data-select-item]')?.focus({ preventScroll: true });
        }
    }

    function prepare() {
        if (pending && !valid(pending)) void cancel();
        const gesture = active;
        if (!gesture || gesture.cancelled) return;
        if (!valid(gesture)) {
            // A submitted move can replace the source wrapper before End returns.
            if (gesture.commit && gesture.intent.group !== undefined) return;
            // The overlay can report acceptance before the form finishes presenting the edit.
            if (gesture.commit && attached(gesture)) {
                if (gesture.kind === 'move') {
                    if (Number(gesture.handle.dataset.order) === gesture.intent.position) return;
                } else {
                    const publishedWidth = Number(gesture.handle.dataset.width);
                    const submittedWidth = gesture.intent.width === undefined ? requestedWidth(gesture, gesture.intent.delta) :
                        Number(gesture.intent.width) / Number(point);
                    if (Math.abs(publishedWidth - submittedWidth) < 0.000001) {
                        return gesture.previewWidth === undefined ? undefined : gesture;
                    }
                }
            }
            void cancel();
            return;
        }
        if (gesture.pointerId === undefined) return;
        if (gesture.kind === 'move') {
            gesture.previewTarget = gesture.finishing ? gesture.intent : moveTarget(gesture);
            return gesture.previewTarget ? gesture : undefined;
        }

        const width = requestedWidth(gesture, gesture.intent?.delta ?? pointerDelta(gesture));
        if (width === undefined) {
            removeWidth(gesture);
            return;
        }
        if (gesture.previewWidth !== width) {
            gesture.item.style.width = width + '%';
            gesture.previewWidth = width;
        }
        return gesture;
    }

    function show(preview, origin, positions) {
        paintDestinations(active?.kind === 'move' && active.pointerId !== undefined &&
            !active.finishing && !active.cancelled ? active : undefined);
        const drop = preview?.previewTarget;
        if (insertion) {
            insertion.hidden = !drop;
            if (drop) {
                insertion.style.left = (drop.left - origin.left) + 'px';
                insertion.style.top = (drop.bounds.top - origin.top) + 'px';
                insertion.style.height = drop.bounds.height + 'px';
            }
        }

        if (!feedback) return;
        const bounds = drop?.bounds ?? (preview && positions.find(({ target }) => target.dataset.target === preview.id)?.bounds);
        feedback.hidden = !bounds;
        if (!bounds) return;
        feedback.textContent = drop ? drop.label ?? 'Position ' + drop.position : preview.previewWidth + '%';
        const left = (drop?.left ?? bounds.right) - origin.left;
        feedback.style.left = Math.max(0, Math.min(left, origin.width - feedback.offsetWidth)) + 'px';
        feedback.style.top = (bounds.top - origin.top) + 'px';
    }

    overlay.addEventListener('pointerdown', event => {
        if (!event.isPrimary || event.button !== 0) return;
        suppressClick = !!active || !!pending;
        const handle = event.target.closest('[data-resize-item], [data-move-item]');
        if (!handle || suppressClick) return;
        event.preventDefault();
        handle.focus({ preventScroll: true });
        const kind = handle.hasAttribute('data-move-item') ? 'move' : 'resize';
        if (start(kind, handle, handle, event)) {
            suppressClick = true;
            handle.setPointerCapture(event.pointerId);
        }
    }, options);

    // Pointer capture keeps a short press on its starting control. Only a valid tap
    // may reach Blazor's click handler. Keyboard activation has no click count.
    overlay.addEventListener('click', event => {
        if (suppressClick && event.detail) event.stopPropagation();
    }, options);

    function trackPointer(event) {
        if (pending?.pointerId === event.pointerId) {
            if (!valid(pending)) {
                void cancel();
                return false;
            }
            const distance = Math.hypot(event.clientX - pending.startX, event.clientY - pending.startY);
            if (distance < dragThreshold) return false;
            begin(pending);
            pending = undefined;
        }
        if (active?.pointerId !== event.pointerId || active.cancelled || active.finishing) return false;
        active.clientX = event.clientX;
        active.clientY = event.clientY;
        return true;
    }

    overlay.addEventListener('pointermove', event => {
        if (trackPointer(event)) refresh();
    }, options);

    overlay.addEventListener('pointerup', event => {
        if (!trackPointer(event)) {
            if (pending?.pointerId === event.pointerId) {
                pending = undefined;
                suppressClick = false;
            }
            return;
        }
        if (active.kind === 'move') {
            void finish(active, moveTarget(active));
            return;
        }
        const delta = pointerDelta(active);
        void finish(active, requestedWidth(active, delta) === undefined ? undefined : { delta });
    }, options);

    function cancelPointer(event) {
        const gesture = pending ?? active;
        if (gesture?.pointerId === event.pointerId && !gesture.finishing) void cancel();
    }
    overlay.addEventListener('pointercancel', cancelPointer, options);
    overlay.addEventListener('lostpointercapture', cancelPointer, options);

    overlay.addEventListener('keydown', event => {
        const focus = event.target;
        const vertical = event.key === 'ArrowUp' || event.key === 'ArrowDown';
        const horizontal = event.key === 'ArrowLeft' || event.key === 'ArrowRight';
        if (!vertical && !horizontal) return;
        const delta = event.key === 'ArrowRight' || event.key === 'ArrowDown' ? 1 : -1;
        if (vertical) {
            const handle = focus.matches('[data-move-item]') ? focus :
                event.altKey && focus.matches('[data-resize-item]') ?
                    focus.parentElement.querySelector('[data-move-item]') : null;
            if (!handle) return;
            event.preventDefault();
            const slots = placement(handle);
            const index = slots.positions.indexOf(slots.order);
            const position = index < 0 ? undefined : slots.positions[index + delta];
            if (position === undefined) return;
            const gesture = start('move', handle, focus);
            if (gesture) void finish(gesture, { position });
            return;
        }

        const handle = focus.matches('[data-resize-item]') ? focus :
            event.altKey && focus.matches('[data-select-item]') ?
                focus.parentElement.querySelector('[data-resize-item]') : null;
        if (!handle) return;
        event.preventDefault();
        if (active?.kind === 'resize' && active.pointerId === undefined && active.handle === handle &&
            active.focus === focus && !active.cancelled && active.intent) {
            // After submission a new batch starts at the submitted, already clamped width.
            if (active.commit && !active.queued) {
                const { minimum, maximum, width } = active.intent;
                active.queued = { minimum, maximum, start: width, width, delta: 0 };
            }
            resizeKey(active.queued ?? active.intent, delta);
            return;
        }
        // A key at a boundary must leave the opposite key immediately available.
        const maximum = scaledWidth(handle.dataset.max);
        const minimum = scaledWidth(handle.dataset.min) || (maximum < point ? maximum : point);
        const fixed = handle.dataset.width === undefined ? undefined : scaledWidth(handle.dataset.width);
        if (delta < 0 && fixed <= minimum || delta > 0 && fixed >= maximum) return;
        const gesture = start('resize', handle, focus);
        if (!gesture) return;
        const width = fixed ?? BigInt(gesture.automaticStart) * point;
        const batch = { minimum, maximum, start: width, width, delta: 0 };
        resizeKey(batch, delta);
        void finish(gesture, fixed === undefined && requestedWidth(gesture, delta) === undefined ? undefined : batch);
    }, options);

    window.addEventListener('keydown', event => {
        if (event.key !== 'Escape' || (!pending && !active) || active?.cancelled) return;
        event.preventDefault();
        event.stopPropagation();
        void cancel();
    }, { ...options, capture: true });
    overlay.addEventListener('focusout', event => {
        if (event.target === (pending ?? active)?.focus) void cancel();
    }, options);
    window.addEventListener('blur', cancel, options);

    return {
        prepare,
        show,
        dispose() {
            listeners.abort();
            void cancel();
        }
    };
}
