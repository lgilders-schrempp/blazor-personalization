# Project state

**21 December 2026 · MVP 01 closed across Layers 1–4**

## Current decision

Use the [reference application](../../README.md#run-the-reference-application) as the starting point for development and demonstrations. The original hosts remain regression fixtures for isolated dependency combinations, failure cases and earlier comparisons. See the [acceptance criteria](acceptance-criteria.md#four-layer-reference-application) and [combined verification](mvp-01-closeout.md#combined-verification).

The [first](mvp-01-closeout.md#audit-follow-up), [second](mvp-01-closeout.md#second-audit) and [third](mvp-01-closeout.md#third-audit) reviews are resolved. The [form transition policy](scope-and-architecture.md#form-transition-policy) distinguishes departure from a clean record replacement on the same mounted form (`TryRebindRecordAsync`). For changes to declarations during preview, use `TryUpdateStructureAsync` on the existing form. Standard form markup and business callbacks remain unchanged.

The [form lifecycle checks](acceptance-criteria.md#form-lifecycle-responsibility) passed for standard, custom and block-only screens. The foundation protects input and controls continuation. [Workflow assistance](scope-and-architecture.md#choosing-form-workflow-assistance) is optional within the same Blazor library. A clean form blocked by editor startup now asks the user to retry without starting a business decision. Existing applications keep their markup and callbacks. Custom editors should check the [unsettled-input signal](scope-and-architecture.md#editor-readiness).

The next planning decision is which remaining personalization requirement to implement. Work directly in the responsible layer and demonstrate the outcome in the reference application. Reserve a separate experiment for a technical uncertainty that would change the design.

## MVP 01 closeout

| Layer | Delivered scope |
|---|---|
| 1 · Core | [JSON v1](proposals/personalization-v1.md), declaration rules, resolution, editing and export. [Numeric validation](experiments/EXP-018-reflection-free-numbers.md) works without JSON reflection. |
| 2 · Blazor | [SivasForm](experiments/EXP-005-sivas-form.md), layout rendering, safe transitions, editor readiness and incoming changes. The [live configurator](experiments/EXP-006-optional-configurator.md) and [popup guard](experiments/EXP-014-optional-popup-guard.md) are independent optional libraries. |
| 3 · Adapters | [Native](../../src/Sivas.Personalization.Native/README.md) and [Radzen](../../src/Sivas.Personalization.Radzen/README.md) text and date components share layout identity. The [DatePicker](experiments/EXP-015-datepicker-delegation.md) retains its standalone fallback. |
| 4 · Application | One [Interactive Server application](../../samples/Sivas.Personalization.Reference/) owns sample records, validation, business decisions and preferences for an order, a receiving checklist and a shipment. |

Core and Blazor remain the primary deliverables. The optional libraries and sample demonstrate the [four-layer contract](scope-and-architecture.md#four-layers). Closure covers local, in-memory workflows. Production SIVAS integration, durable preference storage, remote lookups and a broader editor catalogue remain outside this milestone. Keep generic forwarding on Interactive Server. [IL2060 and IL2091](experiments/EXP-017-trimming.md#diagnostics) remain open for full trimming of native adapters. AOT was excluded.

### Integration evidence

- [EXP-005](experiments/EXP-005-sivas-form.md#integration-cost) measured application integration cost. [EXP-006](experiments/EXP-006-optional-configurator.md#audit-regressions) established the optional editor baseline. [EXP-007](experiments/EXP-007-interaction-libraries.md#closure) and [Q-028](open-questions.md#layout-investigations) are closed. The existing configurator remains the default. Only the experiment host uses interact.js or dnd-kit.
- [EXP-008](experiments/EXP-008-radzen-integration.md#web-069-through-web-074-results) and the [architecture checks](../../README.md#web-067-architecture-checks) cover independent adoption, readiness and [application input rules](scope-and-architecture.md#application-input-rules). [EXP-016](experiments/EXP-016-native-adapters.md#audit-follow-up) covers callback forwarding and exchange between native and Radzen consumers.
- [EXP-009](experiments/EXP-009-external-popups.md), [EXP-010](experiments/EXP-010-layout-readiness.md) and [EXP-011](experiments/EXP-011-continuous-editing.md) separated popup safety from [business readiness](scope-and-architecture.md#incoming-layout-readiness). [EXP-012](experiments/EXP-012-business-popups.md) and [EXP-013](experiments/EXP-013-unified-popups.md) established the shared protection used by the optional guard. See [Q-022](open-questions.md#application-integration) for the limits of local lookup tests.

## Investigation candidates

[Q-018 through Q-021](open-questions.md#layout-investigations) cover 12-column snapping, narrow-screen layouts, inheritance of application, role and user preferences, and undo/redo. These questions remain open for future planning. The current [MVP scope](sivas-web-requirements.md#live-configurator) stays unchanged.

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
