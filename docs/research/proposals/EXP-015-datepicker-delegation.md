# EXP-015 · DatePicker popup ownership

[EXP-014](../experiments/EXP-014-optional-popup-guard.md) · [Existing exception](../experiments/EXP-008-radzen-integration.md#external-calendar-exception) · [Q-022](../open-questions.md#application-integration)

## Objective

Let an existing `SivasDatePicker` delegate external calendar protection during a form lock without an extra parameter, service or dependency on either add-on. Keep the existing standalone safeguard. Preserve WEB-067 and WEB-069 through WEB-074. Input interpretation, validation and business decisions stay with the application.

| Variant | Observation |
|---|---|
| A · Existing EXP-008 | Record the original popup and readiness behavior before editing the adapter. |
| B · Delegated | Repeat shipment workflows with the actual adapter, with and without configuration. |
| C · Fallback | Build consumers with no PopupGuard reference, with and without configuration. |
| D · Dynamic | Change protection at rest and attempt changes while open, locked or closing. |
| E · Mixed | Check a guarded form next to a standalone form, including reuse of field names. |

## Acceptance and uncertainty

Require one owner for each linked panel. Exercise the first synchronous activation, late rendering, dismissal, re-opening on demand, read-only and disabled inputs, pending edits, failure, navigation, replacement and teardown. Check the owner directly as well as model updates. Unsupported delegation must retain the adapter safeguard. Unknown calendar identity must still block attachment. Compare source and browser cost. Keep vendor selectors, callbacks and cleanup out of Layer 2.

Can generic Escape replace the vendor close operation without losing on-demand reopening or focus? Retain the smallest necessary vendor behavior and reject delegation if the added complexity outweighs the benefit. Run all earlier suites, architecture and asset checks, and package verification. Scope the evidence to Interactive Server, Chrome and the installed Radzen version.
