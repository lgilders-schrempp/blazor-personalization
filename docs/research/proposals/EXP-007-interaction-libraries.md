# EXP-007 · Configurator interaction libraries

**MVP 01 · FEAT-002 through FEAT-007 · 18 December 2026** · [Requirements](../sivas-web-requirements.md#live-configurator) · [Acceptance](../live-configurator-acceptance.md) · [Baseline](../experiments/EXP-006-optional-configurator.md)

## Objective

Let a user resize, reorder and move fields with the same precision and isolation while reducing the gesture code that SIVAS must maintain. Keep the existing configurator as a possible outcome. Adoption requires a separate decision.

## Comparison

1. Preserve the audited working tree including uncommitted EXP-006. The SHA-256 over 155 source, host and check files is `77166d0cb553bb9418a2ea445217de8d880965e31b513ff86b302d2da9264d5d`. Hash ordinally sorted Git paths, a NUL, raw bytes and a NUL for each file.
2. Run the existing configurator, interact.js for pointer gestures (A), and interact.js for resize with dnd-kit for pointer and keyboard movement (B) in a dedicated Interactive Server host. Use the same order, checklist, native and Radzen inputs, preview owner, panel and JSON v1. Keep vendor code isolated and compare each candidate independently.
3. Prove 4/5 px activation, 8 px edge, one-point and automatic resize, fixed and hidden slots, destination width, allowed empty groups, keyboard order, focus and cancellation. Revoke permission mid-gesture, delay completion, remove the editor and exercise two forms. Check panel synchronization, export and business callbacks. Run inherited browser suites and the consumer dependency check. A simpler implementation that loses a required behavior fails.
4. Compare maintained source by language and responsibility, adapters, state, dependency cost and lifecycle work. Inspect keyboard and accessibility behavior. After correctness, measure delivered JavaScript, rendering and interop activity and input feedback under comparable conditions. Report limits separately from measured outcomes.
5. Favor a replacement only with demonstrated simplification or usability gain while preserving correctness, independence and screen integration. Grid layouts, extra snapping, touch refinements and production adoption remain outside scope.

## Follow-up · Projected insertion targets

Compare native pointer events, interact.js edge and group zones, and standalone dnd-kit virtual targets on one Layer 1 projection. Keep the existing configurator as control and retain A and B. The question is whether delegating physical target selection reduces the complete maintenance cost once placement policy is shared.

Require equivalent edits and indicators for both directions, hidden and fixed slots, empty groups, automatic and protected arrivals, nested exclusions and destination widths. Check the responsible engine, final release between frames, keyboard and focus, permission changes, cancellation, rerenders, failed setup acknowledgement and independent forms. Run the existing suites, then compare first-use modules, server and browser work, and interaction timing including 400 fields. Keep libraries isolated. Production adoption needs a separate decision.
