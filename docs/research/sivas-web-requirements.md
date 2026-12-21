# SIVAS Web personalization requirements

**MVP 01 · Closed across four layers · 21 December 2026**

The [reference application](../../README.md#run-the-reference-application) demonstrates the [agreed integration scope](acceptance-criteria.md#four-layer-reference-application). The [closeout](mvp-01-closeout.md) records verification and remaining boundaries.

[Live configurator](#live-configurator) · [Integration requirements](#integration-requirements) · [SivasForm and dirty state](#sivasform-and-dirty-state) · [Optional configurator](#personalizer-ui) · [Architectural separation](#architectural-separation) · [Independent adoption and thin wrappers](#independent-adoption-and-thin-wrappers) · [Application input rules](#application-input-rules) · [Deferred scope](#deferred)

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
| WEB-008 | Runtime changes | Preview layouts without reloading the application or resetting the business record. Keep the latest incoming revision queued until an eligible [safe point](#personalization-mode), subject to any application [readiness reservation](scope-and-architecture.md#incoming-layout-readiness). |
| WEB-009 | Personalization mode | Require a clean business record before entry. Handle pending edits through the configured [dirty-state workflow](#sivasform-and-dirty-state). Disable business input and submission during live preview. Save the layout or cancel to exit. |
| WEB-010 | Application authority | Keep application visibility, read-only state, permissions and validation rules in force. |
| WEB-011 | Invalid configuration | Keep the form usable when references are missing, positions conflict or dimensions are invalid. Apply [compatible changes](scope-and-architecture.md#preference-compatibility) independently. Report skipped requests once at the [appropriate scope](mvp-design.md#screen-ownership), preserve the source dataset and prevent duplicate rendering. Fall back to defaults for an unreadable or unsupported document. |
| WEB-012 | Reset layout | In personalization mode, preview the current application defaults. Save accepts the reset. Cancel restores the layout from entry. Neither operation changes business data or application rules. |
| WEB-013 | Component independence | Use the same personalization mechanism for native Blazor and Radzen components. The framework must work independently of vendor personalization features. |

## Personalization mode

- **Enter.** The application reports dirty state, validation and pending work. Layer 2 also checks the edit context and browser for unsynchronized or rejected input. All three [dirty-state workflows](#sivasform-and-dirty-state) require a clean record before the first layout change. Only an explicit business Discard may abandon edits.
- **Preview.** Layout controls remain usable. Business fields and actions that change the record are disabled. Preview and reset cannot commit input, submit the form or replay business callbacks. Visibility, permissions and restrictions still apply immediately.
- **Exit.** Save accepts the preview as the active layout. Cancel discards all preview changes, including reset, and reapplies the entry preferences against current application rules. Resume normal editing of the same record. Layout Save is independent of saving the business record. The experiment keeps the accepted preferences in memory.
- **External updates.** A safe point is outside preview, with no pending business input or save and with settled editors and any optional application delivery policy granting a reservation. An incoming layout must wait while either workflow is active. Apply it against the current declarations at a safe point. The latest waiting revision takes precedence at the next eligible delivery, including after layout Save or Cancel.

**EXP-003.** The host treats a record as dirty from the first input event until a successful business save or explicit discard, even if the user retypes the original value. The [browser checks](experiments/EXP-003-personalization-mode.md) also cover focused text and partial numbers that the model alone cannot identify.

**Trade-off.** Users finish or discard edits before reorganizing a form. This removes the need to transfer partial input, parse errors and caret positions between recreated editors. The [earlier implementation](experiments/EXP-003-blazor.md#research-baseline) tested that more demanding behavior.

## Live configurator

**Layer 2 · [EXP-003 results](experiments/EXP-003-live-configurator.md)** — After settling business edits, a user can change the width, position and group of an existing field directly on the form or through one panel. This extends the [dataset preview baseline](experiments/EXP-003-personalization-mode.md).

[Acceptance criteria](live-configurator-acceptance.md) · [Implementation plan](live-configurator-plan.md) · [Personalization mode](#personalization-mode)

### FEAT-002 · Interactive resizing

| ID | Agreed behavior |
|---|---|
| WEB-014 | In personalization mode, reserve the full-height 8 CSS px strip at an eligible field’s right edge for resizing. The strip blends into the field at rest. Show a visible edge highlight and an `ew-resize` cursor when the pointer hovers over the strip. |
| WEB-015 | Support horizontal resizing from the right edge and keyboard arrow keys. Start a pointer resize when movement from the initial press reaches 5 CSS px. |
| WEB-016 | Preview the changing width live and show its percentage during the interaction. |
| WEB-017 | Measure against the current group’s available width. Use one percentage point per interactive step. Preserve the [v1 precision](proposals/personalization-v1.md#input-limits) of untouched requests. |
| WEB-018 | Enforce effective minimum, maximum and inherited resize permissions throughout the interaction, including restrictions at the current destination. |
| WEB-019 | Let fields wrap naturally. Resizing one field leaves its neighbors’ configured widths and logical order unchanged. |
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
| WEB-035 | Show the application defaults and the current effective configuration of the selection. |
| WEB-036 | Offer precise controls for percentage width, one-based position and destination group. |
| WEB-037 | Disable prohibited settings and explain the applicable restrictions. |
| WEB-038 | Keep direct interactions and panel edits synchronized in both directions. Retain prior changes when selection changes. |
| WEB-039 | Reset one property or all preferences for the selected field independently of the rest of the form. |

### FEAT-006 · Configuration generation

| ID | Agreed behavior |
|---|---|
| WEB-040 | Maintain editable layout preferences for the duration of a personalization session. |
| WEB-041 | Generate [JSON v1](proposals/personalization-v1.md) containing only deviations needed to reproduce the layout against current application defaults. Omit rejected orders, including collision losers and unreachable slots. |
| WEB-042 | Show the generated JSON live in the experiment application as edits complete. |
| WEB-043 | Preserve unrelated preferences in the working document when editing a property. Keep the original input available independently of export under the [compatibility rules](scope-and-architecture.md#preference-compatibility). |
| WEB-044 | Allow users to export the generated configuration and reapply it to the same screen. |

### FEAT-007 · Reusable personalization mode

| ID | Agreed behavior |
|---|---|
| WEB-045 | The Blazor engine owns each screen’s preview. The [default personalizer UI](#personalizer-ui) manages selection and direct interaction for that screen. |
| WEB-046 | Provide Personalize, Save layout, Cancel and Reset through the default UI. The framework accepts or discards the session’s changes together. Disable Reset whenever the owner cannot take the request, including during an open decision or a layout save waiting for declarations. Reject a Reset already in transit during that wait. |
| WEB-047 | Enforce the [clean-record workflow](#personalization-mode) for every entry path. Keep business input, submission and callbacks isolated from configuration. |
| WEB-048 | Prevent conflicting interactions from running at the same time. |
| WEB-049 | Handle changes to declarations, permissions and restrictions safely during configuration, including during an active gesture. |
| WEB-050 | Existing field declarations support the configurator without extra per-field markup or application interaction handlers. Native and composed Radzen editors use the same mechanism. |

## Integration requirements

**FEAT-007 · [EXP-004 baseline](experiments/EXP-004-application-integration.md) and [EXP-005 plan](proposals/EXP-005-sivas-form.md).** A screen author declares each field once and supplies business behavior. The [integration checks](live-configurator-acceptance.md#application-integration) extend the [tested configurator](experiments/EXP-003-live-configurator.md). Keep JSON v1 and the existing [clean-record workflow](#personalization-mode).

| ID | Agreed behavior |
|---|---|
| WEB-051 | Integrating personalization requires zero application-specific JavaScript or JS interop. Reusable libraries own any browser code they require. |
| WEB-052 | Declare components, stable IDs, defaults and restrictions through the public Blazor configuration API. A screen needs no second layout definition, rendering switch or per-field interaction handlers. |
| WEB-053 | Layer 2 creates, maintains and disposes the personalization session and its resources for each screen. |
| WEB-054 | The Layer 2 foundation owns rendering and safe transitions for preview entry, layout Save, Cancel, Reset, incoming delivery and form changes. It resumes editing after presenting the accepted layout. Each editor that needs setup stays protected until ready. |
| WEB-055 | The Layer 2 foundation checks managed editor work and pending browser input, locks and unlocks business interaction, manages focus and waits for rendering. Use the same input protection for guarded business operations and form transitions with or without workflow assistance. |
| WEB-056 | Layer 4 owns record lifetime, [input interpretation and validation](#application-input-rules), authorization, actual business Save and Discard, navigation, business readiness and persistence of data and layout preferences. It reports business state and confirms operation outcomes. It chooses the resolution workflow and provides custom decision UI when needed. |
| WEB-057 | The Layer 2 foundation owns cancellation, stale-request checks and single-use continuation. Prevent concurrent decisions and ignore stale actions, including late completions after cancellation, record replacement or disposal. Optional assistance presents the standard prompt or calls the application resolver through the same guard. |
| WEB-058 | Ordinary and custom screens use the same form contract without application-specific lifecycle overrides, interop, manual refreshes, synchronization flags or direct session management. The application explicitly requests guarded operations and form transitions where its workflow needs them. |
| WEB-059 | Native Blazor and Radzen editors use the same screen contract. Layer 3 forwards bindings, events and any required setup signals through the public [Layer 2 readiness contract](scope-and-architecture.md#editor-readiness). Layer 2 coordinates readiness and enforces the input guard. Isolate any necessary component-specific handling, including [external popups](live-configurator-acceptance.md#popup-editors), in Layer 3 under [WEB-073](#independent-adoption-and-thin-wrappers). |

### Editor integration

| ID | Agreed behavior |
|---|---|
| WEB-068 | Keep `SivasLayoutItem` available for arbitrary content and existing controls. Provide optional [thin Layer 3 wrappers](#independent-adoption-and-thin-wrappers) for common native Blazor and Radzen editors. Each registers one layout item and preserves binding and validation. Ordinary bindings and business callbacks automatically participate in Layer 2 protection throughout setup and asynchronous changes. The screen needs no outer wrapper or manual readiness registration. |

[Acceptance checks](live-configurator-acceptance.md#editor-integration) · [Layer responsibilities](scope-and-architecture.md#four-layers) · [Editor readiness](scope-and-architecture.md#editor-readiness)

### SivasForm and dirty state

**FEAT-007 · [EXP-005 results](experiments/EXP-005-sivas-form.md) · [Acceptance checks](live-configurator-acceptance.md#sivasform-and-dirty-state).** A screen author supplies the record, edit context and field declarations once. `IsDirty` reports current business state. It never authorizes entry on its own.

| ID | Agreed behavior |
|---|---|
| WEB-062 | [SivasForm](../../src/Sivas.Personalization.Blazor/SivasForm.razor) supplies one session, form protection and layout rendering. Set `Initial` to load preferences and opt in per form with `Configurator` using the same fields, bindings and business callbacks. The optional `OnLayoutChanged` delivers authorized JSON once per layout Save. Use the same façade with or without a configured dirty workflow or configurator. |
| WEB-063 | **Standard.** The configured `OnSave` and `OnDiscard` callbacks enable the built-in Save, Discard and Keep editing prompt for dirty preview or requested departure. Only the chosen business operation runs. The application validates, persists or restores the record and explicitly confirms success. Keep editing cancels the request and preserves input. |
| WEB-064 | **Custom.** With `OnResolveDirty`, invoke the application resolver once for a dirty preview or requested departure. The application owns the decision and supplies the selected operation to the guarded request. It can decline without an operation. Show no additional prompt and run no automatic Save or Discard. Signal cancellation when the owner withdraws the decision so the application can dismiss its obsolete UI. |
| WEB-065 | **Block only.** Without resolution callbacks, preserve editing, explain why an unsafe preview or requested departure is blocked and retire that request. Independent submit, Save and Discard remain available through the form guard. A fresh request is required after the application resolves edits. |
| WEB-066 | **Shared transition rule.** Clean preview or departure skips dirty resolution. When only startup, connection failure or an outstanding editor callback blocks a clean form, refuse the transition and require a fresh request. Explain unavailability on preview and requested departure. Run no prompt, resolver or business operation. Pending edits and rejected input still use the configured dirty workflow, including while a callback is outstanding. Before continuing after a single confirmed resolution, recheck request, record, edit revision, business readiness, validation and browser input. Callback return, a staged batch or a cleared dirty flag alone cannot authorize continuation. |

Apply the same entry rule to Personalize, Reset, presets and shortcuts that would start a preview. An incoming layout waits silently for a [safe point](#personalization-mode). Use the [form transition policy](scope-and-architecture.md#form-transition-policy) to distinguish departure, retained-record replacement and updates to declarations. Business Save and Discard have their own guarded entry points.

### Personalizer UI

**FEAT-007 · [EXP-006](proposals/EXP-006-optional-configurator.md) · [Acceptance](live-configurator-acceptance.md#personalizer-ui).** Choose the layout editor independently of the dirty-state workflow. WEB-064 changes the business decision UI only.

| ID | Agreed behavior |
|---|---|
| WEB-060 | A Blazor application can build and run without the default configurator or its assets. A form without an editor applies initial and incoming layouts, protects pending edits and supplies no preview entry path. Removing an editor cancels its preview and pending preview request. Preserve business input and keep the latest incoming revision queued until eligible. |
| WEB-061 | The [public contract](scope-and-architecture.md#personalizer-ui) gives the default and alternative editors the same form-local commands, resolved layout, field capabilities and change notifications. Reject unavailable fields, prohibited operations and stale edits. Retire commands on exit, replacement and disposal before calling subscribers. Keep the clean-record rule and authorized export under framework control. Scope DOM IDs to the form, keep controls keyboard-accessible and restore focus on exit. |

## Architectural separation

| ID | Agreed behavior |
|---|---|
| WEB-067 | Every feature and integration must follow the [layer responsibilities and dependency rules](scope-and-architecture.md#four-layers). The configurator and Layer 3 integrations must work independently of each other and communicate through public Layer 2 contracts. Adding or replacing a vendor editor for existing layout capabilities must require no configurator changes. |

The [acceptance checks](acceptance-criteria.md#architectural-separation) apply to managed code, browser code, assets and saved layouts. See the [WEB-067 evidence](experiments/EXP-008-radzen-integration.md#web-067-audit).

### Independent adoption and thin wrappers

| ID | Agreed behavior |
|---|---|
| WEB-069 | **Independent adoption.** Core must support preference parsing, resolution, editing and serialization in plain .NET. Blazor with Core must support generic layout declarations, rendering, form protection and layout delivery without Layer 3. Adding the optional Layer 2 configurator must enable visual editing without requiring any Layer 3 integration. |
| WEB-070 | **Thin integration.** A standard Layer 3 wrapper registers one item, forwards parameters and events, and connects bindings to shared Layer 2 services. It requires no additional JavaScript, lifecycle coordination or workflow logic for personalization. |
| WEB-071 | **API preservation.** Expose the underlying component's public parameters, events and templates alongside personalization settings as a flat, strongly typed parameter list. Preserve names, types, defaults and binding behavior. Document any unavoidable differences under WEB-073. |
| WEB-072 | **Centralized infrastructure.** The Layer 2 foundation owns personalization JavaScript, form guarding, lifecycle coordination, readiness tracking and safe continuation. Optional Layer 2 prompt and workflow assistance use that infrastructure. The optional configurator owns editing gestures and tools. These responsibilities are independent of vendor types, APIs and markup. |
| WEB-073 | **Explicit exceptions.** Any component-specific adaptation beyond WEB-070 or departure from WEB-071 requires a documented technical reason and regression coverage. Keep the exception in Layer 3 and limit it to the affected behavior. It must preserve the shared guard and the dependency rules of WEB-067. |

[Architecture](scope-and-architecture.md#thin-editor-wrappers) · [Independent adoption checks](acceptance-criteria.md#architectural-separation) · [Wrapper checks](live-configurator-acceptance.md#editor-integration)

### Application input rules

| ID | Agreed behavior |
|---|---|
| WEB-074 | **Layer 4 owns business input interpretation, parsing and validation.** This includes deciding whether input is complete, how to normalize it and which errors to report, even when those rules live in a reusable application component. Layers 1–3 must not impose or override such rules. Layer 3 forwards values and reported state. Layer 2 protects pending or rejected edits using those signals. WEB-073 cannot transfer input rules into the framework. |

[Architecture](scope-and-architecture.md#application-input-rules) · [EXP-008 acceptance](live-configurator-acceptance.md#popup-editors)

## Deferred

**FEAT-008 · User-controlled visibility is deferred.** Application-controlled hiding, authorization, read-only rules and reserved slots remain in force. Revisit user hide and restore when the preference format and eligibility rules for required and restricted fields are in scope. This iteration adds no visibility preference or visibility control.

Vertical resizing, resizing multiple fields together, additional snapping, undo/redo history, touch-specific refinements, persistent storage, user management, shared or named layouts, dynamic creation of components or containers, grid-specific personalization and performance optimization are outside this iteration.

## Relationship to SIVAS Standard

The [native inventory](../reference/sivas-personalization-requirements.md) and [Web assessments](sivas-web-requirement-ratings.md#ranked-checks) inform the following parts of the experiment.

| Native check | Web scope |
|---|---|
| FM-03 and FC-09 | Respect conditional availability and existing access rules when fields move. The application retains authority under WEB-010. |
| FM-02 | FEAT-007 keeps preview and acceptance local to the session. The host owns business edits. |
| FM-05, DX-01 and DX-03 | FEAT-002 through FEAT-005 extend the earlier dataset checks with interactive sizing and placement inside the existing hierarchy. The panel provides an alternative to dragging. |
| DX-02 | The earlier available-fields candidate is deferred as FEAT-008. |

The [earlier ratings](sivas-web-requirement-ratings.md#ranked-checks) assessed narrower movement and sizing options. Their estimates do not cover the full live configurator. Native customization controls and full desktop parity remain outside this experiment.
