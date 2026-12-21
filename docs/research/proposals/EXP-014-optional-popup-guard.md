# EXP-014 · Optional Layer 2 popup guard

[EXP-013 baseline](../experiments/EXP-013-unified-popups.md) · [Q-022](../open-questions.md#application-integration) · [Editor contract](../scope-and-architecture.md#editor-readiness)

## Objective

Extract a separately packable `Sivas.Personalization.PopupGuard` Razor class library. Wrap a form with `SivasPopupGuard` without changing its markup or registering services. Keep ownership, lock following, dismissal, event interception and teardown generic. Leave search input, date validation, layout timing, business decisions and persistence in the application.

| Variant | Library graph |
|---|---|
| A · Foundation | Neither optional add-on |
| B · Guard | PopupGuard only |
| C · Editor | Configurator only |
| D · Combined | Both optional add-ons |
| E · Dynamic | Change attachment at runtime in the combined host |

## Verification

Run the EXP-013 workflow cases against B, D and E. Verify A and C load no guard assets, with distinct Release dependency graphs. Exercise both thin trial editors and a policy-free form. Test guarded startup, failure, retry, duplicate ownership, late panels, closing animations, busy withdrawal, independent forms and disposal. Confirm generic protection works without application scripts. Check the package contents and library boundaries. Compare overhead and run all prior checks. Keep the existing WEB-073 calendar exception unchanged during the experiment.
