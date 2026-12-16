# Open questions

[EXP-003](verification-plan.md) investigates the [MVP architecture](scope-and-architecture.md). Earlier evidence comes from the [archived demo](../../archive/attribute-demo/README.md).

## Core contract

**Q-007 · Resolved for the MVP.** The [v1 format](proposals/personalization-v1.md) uses percentage widths, destination IDs and one-based positions. Resolve order before filtering temporarily hidden fields.

**Q-008 · Resolved for the MVP.** The [design specification](mvp-design.md#framework-independent-contract) defines the flat declaration, immutable resolver inputs, resulting hierarchy and diagnostics. The [Blazor lifecycle](mvp-design.md#registration-and-rendering) still requires experimental verification.

## Design audit

All four [independent audit findings](mvp-design-audit.md#findings) are resolved at design level. [EXP-003 Core](experiments/EXP-003-core.md) verified the data portions of Q-009 through Q-011. The [earlier Blazor implementation](experiments/EXP-003-blazor.md#research-baseline) exercised the original browser cases through Q-012. The [current mode results](experiments/EXP-003-personalization-mode.md) cover visibility, revocation and replacement without draft transfer.

| ID | MVP decision | Related requirements |
|---|---|---|
| Q-009 | [One screen coordinator](mvp-design.md#screen-ownership) validates IDs and routes section results and screen diagnostics. | WEB-001, WEB-011 |
| Q-010 | [Resize vetoes protect the declared default](mvp-design.md#width-precedence). Retain the valid source width on a rejected move. | WEB-003, WEB-005, WEB-006 |
| Q-011 | [A named resident that cannot reorder reserves its slot](mvp-design.md#fixed-residents). Incoming items have no original slot there. | WEB-004, WEB-006 |
| Q-012 | Revised for personalization mode. [Temporary hiding](mvp-design.md#temporary-hiding) preserves the authorized slot. The application supplies current values and errors. The former cross-layout draft guarantee is historical. | WEB-009, WEB-010, WEB-012 |

## Personalization mode

The [mode rules](sivas-web-requirements.md#personalization-mode) apply to the current implementation. [EXP-003](experiments/EXP-003-personalization-mode.md) establishes the following behavior for this experiment.

| ID | Question | Current answer and limits |
|---|---|---|
| Q-013 | How does the host confirm clean entry before blur? | Check the saved record, edit context and save status. Also check a form-level browser input flag and incomplete native input before locking the form. This covers the tested native controls and composed carrier. Verify editors that use other events before adopting them. |
| Q-014 | What if external updates compete with a preview? | EXP-003 holds the latest complete incoming dataset. At the next safe point it takes precedence over the local layout, including on exit from preview. The page identifies the waiting layout. This is a provisional experiment policy. Production conflict handling remains open. |

## Preference compatibility

The [compatibility rules](scope-and-architecture.md#preference-compatibility) are agreed. Q-005 remains open for live screen and vendor changes. Migration and permanent cleanup can wait for persistence.

## Evaluation questions

| ID | Question | Available evidence |
|---|---|---|
| Q-001 | How can edits, focus and validation survive reparenting? | Historical for layout changes. [EXP-003](experiments/EXP-003-blazor.md#research-baseline) preserved tested text and integer drafts with an adapter and browser handling. The current workflow settles edits before entry. See [Q-013](#personalization-mode). |
| Q-002 | Can the agreed registration phase capture defaults, constraints and content without mounting a second editor? | [EXP-003 registration](experiments/EXP-003-blazor.md#step-5--registration) passed the synchronous direct and composed cases. Asynchronous registration remains open. |
| Q-003 | Can a SIVAS screen declare each field once without a separate layout definition or rendering switch? | [EXP-003](experiments/EXP-003-blazor.md) uses one declaration for the composed carrier. The paired-page cost comparison is pending. |
| Q-004 | What overhead does the engine add to initial rendering and normal interaction? | No performance budget or measured comparison is available. |
| Q-005 | How well do preferences and integrations survive changes to SIVAS screens, components and vendor versions? | [Core results](experiments/EXP-003-core.md#dataset-results) cover removed fields and groups, a new field and tighter bounds. The [demo fixture](../../archive/attribute-demo/Demo/Datasets/outdated.json) covers obsolete IDs. |
| Q-006 | Do keyboard navigation, focus, reading order and responsive behavior remain consistent after layout changes? | [EXP-001](experiments/EXP-001-dataset-switching.md) covers viewport checks. [EXP-002](experiments/EXP-002-existing-form-integration.md) demonstrates the difference between visual and keyboard order. [EXP-003](experiments/EXP-003-blazor.md) verified DOM and keyboard order in Chrome. |

The [native coverage gaps](../reference/sivas-personalization-requirements.md#coverage-gaps) track unresolved SIVAS behavior. The [original design questions](proposals/functional-specification.md#16-open-design-decisions) remain available for historical context.
