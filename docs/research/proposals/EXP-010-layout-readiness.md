# EXP-010 · Application readiness for incoming layouts

[Results and limitations](../experiments/EXP-010-layout-readiness.md) · [EXP-009 evidence](../experiments/EXP-009-external-popups.md#why-the-add-on-cannot-replace-the-exception) · [Q-022](../open-questions.md#application-integration) · [Editor readiness](../scope-and-architecture.md#editor-readiness)

## Objective

Deliver the latest incoming layout without interrupting an application edit. Test a Layer 4 policy that considers a shipment safe after its editing surface has been replaced by a review view. The optional configurator must be absent. Reuse the two trial editors with no new Layer 3 JS. Keep application rules and the meaning of readiness outside Layers 1–3.

## Comparison

1. Reproduce the EXP-009 incoming-layout race on a DatePicker and a filterable DropDown.
2. **A** · Register the editing interval with existing editor readiness. Check both layout delivery and independent Save.
3. **B** · Let the application grant a form-local reservation for incoming layouts only. Compare a one-time check with a reservation held through presentation and browser unlock. Exercise a competing Edit request during that interval.

## Acceptance

Defer while editing, including an open popup, invalid data and outstanding callbacks. Preserve draft, validation and business event counts. Deliver only the latest eligible revision at the next safe point. Recheck a newer arrival during acquisition. Release rejected, replaced and disposed reservations. Save and discard remain available to the application. No control-specific knowledge enters the framework.

Report the integration cost, limitations of the chosen application policy, regression results and implications for WEB-073. Run the existing full regression suite and independent dependency checks. Keep implementation choices provisional.
