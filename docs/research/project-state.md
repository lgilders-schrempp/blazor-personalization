# Project state

**16 December 2026 · Research · MVP 01 · Core and Blazor experiment verified**

## Current decision

Build a standalone personalization framework for SIVAS Web. A developer declares each field once. Switchable JSON layouts resize, reorder and move fields between permitted containers while the user continues editing. The [first 13 Web requirements](sivas-web-requirements.md) and [FEAT-001 acceptance criteria](acceptance-criteria.md) define the agreed scope.

[EXP-003](verification-plan.md) exercises the [three layers](scope-and-architecture.md) in a purpose-built form with one composed Radzen editor. Verify functionality and reliability first, then extract a plain Blazor copy for comparison. Judge implementation overhead, maintainability and separation of responsibilities. Performance comes later.

## Next decision

The [browser experiment](experiments/EXP-003-blazor.md) passed the [Layer 2 audit regressions](experiments/EXP-003-blazor.md#layer-2-audit-regressions). Decide whether the integration cost is acceptable. The numeric adapter uses a text input with Blazor parsing to retain partial edits. Layer 2 [caches declaration order](experiments/EXP-003-blazor.md#declaration-order-cache) per screen. Initial registration and structural changes require a browser read. Editing and changing datasets required none in the measured sequence. The next comparison is to [extract the plain Blazor page](verification-plan.md#implementation-overhead) and measure the difference on the same form.

The [implementation plan](implementation-plan.md) covers layers 1 and 2. All four [audit decisions](open-questions.md#design-audit) are incorporated. The [independent audit](mvp-design-audit.md) preserves the original review. The [Core results](experiments/EXP-003-core.md) cover steps 1–4. The [Blazor results](experiments/EXP-003-blazor.md) cover steps 5–7 and the thin Radzen comparison.

## Planning cycle

1. **Choose a functional objective.** Describe one useful outcome and how a user can tell it works.
2. **Scope the iteration.** Define the minimum Web requirements, feature behavior and acceptance checks. Identify the main uncertainty and what can wait.
3. **Implement a focused experiment.** Choose only the architecture needed to test the outcome in a dedicated experiment project.
4. **Evaluate functionality first.** Check correctness, reliability and integration effort. Measure performance once the behavior works.
5. **Revise and repeat.** Record evidence and gaps. Update the living requirements, features, architecture and implementation plan where the findings warrant it. Choose the next objective.

Follow the [documentation conventions](../documentation-conventions.md) for recording decisions and linking evidence.

## Deferred work

The [native inventory](../reference/sivas-personalization-requirements.md) and [Web ratings](sivas-web-requirement-ratings.md) remain references. Review relevant checks as each objective arises. The earlier 14 candidates are provisional. Keep [native evidence gaps](../reference/sivas-personalization-requirements.md#coverage-gaps) distinct from Web design decisions.

Personal grid layout persistence was an earlier candidate. It would leave the standalone form layout mechanism untested. For future GR-01 work, use Radzen’s native reordering and manual resizing on flat columns with per-column restrictions. Defer best-fit, grouped columns and absolute position locking. Revisit default selection, publication rights and whole-view ownership when needed.

## Historical research

The [HTML and Radzen demo](../../archive/attribute-demo/README.md) is archived. Retrofitting arbitrary forms is no longer a design goal. The archive preserves reproducible scenarios and the original source for comparison.

- [EXP-001](experiments/EXP-001-dataset-switching.md) tested switching between eight datasets. [EXP-002](experiments/EXP-002-existing-form-integration.md) measured one retrofit. Only the keyed version aligned keyboard order with the displayed fields. [Known limitations](known-limitations.md) apply to the demo.
- [Demo architecture](demo/architecture.md) · [Implementation log](demo/implementation-log.md) · [ADRs](demo/decisions/)
- Original universal proposal · [Vision and scope](proposals/vision-and-scope.md) · [Functional specification](proposals/functional-specification.md) · [Roadmap](proposals/roadmap.md)

Research continues without ADRs or progress logging. Production requires an explicit transition decision.
