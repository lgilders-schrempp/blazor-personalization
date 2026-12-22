# Project state

## MVP 02 roadmap

[MVP 01](application-readiness.md#full-stack-audit) is frozen at `mvp-01` and remains the regression baseline. **Next, review the implementation and propose the MVP 02 scope.** Agree on the feature set after the review and before implementation.

1. **Review and refine.** Review the code in all [four layers](scope-and-architecture.md#four-layers) in detail. Identify unnecessary complexity, technical debt and gaps between the implementation and the [Web requirements](sivas-web-requirements.md). Inspect the Angebote/Aufträge clickdummy for realistic workflows and component needs. Propose changes to requirements and layer responsibilities where the findings warrant them.
2. **Expand the framework.** Implement the selected features in their respective layers and verify them in the reference application. Candidates include card reordering, positioning and alignment, additional Layer 3 Radzen components, configurator enhancements and possible Layer 2 support for organizing cards into tabs. The [planned Layer 2 requirements for grid snapping and responsive stacking](sivas-web-requirements.md#planned-sizing) are also candidates for MVP 02.
3. **Validate in the clickdummy.** Integrate the expanded framework into Angebote/Aufträge using Layer 3 components throughout. Exercise the configurator in the workflows identified during review. Record integration effort and gaps, then use the findings to refine the framework and its requirements.

**Phase 1.** The [Layer 1 review](mvp-02-layer-1-review.md) records five open findings for Core. The [Layer 2 review](mvp-02-layer-2-review.md) records eight for Blazor, the configurator and the popup guard. The [Layer 3 review](mvp-02-layer-3-review.md) records four for the Native and Radzen adapters. The Layer 4 review and the Angebote/Aufträge clickdummy inspection remain ahead.

## Current decision

**Layer 1.** A full field reset clears all requests for that field, preserves unrelated preferences and repairs the group it left. Core rechecks supplied [resolution results](mvp-design.md#result-reuse) against both immutable inputs. [Width export](proposals/personalization-v1.md#exporting-widths) omits denied overrides, preserves permitted capped requests and keeps independent widths when a move fails. See the [regression evidence](#layer-1-verification).

**Sizing.** Keep WEB-003 and JSON v1. [WEB-075 and WEB-076](sivas-web-requirements.md#planned-sizing) specify optional grid snapping and responsive stacking. Both are planned Layer 2 work. Existing screens retain percentage or automatic widths and natural wrapping.

**Lifecycle.** Layer 4 finishes active editing, manages detached UI and pending business callbacks, and chooses when to apply incoming layouts. A clean record is optional. The sample order uses a modal decision and a final browser check. By default, the next form initialization reads the latest external preference. The sample locks record operations, clean departure and explicit **Apply now** requests. Receiving preferences requires no application lock. Layer 2 owns layout operations, exposes personalization state and isolates direct interaction and submission during preview. Layer 3 registers fields and forwards the underlying control's API. See the [requirements](sivas-web-requirements.md#personalization-mode), [transition policy](scope-and-architecture.md#form-transition-policy), [form markup](scope-and-architecture.md#form-markup) and [acceptance criteria](acceptance-criteria.md#form-lifecycle-responsibility).

**Rendering decision.** [EXP-019 is closed](experiments/EXP-019-editor-identity.md#closure). Keep the existing nested renderer. Named slots preserved editor instances and geometry, but the framework would still need lifecycle safeguards alongside additional Shadow DOM and JavaScript. The comparison remains available for regression checks.

**Current implementation.** [SivasForm](../../src/Sivas.Personalization.Blazor/SivasForm.razor.cs) exposes `CanPersonalize`, `IsPersonalizing` and [explicit delivery](../../src/Sivas.Personalization.Blazor/SivasForm.Delivery.cs). The [reference application](../../README.md#run-the-reference-application) owns preference storage, dirty policy and external panels. See the [before-and-after comparison](application-readiness.md#before-and-after). The [prior migration](lifecycle-migration.md) and historic checks below cover older lifecycle behavior.

**Historical boundary.** The [MVP 01 closeout](mvp-01-closeout.md#fourth-audit-verification) and first four audits describe the original workflow. The [historical forms](../../experiments/Mvp01/) and [form contract checks](../../README.md#form-contract-checks) preserve the baselines.

### Current verification

The [full stack audit and regression results](application-readiness.md#full-stack-audit) cover 2,594 distinct cases. All 48 Release projects built. All 33 current form cases passed. All 43 reference cases passed on development and published hosts.

The [six shipping consumers](../../README.md#web-067-architecture-checks) exercise the renderer, the Native adapters and the Radzen adapters, each with and without the configurator. The checks compare project origins and Release assemblies. Automatic ID allocation works independently of the preview module. The first permitted preview request loads isolation.

### Layer 1 verification

All four new cases failed before the corrections. All 87 [Core checks](../../README.md#run-the-core-checks) passed at that checkpoint. No screen integration or preference migration is required.

| Requirement | Evidence |
|---|---|
| WEB-041 | [ExportOnlyPermittedWidths](../../checks/Sivas.Personalization.Core.Checks/JsonChecks.cs) verifies the exact saved document, replay after permission changes, temporary hiding, capping and refused moves. |
| WEB-069 | [RecheckChangedDeclaration, RecheckChangedPreferences and RecheckUntrustedResult](../../checks/Sivas.Personalization.Core.Checks/EditChecks.cs) verify current capabilities, edit results and diagnostics after replacement, revocation and removal. Matching original results remain reusable. |

At the preceding Layer 1 checkpoint the [full regression procedure](mvp-01-closeout.md#reproduction) plus the [current form and reference checks](../../README.md#form-contract-checks) covered 2,551 distinct cases. The [previous 2,547](lifecycle-migration.md#regression-results) gained four Core cases. All 21 application cases passed on development and published hosts and count once. The Release build was clean across 39 projects. The six packed libraries matched the published application.

Five cases needed fresh hosts. The Radzen order in EXP-004 and three EXP-015 popup cases (`fallback-incoming-acquire`, `fallback-incoming-release`, `editor-incoming-release`) timed out. Native `ResizePointer` on the EXP-007 zones driver reported a browser console error. All passed with unchanged assertions and timeouts. The underlying causes remain unconfirmed.

Separate evidence includes 72 [EXP-019 observations](experiments/EXP-019-editor-identity.md), 17 historical control reproductions, EXP-007 comparisons, EXP-011 timings, both numeric publish modes and five trimming variants. [IL2060 and IL2091](experiments/EXP-017-trimming.md#diagnostics) remain. AOT was excluded. WEB-075 and WEB-076 have acceptance criteria only.

## MVP 01 closeout

| Layer | Delivered scope |
|---|---|
| 1 · Core | [JSON v1](proposals/personalization-v1.md), declaration rules, resolution, editing and export. [Numeric validation](experiments/EXP-018-reflection-free-numbers.md) works without JSON reflection. |
| 2 · Blazor | [SivasForm](experiments/EXP-005-sivas-form.md), layout rendering, safe transitions, editor readiness and incoming changes. The [live configurator](experiments/EXP-006-optional-configurator.md) and [popup guard](experiments/EXP-014-optional-popup-guard.md) are independent optional libraries. |
| 3 · Adapters | [Native](../../src/Sivas.Personalization.Native/README.md) and [Radzen](../../src/Sivas.Personalization.Radzen/README.md) text and date components share layout identity. The [DatePicker](experiments/EXP-015-datepicker-delegation.md) retains its standalone fallback. |
| 4 · Application | One [Interactive Server application](../../samples/Sivas.Personalization.Reference/) owns sample records, validation, business decisions and preferences for an order, a receiving checklist and a shipment. |

Core and Blazor remain the primary deliverables. The optional libraries and sample demonstrate the earlier four-layer implementation. Closure covers local, in-memory workflows. Production SIVAS integration, durable preference storage, remote lookups and a broader editor catalogue remain outside this milestone. That baseline uses generic forwarding on Interactive Server. [IL2060 and IL2091](experiments/EXP-017-trimming.md#diagnostics) remain open for full trimming of native adapters. AOT was excluded.

### Integration evidence

- [EXP-005](experiments/EXP-005-sivas-form.md#integration-cost) measured application integration cost. [EXP-006](experiments/EXP-006-optional-configurator.md#audit-regressions) established the optional editor baseline. [EXP-007](experiments/EXP-007-interaction-libraries.md#closure) and [Q-028](open-questions.md#layout-investigations) are closed. The existing configurator remains the default. Only the experiment host uses interact.js or dnd-kit.
- [EXP-008](experiments/EXP-008-radzen-integration.md#web-069-through-web-074-results) and the [architecture checks](../../README.md#web-067-architecture-checks) cover independent adoption, readiness and [application input rules](scope-and-architecture.md#application-input-rules). [EXP-016](experiments/EXP-016-native-adapters.md#audit-follow-up) covers callback forwarding and exchange between native and Radzen consumers.
- [EXP-009](experiments/EXP-009-external-popups.md), [EXP-010](experiments/EXP-010-layout-readiness.md) and [EXP-011](experiments/EXP-011-continuous-editing.md) separated popup safety from [business readiness](scope-and-architecture.md#incoming-layout-readiness). [EXP-012](experiments/EXP-012-business-popups.md) and [EXP-013](experiments/EXP-013-unified-popups.md) established the shared protection used by the optional guard. See [Q-022](open-questions.md#application-integration) for the limits of local lookup tests.

## Investigation candidates

[Q-018 and Q-019](open-questions.md#layout-investigations) now have agreed requirements. Compare snapping with precise sizing and test narrow containers against [the planned acceptance criteria](acceptance-criteria.md#responsive-form-layout) when implementing them. Q-020 and Q-021 remain open for inheritance and undo/redo.

## Planning cycle

1. **Choose a functional objective.** Describe one useful outcome and how a user can tell it works.
2. **Scope the iteration.** Define the minimum Web requirements, feature behavior and acceptance checks. Identify the main uncertainty and what can wait.
3. **Implement in the responsible layer.** Use the reference app and the smallest regression fixture that demonstrates the outcome. Create an experiment only when a specific design decision requires comparison.
4. **Evaluate functionality first.** Check correctness, reliability and integration effort. Measure performance once the behavior works.
5. **Revise and repeat.** Record evidence and gaps. Update the living requirements, features, architecture and implementation plan where the findings warrant it. Choose the next objective.

Follow the [documentation conventions](../documentation-conventions.md) for recording decisions and linking evidence.

## Deferred work

[FEAT-008 · User-controlled visibility](sivas-web-requirements.md#deferred) is deferred. Continue to enforce the application’s visibility and authorization rules.

The [native inventory](../reference/sivas-personalization-requirements.md) and [Web ratings](sivas-web-requirement-ratings.md) remain references. Review relevant checks as each objective arises. The earlier 14 candidates are provisional. Keep [native evidence gaps](../reference/sivas-personalization-requirements.md#coverage-gaps) distinct from Web design decisions.

Personal grid layout persistence was an earlier candidate. It would leave the standalone form layout mechanism untested. For future GR-01 work, use Radzen’s native reordering and manual resizing on flat columns with per-column restrictions. Defer best-fit, grouped columns and absolute position locking. Revisit default selection, publication rights and whole-view ownership when needed.

## Historical research

[EXP-003 at `b2c3c65`](experiments/EXP-003-blazor.md#research-baseline) preserves the working mid-edit implementation, original requirements and 42 passing browser runs. Its stock number failure and adapter costs informed the revised WEB-009 and WEB-012. The [Core results](experiments/EXP-003-core.md) remain applicable to data resolution. The [design audit](mvp-design-audit.md) records the original review.

The [HTML and Radzen demo](../../archive/attribute-demo/README.md) is archived. Retrofitting arbitrary forms is no longer a design goal. The archive preserves reproducible scenarios and the original source for comparison.

- [EXP-001](experiments/EXP-001-dataset-switching.md) tested switching between eight datasets. [EXP-002](experiments/EXP-002-existing-form-integration.md) measured one retrofit. Only the keyed version aligned keyboard order with the displayed fields. [Known limitations](known-limitations.md) apply to the demo.
- [Demo architecture](demo/architecture.md) · [Implementation log](demo/implementation-log.md) · [ADRs](demo/decisions/)
- Original universal proposal · [Vision and scope](proposals/vision-and-scope.md) · [Functional specification](proposals/functional-specification.md) · [Roadmap](proposals/roadmap.md)

Research continues without ADRs or progress logging. Production requires an explicit transition decision.
