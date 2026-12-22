# EXP-019 · Preserve editor identity across groups

[Q-001](../open-questions.md) · [Acceptance](../acceptance-criteria.md#personalization-mode-checks) · [Results](../experiments/EXP-019-editor-identity.md) · [Run](../../../README.md#run-exp-019)

## Question

Can a user move an editor between groups in one section, keep the same running editor and continue editing in the new position? Separate instance identity, binding correctness, browser state and layout quality. Test whether any lifecycle responsibility can safely be removed.

## Comparison

Use the same Interactive Server form, declarations, model, edit context, Core resolver, layout commands and adapters throughout. Keep changes in an isolated build. Leave the public form API, production renderer and business workflow unchanged.

1. Use the existing group-local keys as a control. Prove the probes detect recreation during a real cross-group move.
2. Emit keyed field hosts directly under one section, in resolved group and field order. Keep the key stable across group, position and width changes. Try flat CSS first.
3. If independent group boxes break, project those same siblings through named slots in a shadow tree. Keep Blazor in control of all editor nodes. Account for extra styling, DOM lookup and interop work.

## Acceptance and risks

| Risk | Observable check |
|---|---|
| A stable wrapper hides a new editor | Compare renderer initialization and disposal, exact input nodes and private component state. Move several fields in both directions. Check untouched siblings, layout Save, Cancel, Reset and incoming changes. |
| A retained editor updates the wrong record | Check model and edit context identity, event counts, validation, correction and valid submit. Revoke and restore access, switch editor types and replace the record. Require fresh inputs where appropriate. |
| Moving the focused control changes business state | Deliver without clicking into another element. Record unblurred text, focus, selection, events and model writes. If events fire, block propagation during the move as a diagnostic and try ordinary Tab afterwards. |
| A callback or popup outlives its owner | Exercise a held adapter callback, a custom child callback and an open calendar. Verify preview isolation and a real date change after exit. |
| Correct order masks broken layout | Check labels, field bounds, wrapping, variable widths and overflow at 320, 375, 390, 819, 820, 821, 1280 and 1440 CSS pixels. Compare against the nested control before and after moves with a third group. Compare visual order with actual Tab and Shift+Tab on both sides of the breakpoint. |
| The configurator depends on ancestry | Exercise keyboard and pointer reorder and resize, the insertion marker, an empty drop target, overlay alignment and the group selector. Record any required changes to discovery. |
| Preserving instances adds disproportionate cost | Repeat 20 incoming changes per combination. Count created and disposed components and child-list mutations. Record integration cost separately from the functional decision. |

Use native and Radzen text and date editors, an integer with a rejected value and a component with private state. Reuse existing regression hosts for framework coverage. A diagnostic may reproduce a defect successfully. Require identity, normal editing, safe event behavior, responsive groups and logical keyboard order together before recommending adoption.

The comparison covers one section, a stable record and an explicitly permissive host. It cannot grant preservation across replacement, loss of access, another section, a disconnected circuit or arbitrary editor internals. Layer 4 still determines which drafts matter and when a layout may change.
