# SIVAS Web personalization requirements

**MVP 01 · Agreed research scope · 16 December 2026**

## Declarative component layout

A screen author declares each field once. A different JSON dataset can resize and reorganize those fields on the running form while the user continues editing. The [standalone framework](scope-and-architecture.md) owns personalization. The application owns the form and its rules.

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
| WEB-008 | Runtime changes | Switch configurations without reloading the application or resetting the form. |
| WEB-009 | State preservation | Preserve uncommitted and invalid input, bindings, validation and callbacks, including across [temporary hiding](mvp-design.md#temporary-hiding) of an authorized field on the same record. Retain focus while the editor remains available and focusable. |
| WEB-010 | Application authority | Keep application visibility, read-only state, permissions and validation rules in force. |
| WEB-011 | Invalid configuration | Keep the form usable when references are missing, positions conflict or dimensions are invalid. Apply [compatible changes](scope-and-architecture.md#preference-compatibility) independently. Report skipped requests once at the [appropriate scope](mvp-design.md#screen-ownership), preserve the input and prevent duplicate rendering. Fall back to defaults for an unreadable or unsupported document. |
| WEB-012 | Reset | Restore the default layout while preserving the current form and application state. |
| WEB-013 | Component independence | Use the same personalization mechanism for native Blazor and Radzen components. The framework must work independently of vendor personalization features. |

## Integration requirements

Each field has a single declaration. The page needs neither a second layout definition nor a component-specific rendering switch. Reusable framework code resolves and renders the layout. Measure recurring screen work separately from the framework and component integration.

## Deferred

Interactive editing and drag-and-drop, persistence, user management, shared or named layouts, dynamic creation of components or containers, grid-specific personalization and performance optimization are outside this iteration.

## Relationship to SIVAS Standard

The [native inventory](../reference/sivas-personalization-requirements.md) and [Web assessments](sivas-web-requirement-ratings.md#ranked-checks) inform the following parts of the experiment.

| Native check | Web scope |
|---|---|
| FM-03 and FC-09 | Respect conditional availability and existing access rules when fields move. The application retains authority under WEB-010. |
| FM-05 and DX-01 | Exercise sizing and movement within the declared hierarchy under WEB-003 through WEB-006. The earlier assessment deferred moves across groups. Testing them now addresses the risk of losing edits when a field changes parent. |

The MVP tests these behaviors through datasets. Native customization controls and full desktop parity remain outside this experiment.
