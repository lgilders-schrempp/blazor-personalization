# SIVAS Web personalization requirements

**MVP 01 · Agreed research scope · 16 December 2026**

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
| WEB-009 | Personalization mode | Require a clean business record before entry. Let the user save or discard pending edits, or stay in the form. Disable business input and submission during live preview. Save the layout or cancel to exit. |
| WEB-010 | Application authority | Keep application visibility, read-only state, permissions and validation rules in force. |
| WEB-011 | Invalid configuration | Keep the form usable when references are missing, positions conflict or dimensions are invalid. Apply [compatible changes](scope-and-architecture.md#preference-compatibility) independently. Report skipped requests once at the [appropriate scope](mvp-design.md#screen-ownership), preserve the source dataset and prevent duplicate rendering. Fall back to defaults for an unreadable or unsupported document. |
| WEB-012 | Reset layout | In personalization mode, preview the current application defaults. Save accepts the reset. Cancel restores the layout from entry. Neither operation changes business data or application rules. |
| WEB-013 | Component independence | Use the same personalization mechanism for native Blazor and Radzen components. The framework must work independently of vendor personalization features. |

## Personalization mode

- **Enter.** The application confirms that business edits are settled. This includes input still in a focused editor and rejected values that never reached the model. A failed or pending save keeps the user in the form. Only an explicit discard may abandon their edits.
- **Preview.** Layout controls remain usable. Business fields and actions that change the record are disabled. Preview and reset cannot commit input, submit the form or replay business callbacks. Visibility, permissions and restrictions still apply immediately.
- **Exit.** Save accepts the preview as the active layout. Cancel discards all preview changes, including reset, and reapplies the entry preferences against current application rules. Resume normal editing of the same record. Layout Save is independent of saving the business record. The experiment keeps the accepted preferences in memory.
- **External updates.** A safe point is outside preview, with no pending business input or save and with the application confirming the current record is safe to update. An incoming layout must wait while either workflow is active. Apply it against the current declarations at a safe point. Under the [provisional EXP-003 policy](open-questions.md#personalization-mode), the latest waiting dataset takes precedence as soon as the record is safe, including after layout Save or Cancel.

**EXP-003.** The host treats a record as dirty from the first input event until a successful business save or explicit discard, even if the user retypes the original value. The [browser checks](experiments/EXP-003-personalization-mode.md) also cover focused text and partial numbers that the model alone cannot identify.

**Trade-off.** Users finish or discard edits before reorganizing a form. This removes the need to transfer partial input, parse errors and caret positions between recreated editors. The [earlier implementation](experiments/EXP-003-blazor.md#research-baseline) tested that more demanding behavior.

## Integration requirements

Each field has a single declaration. The page needs neither a second layout definition nor a component-specific rendering switch. Reusable framework code resolves and renders the layout. Measure recurring screen work separately from the framework and component integration.

## Deferred

Free-form layout authoring, drag-and-drop, durable preference storage, user management, shared or named layouts, dynamic creation of components or containers, grid-specific personalization and performance optimization are outside this iteration.

## Relationship to SIVAS Standard

The [native inventory](../reference/sivas-personalization-requirements.md) and [Web assessments](sivas-web-requirement-ratings.md#ranked-checks) inform the following parts of the experiment.

| Native check | Web scope |
|---|---|
| FM-03 and FC-09 | Respect conditional availability and existing access rules when fields move. The application retains authority under WEB-010. |
| FM-05 and DX-01 | Exercise sizing and movement within the declared hierarchy under WEB-003 through WEB-006. The earlier assessment deferred moves across groups. The experiment exercises them during preview and checks that the moved field works after exit. |

The MVP tests these behaviors through datasets. Native customization controls and full desktop parity remain outside this experiment.
