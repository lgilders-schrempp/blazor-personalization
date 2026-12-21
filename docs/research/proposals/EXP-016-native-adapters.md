# EXP-016 · Native Blazor adapters

[WEB-068](../sivas-web-requirements.md#editor-integration) · [Thin editor wrappers](../scope-and-architecture.md#thin-editor-wrappers) · [Acceptance](../live-configurator-acceptance.md#editor-integration) · [EXP-008 baseline](../experiments/EXP-008-radzen-integration.md)

## Objective

Provide an independent Layer 3 Razor class library for `InputText` and `InputDate<TValue>`. Forward ordinary binding, validation, the native parameter surface and unmatched HTML attributes alongside layout settings. Use the existing Layer 2 reservation and callback tracking contract. Keep parsing policy and business actions in Layer 4.

| Variant | Evidence sought |
|---|---|
| A · Manual baseline | Compare explicit layout items, labels, validation and callback tracking. |
| B · Native | Build and run with no Radzen library or scripts. |
| C · Radzen | Use equivalent IDs, constraints, draft and business actions. |
| D · Mixed | Exercise both libraries within one form. |
| E · Exchange | Export a real layout in one implementation, apply it in another and repeat in reverse. |

## Verification

Run each relevant workflow with and without the configurator. Check defaults, generics, validation associations, fixed and prefixed IDs, disabled and read-only input, held callbacks, dirty Save and Discard, replacement, incoming layouts, preview, cancellation and explicit persistence. Keep layout JSON free of editor details. Verify standalone package and asset isolation, compare integration cost and run prior regression checks. Scope runtime observations to Interactive Server in local Chrome. Identical date typing and parsing behavior across different controls is outside the interchangeability claim.
