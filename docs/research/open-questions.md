# Open questions

[EXP-006](experiments/EXP-006-optional-configurator.md) separates the optional editor from [EXP-005](proposals/EXP-005-sivas-form.md). Earlier work includes the [EXP-004 integration](experiments/EXP-004-application-integration.md) and [EXP-003 comparison](experiments/EXP-003-live-configurator.md#closeout). Earlier evidence comes from the [archived demo](../../archive/attribute-demo/README.md).

## Core contract

**Q-007 · Resolved for the MVP.** The [v1 format](proposals/personalization-v1.md) uses percentage widths, destination IDs and one-based positions. Resolve order before filtering temporarily hidden fields.

**Q-008 · Resolved for the MVP.** The [design specification](mvp-design.md#framework-independent-contract) defines the flat declaration, immutable resolver inputs, resulting hierarchy and diagnostics. The [current mode results](experiments/EXP-003-personalization-mode.md) cover synchronous Blazor rendering in EXP-003.

## Design audit

All four [independent audit findings](mvp-design-audit.md#findings) are resolved at design level. [EXP-003 Core](experiments/EXP-003-core.md) verified the data portions of Q-009 through Q-011. The [earlier Blazor implementation](experiments/EXP-003-blazor.md#research-baseline) exercised the original browser cases through Q-012. The [current mode results](experiments/EXP-003-personalization-mode.md) cover visibility, revocation and replacement without draft transfer.

| ID | MVP decision | Related requirements |
|---|---|---|
| Q-009 | [One screen coordinator](mvp-design.md#screen-ownership) validates IDs and routes section results and screen diagnostics. | WEB-001, WEB-011 |
| Q-010 | [Resize vetoes protect the declared default](mvp-design.md#width-precedence). Retain the valid source width on a rejected move. | WEB-003, WEB-005, WEB-006 |
| Q-011 | [A named resident that cannot reorder reserves its slot](mvp-design.md#fixed-residents). Incoming items have no original slot there. | WEB-004, WEB-006 |
| Q-012 | Revised for personalization mode. [Temporary hiding](mvp-design.md#temporary-hiding) preserves the authorized slot. The application supplies current values and errors. The former cross-layout draft guarantee is historical. | WEB-009, WEB-010, WEB-012 |

## Personalization mode

The [revised mode rules](sivas-web-requirements.md#personalization-mode) leave clean entry optional. Layer 4 covers business events during acquisition and [schedules incoming updates](scope-and-architecture.md#incoming-layout-readiness). Earlier experiments illustrate possible host policies.

| ID | Question | Current answer and limits |
|---|---|---|
| Q-013 | How does the host confirm clean entry before blur? | A host may finish editing in a protected review state. The earlier [reference policy](lifecycle-migration.md#application-policy) used a final browser check. Layer 4 must cover new edits and callbacks during entry if they could invalidate its decision. |
| Q-014 | What if external updates compete with a preview? | Layer 2 refuses concurrent delivery. Layer 4 chooses whether a newer revision supersedes a local Save and explicitly requests delivery if appropriate. [EXP-003](experiments/EXP-003-personalization-mode.md) gave incoming updates priority. The production application's conflict policy remains open. |

## Live configurator

The [experiment](experiments/EXP-003-live-configurator.md) resolved these questions for the tested form. See the [functional requirements](sivas-web-requirements.md#live-configurator).

| ID | Question | Evidence |
|---|---|---|
| Q-015 | Can the configurator remain selectable while the business region stays inert? | Yes for the tested form. The [sibling overlay](experiments/EXP-003-live-configurator.md#stage-1--mode-and-selection) retained alignment, keyboard access and isolation through wrapping, scrolling and editor replacement. |
| Q-016 | Can repeated moves and resets be expressed as sparse requests without disturbing earlier edits? | [Panel and replay checks](experiments/EXP-003-live-configurator.md#stage-2--shared-edits-and-panel) verified repeated insertion, fixed and hidden slots, independent resets and necessary reservations. |
| Q-017 | How should editing retain unavailable preferences while keeping exported JSON safe to share? | [Stage 3](experiments/EXP-003-live-configurator.md#stage-3--generated-preferences) verified authorized projection and regrant. Keep complete requests in the session. Durable merging is deferred. |

## Layout investigations

Decisions on sizing feed the [planned requirements](sivas-web-requirements.md#planned-sizing). Implementation and browser verification remain open. Other candidates inform [future planning](project-state.md#investigation-candidates).

| ID | Question | What to investigate |
|---|---|---|
| Q-018 | Would snapping to a 12-column grid make fields easier to align? | **Direction agreed · [WEB-075](sivas-web-requirements.md#planned-sizing).** Keep WEB-003 and offer a configurable guide in the optional configurator. Check pointer and keyboard usability, precise overrides and limits before shipping. |
| Q-019 | How should a personalized form adapt when its container narrows? | **Direction agreed · [WEB-076](sivas-web-requirements.md#planned-sizing).** Preserve wrapping by default and support opt-in stacking at a container breakpoint. Verify [focus, layout restoration and current permissions](acceptance-criteria.md#responsive-form-layout). See [Q-006](#evaluation-questions). |
| Q-020 | How should application defaults, role settings and user preferences combine? | Work through conflicting roles, a role change and which inherited value a reset should restore. |
| Q-021 | Would undo and redo help users revise a sequence of layout edits? | Compare reversing one resize, reorder or move with the existing reset and cancel actions. Determine when edit history should end. |
| Q-028 | When would an external interaction library reduce total development or maintenance effort? | **Closed 21 December 2026.** [EXP-007](experiments/EXP-007-interaction-libraries.md#closure) retained the existing configurator. With identical placement choices both libraries added integration code and startup cost. A future requirement such as nearby alignment or cross-tab movement can justify a new comparison. |

## Application integration

These findings record earlier experiments. The [revised boundary](scope-and-architecture.md#editor-readiness) assigns safe entry, callback handling and external panel policy to Layer 4. Earlier integration costs and guard behavior describe those experiments only.

| ID | Question | Findings and remaining work |
|---|---|---|
| Q-022 | Where does native pending-input detection need an editor adapter? | The [guard and checklist](experiments/EXP-004-application-integration.md#stage-3--reuse) handled optional fields, partial numbers, composition and buffered native text. [EXP-008](experiments/EXP-008-radzen-integration.md#web-069-through-web-074-results) demonstrated managed tracking of attachment and callbacks and protection of an external calendar. Under [WEB-074](sivas-web-requirements.md#application-input-rules), Layer 4 decides which input to reject. [EXP-009](experiments/EXP-009-external-popups.md) protected a filterable list and calendar during personalization. [EXP-010](experiments/EXP-010-layout-readiness.md) deferred delivery until an application-defined review state. [EXP-011](experiments/EXP-011-continuous-editing.md) kept the shipment editable across successful Save, Discard and navigation. [EXP-012](experiments/EXP-012-business-popups.md) protected both panels during delayed business operations. [EXP-013](experiments/EXP-013-unified-popups.md) covered all three workflows in an opted-in application. [EXP-014](experiments/EXP-014-optional-popup-guard.md) isolated generic protection in an optional Layer 2 library. [EXP-015](experiments/EXP-015-datepicker-delegation.md) verified delegation and a standalone fallback for the shipped calendar. Which production screens need the optional guard and which can close their panels before entry? |
| Q-023 | Can one business contract support both an editable record and a parent-owned batch? | Yes for both [tested forms](experiments/EXP-004-application-integration.md#stage-2--decisions-and-layout-delivery). Late decisions could not resume on a replacement. A staged batch waited for simulated acceptance. |
| Q-024 | Can the default controls handle both forms without page-specific synchronization? | Both use the same controls. Order navigation stays in the application. The [remaining wiring](experiments/EXP-004-application-integration.md#integration-cost) motivated the unified form API. |
| Q-025 | How much per-screen wiring does `SivasForm` remove on each form? | The [standard workflows](experiments/EXP-005-sivas-form.md#integration-cost) removed 14 recurring additions on the order and one on the checklist relative to audited EXP-004. The custom dialog is counted separately. |
| Q-026 | How can an application confirm ordinary edits outside the standard prompt without clearing newer browser input? | [EXP-005](experiments/EXP-005-sivas-form.md#stage-5--verification) tied decisions to request and edit revisions and rechecked the rendered record under the guard after confirmation. The same path serves independent business actions. A callback returning alone cannot clear edits. |
| Q-027 | Can the same form consume layouts independently and accept an optional editor? | [EXP-006](experiments/EXP-006-optional-configurator.md) exercises the base consumer, a compact editor and the default add-on. The public contract still needs evaluation with a larger replacement UI. |

## Preference compatibility

The [compatibility rules](scope-and-architecture.md#preference-compatibility) are agreed. Q-005 remains open for live screen and vendor changes. Migration and permanent cleanup can wait for persistence.

## Evaluation questions

| ID | Question | Available evidence |
|---|---|---|
| Q-001 | How can edits, focus and validation survive reparenting? | [EXP-003](experiments/EXP-003-blazor.md#research-baseline) preserved selected drafts through adapters. [EXP-019 closed](experiments/EXP-019-editor-identity.md#closure) with nested groups retained. Moves may recreate editors. Layer 4 owns draft preservation. The [focused-input result](experiments/EXP-019-editor-identity.md#focused-input) remains relevant if uninterrupted editing becomes a requirement. See [Q-013](#personalization-mode). |
| Q-002 | Can the agreed registration phase capture defaults, constraints and content without mounting a second editor? | [EXP-003 registration](experiments/EXP-003-blazor.md#step-5--registration) passed the synchronous direct and composed cases. Asynchronous registration remains open. |
| Q-003 | Can a SIVAS screen declare each field once without a separate layout definition or rendering switch? | [EXP-003](experiments/EXP-003-live-configurator.md#integration-observations) kept the seven declarations and identified recurring workflow overhead. [EXP-004](experiments/EXP-004-application-integration.md#integration-cost) measured the recurring cost on two forms. |
| Q-004 | What overhead does the engine add to initial rendering and normal interaction? | No performance budget or measured comparison is available. |
| Q-005 | How well do preferences and integrations survive changes to SIVAS screens, components and vendor versions? | [Core results](experiments/EXP-003-core.md#dataset-results) cover removed fields and groups, a new field and tighter bounds. The [demo fixture](../../archive/attribute-demo/Demo/Datasets/outdated.json) covers obsolete IDs. |
| Q-006 | Do keyboard navigation, focus, reading order and responsive behavior remain consistent after layout changes? | [EXP-001](experiments/EXP-001-dataset-switching.md) covers viewport checks. [EXP-002](experiments/EXP-002-existing-form-integration.md) demonstrates the difference between visual and keyboard order. [EXP-003](experiments/EXP-003-blazor.md) verified DOM and keyboard order in Chrome. |

The [native coverage gaps](../reference/sivas-personalization-requirements.md#coverage-gaps) track unresolved SIVAS behavior. The [original design questions](proposals/functional-specification.md#16-open-design-decisions) remain available for historical context.
