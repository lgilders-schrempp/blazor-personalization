# EXP-003 · Declarative form layout

**Closed research baseline · [Personalization mode results](experiments/EXP-003-personalization-mode.md) · [Core results](experiments/EXP-003-core.md) · [Earlier browser results](experiments/EXP-003-blazor.md#research-baseline)**

See the [EXP-003 closeout](experiments/EXP-003-live-configurator.md#closeout). [EXP-004](proposals/EXP-004-application-integration.md) reuses the scenarios and overhead method on separate forms.

Test [FEAT-001](acceptance-criteria.md) through the [complete stack](scope-and-architecture.md) on the existing order form. The [original proposal](proposals/EXP-003-sivas-field-layout.md) and [earlier implementation](experiments/EXP-003-blazor.md#research-baseline) document the mid-edit relocation experiment.

The [live configurator plan](live-configurator-plan.md) reuses the order form and datasets. Its [acceptance criteria](live-configurator-acceptance.md) extend the baseline below. See the [separate stage results](experiments/EXP-003-live-configurator.md).

## Implementation sequence

Follow the [Layer 2 simplification plan](implementation-plan.md#layer-2-simplification-plan). The Core results still cover layout resolution. The browser results at `b2c3c65` establish the previous behavior. Keep the results for each workflow separate.

1. Establish normal editing on the default layout using native Blazor and the composed Radzen carrier. Record validation, model changes, callbacks and submitted values.
2. Run the [personalization mode checks](acceptance-criteria.md#personalization-mode-checks). Try entering before blur, after validation fails and during a save. Test a keyboard shortcut as well as a button. Confirm that rejection leaves input available. Test successful save and explicit discard separately.
3. Preview each dataset with business interaction disabled. Try keyboard and pointer edits and submission. Check layout, labels, diagnostics and the [audit cases](acceptance-criteria.md#audit-cases). Reapply the same dataset and verify that preview controls remain operable.
4. Save or cancel, then resume editing the same record. Check validation, submit behavior, callback counts and keyboard order. Repeat reset from a nondefault starting layout with each exit. Deliver one external update in each unsafe state and verify its eventual application at a safe point. Exercise revocation immediately, even during preview.
5. Repeat after each removal in step 10. Run the complete Core and browser checks at the end, including declaration order caching, mixed registration, delayed replies and isolation of sections. Record any changes to coverage before comparing overhead.

## Datasets

| Dataset | Exercise |
|---|---|
| Default | Open with no preferences. From a nondefault layout, preview reset twice. Check Cancel and Save separately. |
| Resized | Request valid percentages, boundary values and changes to a field with fixed width. Check 50% after a move to a narrower container. Record spacing, wrapping and overflow. |
| Reordered | Check [one-based placement](proposals/personalization-v1.md#worked-cases), locks, collisions and temporarily hidden fields. Reverse the order of JSON keys and check for the same result. |
| Relocated | Move a field between permitted containers and back. Attempt a prohibited destination. |
| Combined | Change widths, order and parents together during preview. Confirm that business values stay fixed. After exit, exercise validation and submit from the resulting layout. |
| Invalid | Exercise conflicting positions, invalid dimensions and missing references. Check unreadable JSON and an unsupported format version separately. |
| Outdated | Reuse a dataset after removing a field or container, adding a field or tightening a constraint. Include a still-valid change on the affected field. Temporarily hide and restore a field. Check the [compatibility rules](scope-and-architecture.md#preference-compatibility) and diagnostics. |

For each case, record the starting layout, dataset, actions, expected and actual outcomes, relevant WEB IDs and gaps. Distinguish active preferences from the preview. Capture model values alongside browser evidence for DOM order, disabled controls, keyboard access and validation after exit.

Repeat the same dataset, switch between layouts and back, and recover from invalid input with a valid dataset. Compare reaching the same layout by different routes from equivalent form state. Check for duplicate registrations, stale validators and repeated callbacks. Record editor recreation separately from observable loss of state.

## Implementation overhead

**Baseline available.** Commit `550eb66` contains the plain order form. Commit `8c30d16` restores the verified dataset-driven form. Inspect the page changes with `git diff 550eb66 8c30d16 -- experiments/EXP-003/Components/Pages`. Both versions retained the seven fields, business save and record-change guards and native and Radzen carrier options. The comparison checked the default layout at 1440 and 390 px, validation, failed and paused saves and record changes on both editor paths.

Compare each revision of the live page with `550eb66` for total screen overhead and with `8c30d16` for the incremental cost of interactive editing. Repeat the same business scenarios and account for any differences in behavior. Keep the [earlier draft-preserving variant](experiments/EXP-003-blazor.md#research-baseline) separate. Account for work by where it is incurred.

| Cost | Include |
|---|---|
| Framework, once | Independent format and layout resolution, Blazor annotations, rendering, browser guard and lifecycle handling. |
| Optional personalizer UI, reusable | Toolbar, property panel, overlay and gesture handling, including their browser code. |
| Component integration, reusable | Radzen-specific components, mappings and supporting code. |
| Application integration, recurring | Screen markup and code, field annotations, layout-specific configuration, clean-record checks and remaining application glue. Separate project setup from per-screen and per-field work. |

Report added and removed lines by category alongside the actual diff. Count field declarations, repeated metadata and screen-specific layout logic. Identify experiment-only controls, datasets and measurement code separately so they do not inflate recurring application cost. Keep formatting-only changes out of the comparison.

For the [FEAT-007 integration target](live-configurator-acceptance.md#application-integration), compare each form with its plain equivalent. Count additional nonblank lines of per-screen wiring, including callbacks, configuration and any screen-specific helpers. Exclude component declarations, existing business logic, reusable libraries, one-time setup and experiment controls. Report removals separately so deleting plain markup cannot offset new coordination code. Check for application JavaScript directly because the plain EXP-003 page already included a browser guard.

Compare adding, changing and removing a field on both pages. Record the files and declarations touched and how an older dataset behaves. Trace any repeated business logic or component-specific branches back to the layer that required them.

## Limits of the evidence

This comparison estimates the additional code for a screen designed for personalization. It does not measure retrofit effort or elapsed development time. [EXP-002](experiments/EXP-002-existing-form-integration.md) remains historical retrofit evidence. Defer performance comparisons until functional feasibility is established.

For claims of native parity, compare the relevant [SIVAS requirements](../reference/sivas-personalization-requirements.md) against the running native application. Keep untested cases open.
