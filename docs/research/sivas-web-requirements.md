# SIVAS Web personalization requirements

**Application-owned readiness implemented · [Migration and checks](application-readiness.md)**

The [architecture](scope-and-architecture.md#form-transition-policy) and [acceptance criteria](acceptance-criteria.md#form-lifecycle-responsibility) define the contract. The [previous migration](lifecycle-migration.md) and [MVP 01 closeout](mvp-01-closeout.md) describe earlier implementations.

[Live configurator](#live-configurator) · [Integration requirements](#integration-requirements) · [SivasForm and dirty state](#sivasform-and-dirty-state) · [Optional configurator](#personalizer-ui) · [Architectural separation](#architectural-separation) · [Independent adoption and thin wrappers](#independent-adoption-and-thin-wrappers) · [Application input rules](#application-input-rules) · [Planned sizing](#planned-sizing) · [Deferred scope](#deferred)

## Declarative component layout

A screen author declares each field once. The form can consume layouts on its own. With a configurator enabled, the user can preview a JSON layout on the open form, then accept it or return to the previous layout. The [standalone framework](scope-and-architecture.md) owns personalization. The application owns the form and its rules.

[Design specification](mvp-design.md) · [FEAT-001 acceptance criteria](acceptance-criteria.md) · [EXP-003 verification plan](verification-plan.md)

| ID | Requirement | Agreed behavior |
|---|---|---|
| WEB-001 | Component annotation | Opt in with a stable ID unique within the screen and optional layout settings. Items without an ID remain fixed and usable. |
| WEB-002 | Default layout | Render the application’s intended layout when no personalization is supplied. |
| WEB-003 | Resizing | For the MVP, express width only as a [percentage of the resolved container](scope-and-architecture.md#component-width). Respect inherited limits and [apply the destination width rules](mvp-design.md#width-precedence) on moves. |
| WEB-004 | Reordering | Request a [one-based position](proposals/personalization-v1.md#resolving-placement) within the destination container. Resolve placement before applying temporary visibility. Keep visual, DOM and keyboard order consistent. |
| WEB-005 | Movement between containers | Move a component between permitted groups in the same section with its label, validation messages and associated content. |
| WEB-006 | Constraints | Allow the developer to restrict resizing, reordering and movement between containers independently. A resident that cannot reorder [retains its slot](mvp-design.md#fixed-residents). |
| WEB-007 | External configuration | Apply different JSON datasets to the same application code and markup. Store only [deviations from application defaults](scope-and-architecture.md#preference-format). |
| WEB-008 | Runtime changes | By default, Layer 4 stores the latest applicable external preference per scope for the next form initialization. An explicit runtime request can update an open form without resetting the record. Layer 2 reports the result and never queues a refused change. |
| WEB-009 | Personalization mode | Layer 4 establishes and maintains [application readiness](#personalization-mode). Layer 2 exposes personalization state, isolates direct form interaction during live configuration and accepts or cancels only layout changes. |
| WEB-010 | Application authority | Keep application visibility, read-only state, permissions and validation rules in force. |
| WEB-011 | Invalid configuration | Keep the form usable when references are missing, positions conflict or dimensions are invalid. Apply [compatible changes](scope-and-architecture.md#preference-compatibility) independently. Report skipped requests once at the [appropriate scope](mvp-design.md#screen-ownership), preserve the source dataset and prevent duplicate rendering. Fall back to defaults for an unreadable or unsupported document. |
| WEB-012 | Reset layout | In personalization mode, preview the current application defaults. Save accepts the reset. Cancel restores the layout from entry. Neither operation changes business data or application rules. |
| WEB-013 | Component independence | Use the same personalization mechanism for native Blazor and Radzen components. The framework must work independently of vendor personalization features. |

## Personalization mode

**Application authority.** Layer 4 decides when editing has finished and keeps the screen safe through the entire change. It may allow unsaved data. It owns transient text, validation, focus-sensitive edits, external popups and any business operation that could conflict with a change. Layer 2 never infers permission from an editor, the record or its validation state.

- **Prepare.** Before allowing entry or sending a layout, Layer 4 settles or abandons pending input as appropriate. It prevents conflicting new work and waits for, cancels, defers or ignores outstanding business callbacks. Check the result is still current before committing it, even after personalization ends.
- **Enter.** Check the application's current permission on every route into preview, including Reset from outside preview, presets, imports, shortcuts and replacement editors. Omitting a restriction means the host considers entry safe. A refusal ends that request.
- **Isolate.** Layer 2 exposes read-only personalization state from accepted entry through release. Live configuration blocks pointer and keyboard interaction with the protected business controls and form submission while keeping the layout tools operable. This guarantee excludes detached UI, programmatic changes and callbacks already dispatched. The host covers those paths.
- **Exit.** Save layout accepts the preview. Cancel restores the entry preferences under current restrictions. Present the result before releasing isolation. Neither command submits, validates, saves or discards the business record.
- **Deliver.** Read `Initial` once per form. Receiving a preference does not change the mounted form. Local layout Save still takes effect immediately. Layer 4 can request an earlier change with `TryApplyLayoutAsync` when safe. A refusal requires a fresh request. Access revocations always take effect immediately.

**Trade-off.** A move can recreate an editor. The [EXP-003 clean-record policy](experiments/EXP-003-personalization-mode.md) remains a valid application choice. A screen that permits a move with pending text must decide what should survive before allowing it. See the [earlier draft-preservation work](experiments/EXP-003-blazor.md#research-baseline).

## Live configurator

**Layer 2 · [EXP-003 results](experiments/EXP-003-live-configurator.md)** — When entry is permitted, a user can change the width, position and group of an existing field directly on the form or through one panel. This extends the [dataset preview baseline](experiments/EXP-003-personalization-mode.md).

[Acceptance criteria](live-configurator-acceptance.md) · [Implementation plan](live-configurator-plan.md) · [Personalization mode](#personalization-mode)

### FEAT-002 · Interactive resizing

| ID | Agreed behavior |
|---|---|
| WEB-014 | In personalization mode, reserve the full-height 8 CSS px strip at an eligible field’s right edge for resizing. The strip blends into the field at rest. Show a visible edge highlight and an `ew-resize` cursor when the pointer hovers over the strip. |
| WEB-015 | Support horizontal resizing from the right edge and keyboard arrow keys. Start a pointer resize when movement from the initial press reaches 5 CSS px. |
| WEB-016 | Preview the changing width live and show its percentage during the interaction. |
| WEB-017 | Measure against the current group’s available width. Use one percentage point per interactive step by default. Keep this fine adjustment available with [optional snapping](#planned-sizing). Process repeated keys on the same focused field in order, even during a pending step. Clamp each step before reversing direction, including at fractional widths. Preserve the [v1 precision](proposals/personalization-v1.md#input-limits) of untouched requests. |
| WEB-018 | Enforce effective minimum, maximum and inherited resize permissions throughout the interaction, including restrictions at the current destination. |
| WEB-019 | Let fields wrap naturally by default. See [WEB-076](#planned-sizing) for narrow containers. Resizing one field leaves its neighbors’ configured widths and logical order unchanged. |
| WEB-020 | Reset an individual field to its application width, including automatic sizing, subject to the current group’s limits. |
| WEB-021 | Include width changes in live preview, layout Save, Cancel and whole-layout Reset. |
| WEB-022 | Express a changed width as a v1 deviation. Keep independent placement and other preferences intact. |

### FEAT-003 · Interactive reordering

| ID | Agreed behavior |
|---|---|
| WEB-023 | In personalization mode, start an eligible reorder or move when pointer movement from the initial press on the field body reaches 5 CSS px. The body covers the entire field when resizing is unavailable and excludes the resize strip otherwise. |
| WEB-024 | Support pointer and keyboard reordering within the current group. |
| WEB-025 | Show a live insertion indicator at the intended position. |
| WEB-026 | Honor inherited constraints, [fixed residents](mvp-design.md#fixed-residents) and the slots of temporarily hidden fields. |
| WEB-027 | Keep visual order, DOM order and keyboard traversal consistent after the change. |

### FEAT-004 · Movement between groups

| ID | Agreed behavior |
|---|---|
| WEB-028 | Allow a field to be dragged to a permitted group in the same section, including an empty group. |
| WEB-029 | Visually distinguish eligible and prohibited destinations without revealing unauthorized content. |
| WEB-030 | Preview the resulting placement and effective width before the drop. |
| WEB-031 | Respect movement permissions, allowed destinations, receiving rules, independent reorder restrictions and [width compatibility](mvp-design.md#width-precedence). |
| WEB-032 | Move the field as a unit with its label, editor, help and validation display. |

### FEAT-005 · Live configuration panel

| ID | Agreed behavior |
|---|---|
| WEB-033 | Click anywhere in an eligible field’s hitbox, including its right edge, to select it in personalization mode. |
| WEB-034 | Outline the field on pointer hover. Highlight the selected field and its current group. |
| WEB-035 | Show the application defaults and the current effective configuration of the selection. Prefer field labels and group titles to technical keys. |
| WEB-036 | Offer precise controls for percentage width, one-based position and destination group. |
| WEB-037 | Disable prohibited settings and explain the applicable restrictions. Every offered insertion must be possible with the current declarations and preferences. |
| WEB-038 | Keep direct interactions and panel edits synchronized in both directions. Retain prior changes when selection changes. |
| WEB-039 | Reset one property or all preferences for the selected field independently of the rest of the form. |

### FEAT-006 · Configuration generation

| ID | Agreed behavior |
|---|---|
| WEB-040 | Maintain editable layout preferences for the duration of a personalization session. |
| WEB-041 | Generate [JSON v1](proposals/personalization-v1.md) that reproduces the layout on the current authorized declarations. Write only permitted deviations from the defaults, including an accepted width temporarily capped at its destination. Omit a vetoed width. A rejected move drops the destination and dependent order but keeps a valid independent width. Omit losing, blocked and out-of-range orders. See [width export](proposals/personalization-v1.md#exporting-widths). |
| WEB-042 | Show the generated JSON live in the experiment application as edits complete. |
| WEB-043 | Preserve unrelated preferences in the working document when editing a property. Keep the original input available independently of export under the [compatibility rules](scope-and-architecture.md#preference-compatibility). |
| WEB-044 | Allow users to export the generated configuration and reapply it to the same screen. |

### FEAT-007 · Reusable personalization mode

| ID | Agreed behavior |
|---|---|
| WEB-045 | The Blazor engine owns each screen's preview and exposes its state to the host. The [personalizer UI](#personalizer-ui) owns selection and gestures. Both default and replacement tools use the same form isolation. |
| WEB-046 | Provide Personalize, Save layout, Cancel and Reset through the default UI. Accept or discard the session’s changes together. Disable Reset during conflicting layout work, including a layout save waiting for declarations. Reject a Reset already in transit during that wait. |
| WEB-047 | Apply the [same permission check and interaction isolation](#personalization-mode) for every preview entry path. Layout commands must never invoke business submission or replay a business callback. |
| WEB-048 | Prevent conflicting interactions from running at the same time. Let users recover an interrupted gesture without repeating an edit or discarding earlier preview changes. |
| WEB-049 | Handle changes to declarations, permissions and restrictions safely during configuration, including during an active gesture. |
| WEB-050 | Existing field declarations support the configurator without extra per-field markup or application interaction handlers. Native and composed Radzen editors use the same mechanism. |

## Integration requirements

**FEAT-007 · [EXP-004 baseline](experiments/EXP-004-application-integration.md) and [EXP-005 plan](proposals/EXP-005-sivas-form.md).** Keep JSON v1 and one field declaration per editor. Use the [integration checks](live-configurator-acceptance.md#application-integration) to verify the revised boundary.

| ID | Agreed behavior |
|---|---|
| WEB-051 | Declaring, rendering, applying and visually editing layouts requires no application-specific JavaScript or JS interop. Applications choose their own mechanisms for business readiness and external UI. |
| WEB-052 | Declare components, stable IDs, defaults and restrictions through the public Blazor configuration API. A screen needs no second layout definition, rendering switch or per-field interaction handlers. |
| WEB-053 | Layer 2 creates, maintains and disposes the personalization session and its resources for each screen. |
| WEB-054 | Layer 2 owns preview, layout Save, Cancel, Reset, explicit layout application and presentation. Serialize layout operations within a mounted screen. Navigation never depends on completion of a layout request. |
| WEB-055 | Layer 2 exposes live personalization state, maintains direct interaction and submit isolation through preview presentation and attempts focus restoration on exit. Report technical failures and allow safe recovery. Retire a retry prompt when its last waiting operation ends. A focus failure must leave the form usable. |
| WEB-056 | Layer 4 owns readiness before and during a change, authorization, [input interpretation](#application-input-rules), dirty and draft policy, business callbacks and locks, external panels, revision selection, record lifetime, business operations, navigation and persistence. It decides when to resume work. |
| WEB-057 | Layer 2 rejects stale layout commands, retires obsolete layout work and ignores late layout completions after replacement or disposal. It never schedules a business operation, navigation or a retry of a refused request. |
| WEB-058 | Ordinary and custom screens use the same layout contract without manual render synchronization, per-field gesture or callback registration, business reservations or direct session management. Hosts may share application policy across screens. |
| WEB-059 | Native Blazor, Radzen and arbitrary content use the same layout mechanism. Standard Layer 3 adapters forward bindings and events directly. No editor attachment signal, callback tracking or popup protection is required for personalization. See [WEB-073](#independent-adoption-and-thin-wrappers). |

### Editor integration

| ID | Agreed behavior |
|---|---|
| WEB-068 | Keep `SivasLayoutItem` for arbitrary content. Offer [thin Layer 3 wrappers](#independent-adoption-and-thin-wrappers) for common native Blazor and Radzen editors. Register one item and preserve normal binding, validation, event completion and error behavior without another wrapper or readiness registration. |

[Acceptance checks](live-configurator-acceptance.md#editor-integration) · [Layer responsibilities](scope-and-architecture.md#four-layers) · [Editor readiness](scope-and-architecture.md#editor-readiness)

### SivasForm and dirty state

**FEAT-007 · [Acceptance checks](live-configurator-acceptance.md#sivasform-and-dirty-state).** WEB-063 through WEB-065 retain the [EXP-005](experiments/EXP-005-sivas-form.md) workflow choices as optional Layer 4 policies. No screen must implement a dirty workflow.

| ID | Agreed behavior |
|---|---|
| WEB-062 | `SivasForm` supplies one session, layout rendering and isolation around normal Blazor form submission. Load initial preferences and opt into a configurator independently. Publish authorized JSON once per accepted layout Save. Layer 4 owns durable storage and failure reporting. |
| WEB-063 | **Standard prompt · Layer 4.** A host that requires clean entry can offer Save, Discard and Keep editing. It runs only the selected operation, handles failure and decides whether to request entry again. |
| WEB-064 | **Custom policy · Layer 4.** A host may use its own dialog, batch decision or workflow. It owns cancellation and stale decisions. Layer 2 checks current permission synchronously at entry. A later decision requires a fresh request. |
| WEB-065 | **Block or allow · Layer 4.** A host may refuse without a dialog or permit changes with unsaved edits. Omitting a policy adds no clean-record check. A refusal ends an interactive request and leaves editing available. |
| WEB-066 | **Technical safety · Layer 2.** Require a current scope, an exclusive layout operation and, for preview, working interaction isolation. Refuse stale or conflicting requests. Never infer readiness by monitoring editor attachment, validation, binding tasks, arbitrary callbacks or external popups. Recovery can finish an accepted layout operation but cannot restart a refused one. |

See the [form transition policy](scope-and-architecture.md#form-transition-policy) for the distinction between live configuration and application-initiated changes.

### Personalizer UI

**FEAT-007 · [EXP-006](experiments/EXP-006-optional-configurator.md) · [Acceptance](live-configurator-acceptance.md#personalizer-ui).** Choose the layout editor independently of the application's business workflow.

| ID | Agreed behavior |
|---|---|
| WEB-060 | A Blazor application can build and run without the default configurator or its assets. A form without layout tools accepts initial and explicit runtime layouts, with no preview entry path or preview guard. Removing the tools cancels preview and retires outstanding editor requests. |
| WEB-061 | Default and alternative editors use the same [public commands, layout and capabilities](scope-and-architecture.md#personalizer-ui). Reject unavailable fields, prohibited operations and stale edits. Retire commands on exit, replacement and disposal before notifying subscribers. Enforce application permission and authorized export. Scope DOM IDs to the form, keep controls keyboard-accessible and attempt focus restoration on exit. |

## Architectural separation

| ID | Agreed behavior |
|---|---|
| WEB-067 | Every feature and integration must follow the [layer responsibilities and dependency rules](scope-and-architecture.md#four-layers). The configurator and Layer 3 integrations must work independently of each other and communicate through public Layer 2 contracts. Adding or replacing a vendor editor for existing layout capabilities must require no configurator changes. |

The [acceptance checks](acceptance-criteria.md#architectural-separation) apply to managed code, browser code, assets and saved layouts. See the [WEB-067 evidence](experiments/EXP-008-radzen-integration.md#web-067-audit).

### Independent adoption and thin wrappers

| ID | Agreed behavior |
|---|---|
| WEB-069 | **Independent adoption.** Core must support preference parsing, resolution, editing and serialization in plain .NET. Inspection and editing must use the current declaration and preferences, even when supplied an [outdated resolution](mvp-design.md#result-reuse). Blazor with Core must support generic layout declarations, rendering and explicit layout application without Layer 3. Adding the optional Layer 2 configurator must enable visual editing without requiring any Layer 3 integration. |
| WEB-070 | **Thin integration.** A standard Layer 3 wrapper registers one item, forwards parameters and events, and preserves ordinary binding semantics. It requires no additional JavaScript, lifecycle coordination or workflow logic for personalization. |
| WEB-071 | **API preservation.** Expose the underlying component's public parameters, events and templates alongside personalization settings as a flat, strongly typed parameter list. Preserve names, types, defaults and binding behavior. Document any unavoidable differences under WEB-073. |
| WEB-072 | **Centralized infrastructure.** Layer 2 owns layout rendering, layout operation state and recovery. Live configuration adds interaction isolation and gesture handling. Layer 4 may opt into a separate popup guard for affected forms. Protect linked panels that become visible during the lock through dismissal, including when opening coincides with release. Layers 1–3 never coordinate business callbacks or decide when application work is safe. Layers 1–2 remain vendor-independent. |
| WEB-073 | **Explicit exceptions.** Document and regression-test unavoidable deviations from WEB-070 or WEB-071 needed for component fidelity. Keep them local to Layer 3 and respect WEB-067. An exception cannot assign readiness, business event suppression or external popup policy to the adapter. |

[Architecture](scope-and-architecture.md#thin-editor-wrappers) · [Independent adoption checks](acceptance-criteria.md#architectural-separation) · [Wrapper checks](live-configurator-acceptance.md#editor-integration)

### Application input rules

| ID | Agreed behavior |
|---|---|
| WEB-074 | **Layer 4 owns business input interpretation, parsing and validation.** This includes deciding whether input is complete, how to normalize it and which errors to report, even in a reusable application component. Layers 1–3 must not impose or override such rules. Layer 3 forwards values and reported state. Layer 2 does not inspect business input to authorize layout changes. WEB-073 cannot transfer input rules into the framework. |

[Architecture](scope-and-architecture.md#application-input-rules) · [EXP-008 acceptance](live-configurator-acceptance.md#popup-editors)

## Planned sizing

**Agreed for future implementation.** WEB-003 remains unchanged. Width is relative to the resolved group. Neither feature introduces grid coordinates, spans or breakpoints into JSON v1.

| ID | Agreed behavior |
|---|---|
| WEB-075 | **Optional grid snapping · FEAT-002.** Let the application enable a configurable alignment grid for the Layer 2 configurator. Offer pointer and keyboard snapping to permitted widths relative to the current group, with a precise percentage override. Default to off. Respect WEB-017 and WEB-018. Never round an untouched request or change another field to make it fit. |
| WEB-076 | **Responsive form layout · FEAT-001.** Let the application opt into stacking at a container breakpoint, including on screens without a configurator. Preserve logical, visual and keyboard order, visibility, restrictions, values and focus. Reflow alone must leave preferences unchanged and restore the current resolved widths when space returns. |

[Layer responsibilities](scope-and-architecture.md#planned-sizing) · [Snapping checks](live-configurator-acceptance.md#optional-grid-snapping) · [Responsive checks](acceptance-criteria.md#responsive-form-layout)

## Deferred

**FEAT-008 · User-controlled visibility is deferred.** Application-controlled hiding, authorization, read-only rules and reserved slots remain in force. Revisit user hide and restore when the preference format and eligibility rules for required and restricted fields are in scope. This iteration adds no visibility preference or visibility control.

Vertical resizing, resizing multiple fields together, alignment to neighboring edges, undo/redo history, touch-specific refinements, persistent storage, user management, shared or named layouts, dynamic creation of components or containers, data-grid personalization and performance optimization are outside this iteration.

## Relationship to SIVAS Standard

The [native inventory](../reference/sivas-personalization-requirements.md) and [Web assessments](sivas-web-requirement-ratings.md#ranked-checks) inform the following parts of the experiment.

| Native check | Web scope |
|---|---|
| FM-03 and FC-09 | Respect conditional availability and existing access rules when fields move. The application retains authority under WEB-010. |
| FM-02 | FEAT-007 keeps preview and acceptance local to the session. The host owns business edits. |
| FM-05, DX-01 and DX-03 | FEAT-002 through FEAT-005 extend the earlier dataset checks with interactive sizing and placement inside the existing hierarchy. The panel provides an alternative to dragging. |
| DX-02 | The earlier available-fields candidate is deferred as FEAT-008. |

The [earlier ratings](sivas-web-requirement-ratings.md#ranked-checks) assessed narrower movement and sizing options. Their estimates do not cover the full live configurator. Native customization controls and full desktop parity remain outside this experiment.
