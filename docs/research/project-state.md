# Project state

**16 December 2026 · Research · MVP 01 · Layer 2 live configurator planned**

## Current decision

Extend the SIVAS Web Blazor framework so a user can edit a running form’s layout through a reusable panel and direct manipulation. Keep the [clean-record workflow](sivas-web-requirements.md#personalization-mode), existing field declarations and JSON v1. The application supplies business rules and access decisions. Layer 2 supplies the configuration UI.

[WEB-014 through WEB-050](sivas-web-requirements.md#live-configurator) and [FEAT-002 through FEAT-007](live-configurator-acceptance.md) are agreed. The running [EXP-003 baseline](experiments/EXP-003-personalization-mode.md) verifies dataset-driven preview. Interactive editing is planned.

## Next step

Start with [Stage 1A](live-configurator-plan.md#1a-prove-selection-over-the-locked-form). Select Quantity and Carrier over the locked order form using the existing preview controls. Verify that selection leaves the business record, preferences and resolution counts unchanged. Then extract the toolbar and verify isolation across screen and record changes. Follow the [build sequence](live-configurator-plan.md#build-sequence) and [checks for each stage](live-configurator-plan.md#verification-by-stage). Track [Q-015 through Q-017](open-questions.md#live-configurator) alongside the existing host and external-update questions.

The [plain and personalized comparison commits](verification-plan.md#implementation-overhead) are available. Evaluate implementation overhead after the live configurator passes its functional checks, then expand Layer 3. Continue to assess maintainability and separation of responsibilities. Performance evaluation follows functional feasibility.

## Planning cycle

1. **Choose a functional objective.** Describe one useful outcome and how a user can tell it works.
2. **Scope the iteration.** Define the minimum Web requirements, feature behavior and acceptance checks. Identify the main uncertainty and what can wait.
3. **Implement a focused experiment.** Choose only the architecture needed to test the outcome in a dedicated experiment project.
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
