# SIVAS Web personalization requirements

**MVP 01 · Agreed research scope · 17 December 2026**

[Live configurator](#live-configurator) · [Integration requirements](#integration-requirements) · [SivasForm and dirty state](#sivasform-and-dirty-state) · [Personalizer API backlog](#personalizer-api-backlog) · [Deferred scope](#deferred)

## Declarative component layout

A screen author declares each field once. In personalization mode the user can preview a JSON layout on the open form, then accept it or return to the previous layout. The [standalone framework](scope-and-architecture.md) owns personalization. The application owns the form and its rules.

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
| WEB-008 | Runtime changes | Preview layouts without reloading the application or resetting the business record. Defer externally supplied layout changes until a [safe point](#personalization-mode). |
| WEB-009 | Personalization mode | Require a clean business record before entry. Handle pending edits through the configured [dirty-state workflow](#sivasform-and-dirty-state). Disable business input and submission during live preview. Save the layout or cancel to exit. |
| WEB-010 | Application authority | Keep application visibility, read-only state, permissions and validation rules in force. |
| WEB-011 | Invalid configuration | Keep the form usable when references are missing, positions conflict or dimensions are invalid. Apply [compatible changes](scope-and-architecture.md#preference-compatibility) independently. Report skipped requests once at the [appropriate scope](mvp-design.md#screen-ownership), preserve the source dataset and prevent duplicate rendering. Fall back to defaults for an unreadable or unsupported document. |
| WEB-012 | Reset layout | In personalization mode, preview the current application defaults. Save accepts the reset. Cancel restores the layout from entry. Neither operation changes business data or application rules. |
| WEB-013 | Component independence | Use the same personalization mechanism for native Blazor and Radzen components. The framework must work independently of vendor personalization features. |

## Personalization mode

- **Enter.** The application reports dirty state, validation and pending work. Layer 2 also checks the edit context and browser for unsynchronized or rejected input. All three [dirty-state workflows](#sivasform-and-dirty-state) require a clean record before the first layout change. Only an explicit business Discard may abandon edits.
- **Preview.** Layout controls remain usable. Business fields and actions that change the record are disabled. Preview and reset cannot commit input, submit the form or replay business callbacks. Visibility, permissions and restrictions still apply immediately.
- **Exit.** Save accepts the preview as the active layout. Cancel discards all preview changes, including reset, and reapplies the entry preferences against current application rules. Resume normal editing of the same record. Layout Save is independent of saving the business record. The experiment keeps the accepted preferences in memory.
- **External updates.** A safe point is outside preview, with no pending business input or save and with the application confirming the current record is safe to update. An incoming layout must wait while either workflow is active. Apply it against the current declarations at a safe point. Under the [provisional EXP-003 policy](open-questions.md#personalization-mode), the latest waiting dataset takes precedence as soon as the record is safe, including after layout Save or Cancel.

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
| WEB-041 | Generate [JSON v1](proposals/personalization-v1.md) containing only deviations needed to reproduce the layout against current application defaults. |
| WEB-042 | Show the generated JSON live in the experiment application as edits complete. |
| WEB-043 | Preserve unrelated preferences when editing a property. Keep the original input available under the [compatibility rules](scope-and-architecture.md#preference-compatibility). |
| WEB-044 | Allow users to export the generated configuration and reapply it to the same screen. |

### FEAT-007 · Reusable personalization mode

| ID | Agreed behavior |
|---|---|
| WEB-045 | The Blazor engine owns each screen’s preview. The [default personalizer UI](#personalizer-ui) manages selection and direct interaction for that screen. |
| WEB-046 | Provide Personalize, Save layout, Cancel and Reset through the default UI. The framework accepts or discards the session’s changes together. |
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
| WEB-054 | Layer 2 coordinates entry, preview, layout Save, Cancel, Reset and deferred layout updates. It resumes editing only when the accepted layout is ready. |
| WEB-055 | Layer 2 detects pending browser input, locks and unlocks business interaction, manages focus and waits for rendering. |
| WEB-056 | The application owns the record, validation, authorization and business operations. It reports dirty and saving state and selects how to resolve pending edits through [SivasForm](#sivasform-and-dirty-state). |
| WEB-057 | Layer 2 coordinates the original request with the selected workflow. Prevent concurrent decisions and ignore stale actions, including late completions after cancellation, record replacement or disposal. |
| WEB-058 | A screen requires no personalization-specific lifecycle overrides, manual refreshes, synchronization flags or direct session management. |
| WEB-059 | Reusable component integrations handle vendor-specific input and event behavior. Native Blazor and Radzen editors use the same screen contract. |

### SivasForm and dirty state

**FEAT-007 · [EXP-005 results](experiments/EXP-005-sivas-form.md) · [Acceptance checks](live-configurator-acceptance.md#sivasform-and-dirty-state).** A screen author supplies the record, edit context and field declarations once. `IsDirty` reports current business state. It never authorizes entry on its own.

| ID | Agreed behavior |
|---|---|
| WEB-062 | [`SivasForm`](proposals/EXP-005-sivas-form.md#target-screen-api) is the single screen API for personalization and the built-in configurator. The same Blazor library supplies the controls, session, form protection and layout rendering. An ordinary form needs no separate owner, toolbar, panel, prompt, guard or session wiring. `Initial` supplies preferences and `OnLayoutChanged` reports the authorized JSON for each layout Save once to the application. |
| WEB-063 | **Standard.** With `OnSave` and `OnDiscard`, the built-in prompt offers Save, Discard and Keep editing. Only the chosen business operation runs. The application validates, persists or restores the record and explicitly confirms success. Keep editing cancels the request and preserves input. |
| WEB-064 | **Custom.** With `OnResolveDirty`, the application handles the decision and its business workflow. Invoke it once for a dirty entry request, without a second prompt or automatic Save or Discard. The application can confirm resolution or decline. A pending decision blocks entry. |
| WEB-065 | **Block only.** With `IsDirty` and no resolution callbacks, explain a blocked entry and preserve editing. The framework starts no business operation and retains no entry request. After resolving edits independently, the user can request personalization again. |
| WEB-066 | **Shared entry rule.** Clean entry skips resolution. After standard or custom resolution, recheck the current request, record, edit revision, business readiness, validation and browser input before preview. Resume the original request at most once. Returning from a callback, staging a batch or clearing a dirty flag alone cannot authorize entry. Cancellation, failure and stale results leave the layout unchanged. |

Apply the same rule to Personalize, Reset, presets and shortcuts that would start a preview. An incoming layout waits for a [safe point](#personalization-mode) without starting dirty resolution. Business Save and Discard remain separate from layout Save and Cancel.

### Personalizer UI

The [built-in configurator](scope-and-architecture.md#personalizer-ui) is part of WEB-062. Layer 2 keeps presentation separate from coordination internally. A custom business prompt uses WEB-064 and needs no replacement configurator.

| ID | Deferred option |
|---|---|
| WEB-060 | Revisit separate packaging or running without the default configurator if a concrete application needs it. The earlier optional-library proposal is outside EXP-005. |

### Personalizer API backlog

API design, delivery and the [replacement UI check](live-configurator-acceptance.md#personalizer-api-backlog) are deferred. The screen API in WEB-052 and WEB-062 remains in scope.

| ID | Deferred behavior |
|---|---|
| WEB-061 | Expose personalization state, capabilities, commands and change notifications through a public API for UI authors. The default personalizer and alternatives must use the same public surface without privileged access. |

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
