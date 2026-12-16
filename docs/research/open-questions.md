# Open questions

[EXP-003](verification-plan.md) investigates the [MVP architecture](scope-and-architecture.md). Earlier evidence comes from the [archived demo](../../archive/attribute-demo/README.md).

## Core contract

**Q-007 · Resolved for the MVP.** The [v1 format](proposals/personalization-v1.md) uses percentage widths, destination IDs and one-based positions. Resolve order before filtering temporarily hidden fields.

**Q-008 · Resolved for the MVP.** The [design specification](mvp-design.md#framework-independent-contract) defines the flat declaration, immutable resolver inputs, resulting hierarchy and diagnostics. The [Blazor lifecycle](mvp-design.md#registration-and-rendering) still requires experimental verification.

## Design audit

All four [independent audit findings](mvp-design-audit.md#findings) are resolved at design level. [EXP-003 Core](experiments/EXP-003-core.md) verified the data portions of Q-009 through Q-011. [EXP-003 Blazor](experiments/EXP-003-blazor.md) exercised the [browser cases](acceptance-criteria.md#audit-cases) through Q-012. The original review remains a record of the earlier specification.

| ID | MVP decision | Related requirements |
|---|---|---|
| Q-009 | [One screen coordinator](mvp-design.md#screen-ownership) validates IDs and routes section results and screen diagnostics. | WEB-001, WEB-011 |
| Q-010 | [Resize vetoes protect the declared default](mvp-design.md#width-precedence). Retain the valid source width on a rejected move. | WEB-003, WEB-005, WEB-006 |
| Q-011 | [A named resident that cannot reorder reserves its slot](mvp-design.md#fixed-residents). Incoming items have no original slot there. | WEB-004, WEB-006 |
| Q-012 | [A temporarily hidden field keeps its draft and applicable error](mvp-design.md#temporary-hiding) while declared and authorized for the same record. | WEB-009, WEB-010 |

## Preference compatibility

The [compatibility rules](scope-and-architecture.md#preference-compatibility) are agreed. Q-005 remains open for live screen and vendor changes. Migration and permanent cleanup can wait for persistence.

## Evaluation questions

| ID | Question | Available evidence |
|---|---|---|
| Q-001 | How can the engine preserve edits, focus and validation when fields move between containers, rerender or become hidden? | [EXP-001](experiments/EXP-001-dataset-switching.md) covers a shared text draft and a changing visibility rule. [EXP-002](experiments/EXP-002-existing-form-integration.md) covers validation within one form. [EXP-003](experiments/EXP-003-blazor.md) preserved the tested text and integer drafts across groups. Stock integer parsing needed an adapter. Complex editors remain unverified. |
| Q-002 | Can the agreed registration phase capture defaults, constraints and content without mounting a second editor? | [EXP-003 registration](experiments/EXP-003-blazor.md#step-5--registration) passed the synchronous direct and composed cases. Asynchronous registration remains open. |
| Q-003 | Can a SIVAS screen declare each field once without a separate layout definition or rendering switch? | [EXP-003](experiments/EXP-003-blazor.md) uses one declaration for the composed carrier. The paired-page cost comparison is pending. |
| Q-004 | What overhead does the engine add to initial rendering and normal interaction? | No performance budget or measured comparison is available. |
| Q-005 | How well do preferences and integrations survive changes to SIVAS screens, components and vendor versions? | [Core results](experiments/EXP-003-core.md#dataset-results) cover removed fields and groups, a new field and tighter bounds. The [demo fixture](../../archive/attribute-demo/Demo/Datasets/outdated.json) covers obsolete IDs. |
| Q-006 | Do keyboard navigation, focus, reading order and responsive behavior remain consistent after layout changes? | [EXP-001](experiments/EXP-001-dataset-switching.md) covers viewport checks. [EXP-002](experiments/EXP-002-existing-form-integration.md) demonstrates the difference between visual and keyboard order. [EXP-003](experiments/EXP-003-blazor.md) verified DOM and keyboard order in Chrome. |

The [native coverage gaps](../reference/sivas-personalization-requirements.md#coverage-gaps) track unresolved SIVAS behavior. The [original design questions](proposals/functional-specification.md#16-open-design-decisions) remain available for historical context.
