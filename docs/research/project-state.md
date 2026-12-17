# Project state

**17 December 2026 · Research · MVP 01 · EXP-005 · Layer 2 integration review**

## Current decision

[EXP-005](experiments/EXP-005-sivas-form.md) implements [`SivasForm` and three dirty-state workflows](sivas-web-requirements.md#sivasform-and-dirty-state) for FEAT-007. The default configurator comes with the form. Keep coordination and presentation separate [inside Layer 2](scope-and-architecture.md#personalizer-ui). Preserve the clean-record rule and JSON v1.

The [paired comparison](experiments/EXP-005-sivas-form.md#integration-cost) estimates 26 recurring additions for the standard order and 19 for the checklist, excluding preference storage. The committed pages at `26d9fa1` include workflow variants and count 28 and 21 respectively. Only the standard checklist estimate meets the provisional target of fewer than 20.

[Audit regressions](experiments/EXP-005-sivas-form.md#audit-regressions) cover late edits during Restore and prompts, asynchronous record navigation and layout Save during a declaration refresh. The [full browser suite](experiments/EXP-005-sivas-form.md#full-browser-rerun) passed after the four [requirements review fixes](experiments/EXP-005-sivas-form.md#requirements-review-after-95e3db0).

## Next step

Review [remaining integration costs](experiments/EXP-005-sivas-form.md#counting-notes) and [coverage limits](experiments/EXP-005-sivas-form.md#limits). Decide whether another Layer 2 pass would remove enough repeated work to justify it before expanding the component integration. Keep the explicit business outcomes that protected the checklist from premature preview.

## Investigation candidates

[Q-018 through Q-021](open-questions.md#layout-investigations) cover 12-column snapping, narrow-screen layouts, inheritance of application, role and user preferences, and undo/redo. These questions remain open for future planning. The current [MVP scope](sivas-web-requirements.md#live-configurator) stays unchanged.

## Planning cycle

1. **Choose a functional objective.** Describe one useful outcome and how a user can tell it works.
2. **Scope the iteration.** Define the minimum Web requirements, feature behavior and acceptance checks. Identify the main uncertainty and what can wait.
3. **Implement a focused experiment.** Choose only the architecture needed to test the outcome in a dedicated experiment project.
4. **Evaluate functionality first.** Check correctness, reliability and integration effort. Measure performance once the behavior works.
5. **Revise and repeat.** Record evidence and gaps. Update the living requirements, features, architecture and implementation plan where the findings warrant it. Choose the next objective.

Follow the [documentation conventions](../documentation-conventions.md) for recording decisions and linking evidence.

## Deferred work

Revisit [separate configurator packaging](sivas-web-requirements.md#personalizer-ui) or the [public API for alternative UIs](sivas-web-requirements.md#personalizer-api-backlog) when a concrete use case calls for them.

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
