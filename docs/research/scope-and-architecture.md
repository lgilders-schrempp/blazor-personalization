# SIVAS Web personalization

**MVP 01 · Agreed research architecture · 17 December 2026**

SIVAS Web is the application target. Test a standalone framework for [declarative form layout](sivas-web-requirements.md) in a purpose-built application. The aim is to let developers declare each field once while minimizing recurring screen code.

The [MVP design](mvp-design.md) defines declarations, resolution and rendering. The [live configurator experiment](experiments/EXP-003-live-configurator.md) demonstrated field editing. The [integration requirements](sivas-web-requirements.md#integration-requirements) now define which work moves out of the application.

## Three layers

The application integrates three framework layers. [EXP-004](experiments/EXP-004-application-integration.md) keeps the default UI inside the Blazor library while separating its responsibilities from the session. The [Radzen comparison](implementation-plan.md#radzen-boundary) continues to use one composed editor.

| Layer or consumer | Responsibility | Boundary |
|---|---|---|
| 1. Framework-independent core | Define the JSON preference format. Resolve requests against the current declarations, defaults and constraints. | Keep UI framework types, editor instances and vendor parameters out of the format and resolver. |
| 2. Blazor framework | Register declarations, coordinate [screen-wide resolution](mvp-design.md#screen-ownership) and render each section. Own the session, input guard, focus, render timing and safe transitions. | Keep state per screen. Support native Blazor without Radzen and layout application without the personalizer UI. |
| 3. Radzen integration | Adapt Radzen editors, parameters and input events to the shared framework contract. | Keep vendor-specific handling in reusable components. |
| Application | Declare fields, layout options and bindings. Supply dirty state, validation, Save, Discard, access rules and configuration data. | Keep authority over business decisions. The screen needs no personalization scripts or lifecycle coordination. |

For example, the screen declares where an editor may move. The core resolves the requested destination. Blazor renders the editor there with its label and validation message. The Radzen integration handles any editor-specific behavior. The screen still decides whether the value is required.

## Personalizer UI

**Current boundary.** The default UI presents toolbar actions, the field panel, the layout-entry prompt, busy and waiting states, selection, drag previews and keyboard gestures. Layer 2 decides which actions are safe, coordinates the record and layout, and owns the browser guard. The application owns record navigation, business prompts, validation and permissions. See the [migration proposal](proposals/EXP-004-application-integration.md#controls-and-prompts).

**Deferred delivery goal · [WEB-060](sivas-web-requirements.md#personalizer-ui).** Package the default UI as an optional library that depends on the engine. Keep the engine independent of the UI so applications can apply a layout without loading gesture handling or configuration controls.

The application-facing configuration and business contracts support screen authors. The [backlogged personalizer API](sivas-web-requirements.md#personalizer-api-backlog) serves authors of alternative UIs. Its exact types and signatures remain open.

## Preference format

**Decision · 16 December 2026** — Store only deviations from the application defaults in the JSON dataset. The application supplies the current declarations, defaults and restrictions. The core combines them with the requested changes to produce a resolved layout for rendering.

A width preference alone leaves the field’s parent and order under application control. A later change to the default parent therefore takes effect without a dataset update. Storing a full layout would freeze unrelated defaults and require more updates when screens change.

See [WEB-007](sivas-web-requirements.md), the [agreed MVP format](proposals/personalization-v1.md) and its [JSON Schema](proposals/personalization-v1.schema.json).

## Component width

**MVP decision · 16 December 2026** — Use `widthPercent` as the sole sizing property. Accept a number greater than 0 and at most 100, subject to the [v1 precision limit](proposals/personalization-v1.md#input-limits) and the field’s original bounds. Start with the application default when the preference is omitted or invalid.

A destination may narrow a valid width when resizing is permitted. A veto protects the declared default under the [width precedence rules](mvp-design.md#width-precedence). A field set to 50% requests half the available width of whichever container receives it. This keeps the same meaning for native Blazor and Radzen editors without requiring a shared grid or a fixed pixel size. Check how spacing and wrapping affect the rendered result in [EXP-003](verification-plan.md#datasets).

## Preference compatibility

**Decision · 16 December 2026** — Validate each requested change against the current screen. Apply independent valid changes even when others fail. A position requested as part of a move depends on that destination being allowed.

- **Identity.** Keep a component’s ID for the lifetime of the same logical field. Never reuse retired IDs.
- **Format.** Version the JSON format independently of component identities. Use application defaults when the document is unreadable or its version is unsupported.
- **Capabilities.** Check the current declaration and constraints. The MVP needs no per-component version numbers.

| Change to the screen | Agreed behavior |
|---|---|
| A field is new or a default changes | Apply current defaults wherever the dataset makes no request. |
| A caption or editor implementation changes | Keep the stable field ID if the field still represents the same thing. Apply preferences that the current declaration permits. |
| A field is removed or unauthorized | Skip its entry. Never create or reveal it. For [temporary hiding](mvp-design.md#temporary-hiding), retain the declared, authorized field’s layout slot. The application supplies current values when it returns. |
| A different field replaces the original | Give it a new ID. Never reuse a retired ID or infer a match from a label or position. |
| An input width is invalid under the original declaration | Use the current default width and retain any independent valid change. Apply destination constraints separately for permitted moves. |
| A destination disappears or becomes forbidden | Keep the default placement, ignore ordering tied to that destination and retain any valid width. |
| A container has fewer slots than requested | Keep a permitted move, report the invalid position and use the [placement fallback](proposals/personalization-v1.md#resolving-placement). |

Record skipped requests and their reasons in diagnostics. Leave the source dataset intact when loading. A temporarily unavailable field can recover its preferences when it returns. A previously incompatible request can also become valid again. Migration and permanent cleanup are deferred until persistence enters scope.

The [earlier proposal](proposals/functional-specification.md#104-application-updates) and [EXP-001 observations](experiments/EXP-001-dataset-switching.md) provide historical context. See the [EXP-003 datasets](verification-plan.md#datasets) and [browser evidence](experiments/EXP-003-personalization-mode.md).

## Scope boundaries

- [Q-008](open-questions.md#core-contract) is settled for the MVP. Use the [existing rendering design](mvp-design.md#registration-and-rendering) and the [paired-page baseline](verification-plan.md#implementation-overhead) to assess the next iteration.
- The [original EXP-003 proposal](proposals/EXP-003-sivas-field-layout.md) describes possible ways to supply field content. The [verification plan](verification-plan.md) describes the completed comparison. Reparenting during preview may recreate disabled editors. Verify normal form behavior after exit.
- The framework targets SIVAS Web. Portability to other UI frameworks, arbitrary vendor support and retrofitting existing forms are outside this experiment. Production architecture remains undecided.

## Research history

The [draft-preserving implementation](experiments/EXP-003-blazor.md#research-baseline) records the costs of switching layouts mid-edit. The [original scope](proposals/vision-and-scope.md), [functional draft](proposals/functional-specification.md) and [roadmap](proposals/roadmap.md) preserve the earlier universal framework proposal. Its portability goals and optional vendor layer belong to that proposal. The [demo architecture](demo/architecture.md) describes the [archived implementation](../../archive/attribute-demo/README.md) used for the initial experiments.
