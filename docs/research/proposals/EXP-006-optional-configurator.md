# EXP-006 · Optional configurator

**MVP 01 · FEAT-007 · 18 December 2026** · [Requirements](../sivas-web-requirements.md#personalizer-ui) · [Acceptance](../live-configurator-acceptance.md#personalizer-ui)

A developer can ship a form that applies saved layouts, then enable customization per form without changing its declarations or business workflow. Preserve JSON v1, the clean-record rule and explicit business outcomes.

## Plan

1. Preserve [EXP-005](../experiments/EXP-005-sivas-form.md) at `ed8e05c`. Run its existing cases against the opted-in forms. Keep EXP-003 and EXP-004 buildable and their standalone and composed workflows usable.
2. Keep registration, resolution, record protection, safe layout delivery and preview transitions in Blazor. Leave editing algorithms in Core. Give UI components a public, form-scoped view of permitted operations, current layout and changes.
3. Move the default UI, selection state, gestures and assets to a Razor class library referencing Blazor. Opt in with `Configurator="@SivasConfigurator.Default"`. Use `OnLayoutChanged` when the application needs the accepted JSON.
4. Build a separate Interactive Server host with no vendor or configurator reference. Use the same declarations for a consuming form and a minimal replacement UI. Exercise optional composition in the existing full host.
5. Check the Release solution, Core runner, inherited browser suites and [separation cases](../live-configurator-acceptance.md#personalizer-ui). Compare wiring and record limits.

## Primary risk

A UI change must never remount a draft, lose browser input or leave preview locked. A stale UI action must lose authority on replacement, declaration refresh or disposal. Check removal with buffered edits and an open preview, deferred delivery, two independent instances and authorized export. A dedicated consumer build and its asset graph establish independence. Hidden buttons alone cannot establish that.

Other Radzen editors, persistence, performance, disconnect recovery, physical touch and broader browser coverage remain outside this experiment.
