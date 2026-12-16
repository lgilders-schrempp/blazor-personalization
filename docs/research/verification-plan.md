# EXP-003 · Declarative form layout

**Research plan · Scope agreed 16 December 2026 · [Core results](experiments/EXP-003-core.md) · [Blazor results](experiments/EXP-003-blazor.md)**

Test [FEAT-001](acceptance-criteria.md) through the [complete stack](scope-and-architecture.md). The [original EXP-003 proposal](proposals/EXP-003-sivas-field-layout.md) explains why moving an edited field between parents matters. Its quantity form is a candidate for the experiment.

## Implementation sequence

The [implementation plan](implementation-plan.md) defines the development checkpoints. Steps 1–4 passed at the data level. Steps 5–7 exercised native Blazor and the composed carrier. The plain-page comparison remains open.

1. Exercise the [resolver contract](mvp-design.md#framework-independent-contract) with in-memory declarations and shared JSON datasets.
2. Prove the [native Blazor move and return](implementation-plan.md#6-prove-a-native-move-and-return). Introduce one [Radzen editor](implementation-plan.md#radzen-boundary) immediately after that first successful move and return.
3. Exercise the [editing and coordination checks](implementation-plan.md#7-stress-editing-continuity-and-coordination) and [audit cases](acceptance-criteria.md#audit-cases) on the relevant paths. Include a real native parse failure, a temporary hide and restore, mixed registration order and two-section isolation.
4. Complete all seven datasets and report evidence against every [acceptance criterion](acceptance-criteria.md). Then extract the plain page for comparison.

## Sequence

1. Build the personalized page first in a dedicated experiment project. Design it for personalization from the outset. Include multiple declared containers, native Blazor and Radzen editors, validation, conditional availability and restricted operations.
2. Establish expected behavior on that page with no preferences. Record the layout, edits, validation, focus, callbacks and submitted values. Run the datasets and assess functionality and reliability before extracting a comparison page.
3. Preserve the personalized implementation. Copy it and remove personalization, including annotations, layout infrastructure, configuration and the dataset selector. Simplify the copy into idiomatic Blazor. Keep the same underlying editors, including Radzen, default layout, data, bindings, business rules and submit behavior.
4. Exercise both pages with the same inputs in their default layouts. Resolve or report behavioral differences before attributing the diff to personalization. Keep both versions available side by side.

## Datasets

| Dataset | Exercise |
|---|---|
| Default | Open with no preferences and restore defaults after changes. |
| Resized | Request valid percentages, boundary values and changes to a field with fixed width. Check 50% after a move to a narrower container. Record spacing, wrapping and overflow. |
| Reordered | Check [one-based placement](proposals/personalization-v1.md#worked-cases), locks, collisions and temporarily hidden fields. Reverse the order of JSON keys and check for the same result. |
| Relocated | Move a field between permitted containers and back. Attempt a prohibited destination. |
| Combined | Change widths, order and parents together with an active draft and validation error. Trigger a switch while the editor retains focus. |
| Invalid | Exercise conflicting positions, invalid dimensions and missing references. Check unreadable JSON and an unsupported format version separately. |
| Outdated | Reuse a dataset after removing a field or container, adding a field or tightening a constraint. Include a still-valid change on the affected field. Temporarily hide and restore a field. Check the [compatibility rules](scope-and-architecture.md#preference-compatibility) and diagnostics. |

For each case, record the starting layout, dataset, actions, expected and actual outcomes, relevant WEB IDs and gaps. Capture the model values alongside browser evidence for DOM order, focus, tab order and validation.

Repeat the same dataset, switch between layouts and back, and recover from invalid input with a valid dataset. Compare reaching the same layout by different routes from equivalent form state. Check for duplicate registrations, stale validators and repeated callbacks. Record editor recreation separately from observable loss of state.

## Implementation overhead

Use the plain page as the baseline for the final diff. Account for work by where it is incurred.

| Cost | Include |
|---|---|
| Framework, once | Independent format and layout resolution, Blazor annotations, rendering and lifecycle handling. |
| Component integration, reusable | Radzen-specific components, mappings and supporting code. |
| Application integration, recurring | Screen markup and code, field annotations, layout-specific configuration and remaining application glue. Separate project setup from per-screen and per-field work. |

Report added and removed lines by category alongside the actual diff. Count field declarations, repeated metadata and screen-specific layout logic. Identify experiment-only controls, datasets and measurement code separately so they do not inflate recurring application cost. Keep formatting-only changes out of the comparison.

Compare adding, changing and removing a field on both pages. Record the files and declarations touched and how an older dataset behaves. Trace any repeated business logic or component-specific branches back to the layer that required them.

## Limits of the evidence

This comparison estimates the additional code for a screen designed for personalization. It does not measure retrofit effort or elapsed development time. [EXP-002](experiments/EXP-002-existing-form-integration.md) remains historical retrofit evidence. Defer performance comparisons until functional feasibility is established.

For claims of native parity, compare the relevant [SIVAS requirements](../reference/sivas-personalization-requirements.md) against the running native application. Keep untested cases open.
