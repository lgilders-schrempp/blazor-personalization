# EXP-011 · Continuously editable screens

[Q-022](../open-questions.md#application-integration) · [EXP-010 baseline](../experiments/EXP-010-layout-readiness.md) · [Reservation contract](../scope-and-architecture.md#incoming-layout-readiness)

## Objective

Keep the same shipment editable through incoming layout changes without a separate Review state, configurator or additional Layer 3 JS. Reuse the EXP-010 application reservation. Compare three policies with the prior review workflow.

| Policy | Delivery opportunity | Key uncertainty |
|---|---|---|
| A · Business boundary | After successful Save, explicit Discard or navigation | Can a short application lock bridge the transition without continuous monitoring? |
| B · Interaction boundary | When the clean form has no active field, composition or popup | Can generic Layer 4 browser detection protect the gap between deciding and locking? |
| C · Explicit application | The user requests the pending layout | Can the application prevent an unsafe request while keeping control with the user? |

## Acceptance and measurement

Use the EXP-009 date and list fixtures and a Radzen text box. Preserve typed values, incomplete dates, filters, validation and callback counts. Cover busy bindings, paused Save, repeated revisions, competing interaction at acquisition and release, independent forms, replacement, navigation and failure recovery. A screen must remain editable after each transition. Only the newest eligible revision may apply.

Measure receipt to visible delivery and readiness to delivery separately. Report outstanding layouts as deferred at the observation limit. Record integration cost, limitations, the full regression and the implication for WEB-073. No changes to the reusable libraries are planned.
