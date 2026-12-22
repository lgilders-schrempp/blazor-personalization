# MVP 02 · Phase 1 · Layer 2 review

**22 December 2026 · Blazor, Configurator and PopupGuard at `mvp-01` · Reviewed at `ec18c91`**

**Recommendation.** Keep the [four-layer architecture](scope-and-architecture.md#four-layers) and both optional libraries independent. Address lost edits, interrupted order updates and popup dismissal before expanding the affected features. All eight findings remain open for MVP 02 scope selection.

## Architecture and maintainability

Blazor owns registration, rendering, layout operations and direct preview isolation. [LayoutCommands](../../src/Sivas.Personalization.Blazor/LayoutConfigurator.cs#L15) and [LayoutSnapshot](../../src/Sivas.Personalization.Blazor/LayoutEditorView.cs#L74) let replacement tools use the same guarded operations. Core still evaluates edits. The application controls business readiness, persistence and whether to delegate detached panels. Neither add-on requires the other or a vendor adapter.

Before adding cards, separate declaration ordering from presentation, export and callback delivery in [SivasScreen](../../src/Sivas.Personalization.Blazor/SivasScreen.razor.cs#L200). Before adding snapping or alignment, separate overlay measurement and captions, gesture handling, and interop recovery in [SelectionLayer](../../src/Sivas.Personalization.Configurator/SelectionLayer.razor.js#L12). Keep the [public editor contract](scope-and-architecture.md#personalizer-ui). Specify when a gesture is complete and how Save, Cancel and recovery interact.

## F01 · Save can omit a completed resize

**High · Reproduced in Blazor · WEB-021 and WEB-038**

On the [WEB-067 lifecycle form](../../checks/WEB-067/ConfiguratorOnly/LifecycleForm.razor#L11), drag the field from 100% to 90%, release the pointer and click Save layout. Delay one reply after the managed handler runs, using the [gesture bridge](../../checks/Reference/browser.cjs#L836) as a model.

| Reply held until Save | Browser preview | Saved JSON and accepted width |
|---|---|---|
| None | 90% | Explicit 90% |
| `BeginGesture` | 90% | Empty components object, restoring 100% |
| `EndGesture` | 90% | Explicit 90% |

[Pointer release](../../src/Sivas.Personalization.Configurator/SelectionLayer.razor.js#L626) starts [completion](../../src/Sivas.Personalization.Configurator/SelectionLayer.razor.js#L481), which awaits Begin. Moving focus to Save [cancels the gesture](../../src/Sivas.Personalization.Configurator/SelectionLayer.razor.js#L704) before End reaches the form. [Save](../../src/Sivas.Personalization.Blazor/SivasForm.razor.cs#L116) can wait only for edits already submitted.

Coordinate Save with released gestures from the browser onward. Preserve explicit Cancel. Verify the displayed and exported widths under both delays, a single Save callback and no late edit after cancellation.

## F02 · Interrupted reorder notifications can leave the old order cached

**Medium · Reproduced in a browser fixture · WEB-002, WEB-004 and WEB-072**

The [order reader](../../src/Sivas.Personalization.Blazor/SivasScreen.razor.js#L22) disconnects its listeners before reporting a keyed move. Rejecting that notification before managed dispatch left the next move unreported. An explicit reread restored observation. With unchanged membership, [Blazor can reuse the previous permutation](../../src/Sivas.Personalization.Blazor/SivasScreen.razor.cs#L206).

Keep the invalidation pending until a matching read, restore observation and surface [recovery](scope-and-architecture.md#form-transition-policy). Verify repeated keyed moves after an interrupted notification, including correct order after recovery without remounting.

## F03 · Application ownership of inert can interrupt popup dismissal

**Medium · Reproduced in a browser fixture · WEB-072**

Use a visible, linked listbox directly under the document body. Leave it visible after Escape. The [guard](../../src/Sivas.Personalization.PopupGuard/SivasPopupGuard.razor.js#L120) blocked activation during the lock in all cases. With ordinary ownership it sent Escape and blocked activation through dismissal. If the application set `inert` before or during the lock and removed it before unlock, the panel accepted a click immediately after unlock. With prior ownership the guard also skipped Escape.

Track [pending dismissal](scope-and-architecture.md#delegating-an-external-panel) independently of ownership of the attribute. Verify both ownership sequences, preserve application claims and release protection on dismissal or explicit reopening. Address this before adding further detached Radzen panels.

## F04 · Removing a form prefix can duplicate DOM IDs

**Medium · Source inspection · WEB-061**

Mount two forms with matching keys, one using automatic IDs and one with an explicit prefix. Clearing the second prefix can expose bare IDs already owned by the first form. [Allocation](../../src/Sivas.Personalization.Blazor/SivasPersonalization.razor.cs#L75) runs only on [first render](../../src/Sivas.Personalization.Blazor/SivasForm.Delivery.cs#L33). Enforce a stable prefix per mount or reallocate on transition. Check label focus and uniqueness of input and toolbar IDs across both forms.

## F05 · Cleanup failures can skip interop disposal

**Medium · Source risk**

[Preview cleanup](../../src/Sivas.Personalization.Blazor/SivasPersonalization.razor.cs#L131) releases the module reference only after a successful browser call. [Screen](../../src/Sivas.Personalization.Blazor/SivasScreen.razor.cs#L153), [overlay](../../src/Sivas.Personalization.Configurator/SelectionLayer.razor#L137) and [popup](../../src/Sivas.Personalization.PopupGuard/SivasPopupGuard.razor#L97) cleanup differ in how they handle timeouts and script errors. Guarantee reference disposal, align expected failure handling and preserve diagnostics. Verify navigation during a lost cleanup reply.

## F06 · Buffered and paced keys can export different widths

**Low · Reproduced in Blazor · WEB-017**

Start at `7.0000000000000000000000000001%`. Press Right then Left. Paced steps exported exactly 7%. Holding the Begin reply until both keys arrived preserved the starting value. [JavaScript](../../src/Sivas.Personalization.Configurator/SelectionLayer.razor.js#L416) combines steps with scaled integers. [Managed decimal arithmetic](../../src/Sivas.Personalization.Configurator/ConfiguratorState.cs#L109) rounds the intermediate value near 8% at this precision.

Define step arithmetic at the [v1 precision boundary](proposals/personalization-v1.md#input-limits) before snapping. Compare the exact JSON numbers for buffered and paced input.

## F07 · A later selection can retain a stale highlight

**Medium · Reproduced in Blazor · WEB-034 and WEB-035**

With a fixed-height region, delay a [refresh reply](../../src/Sivas.Personalization.Configurator/SelectionLayer.razor#L102) after highlighting Shipping. Select Delivery date. The selected key changed, but Shipping remained highlighted and the caption showed `deliveryDate`. Resizing corrected both. Automatic resizing masked this behavior in the variable-height fixture.

Remember refresh requests received during a pending call and run one trailing refresh. Verify both caption and highlight without scrolling or resizing.

## F08 · Gesture metadata depends on reflection

**Low · Conditional compatibility risk**

[GestureMetadata](../../src/Sivas.Personalization.Configurator/GestureMetadata.cs#L42) serializes lists and an anonymous object during overlay rendering. Core's reflection-free checks do not cover the configurator. Defer this change unless reflection-disabled deployment enters scope. If selected, use explicit serialization and verify a published consumer opening preview and moving a field.

## Scope and evidence

A fresh reviewer inspected the three shipping projects, their JavaScript, relevant CSS and direct consumers against the [Web requirements](sivas-web-requirements.md). Follow-up checks used Chrome 158. F01, F06 and F07 ran on the existing .NET 10 Release [ConfiguratorOnly host](../../checks/WEB-067/ConfiguratorOnly/). Debug symbols matched the host and library sources. F02 and F03 used the shipping JavaScript modules in isolated DOM fixtures. Full circuit recovery, vendor-specific dismissal, F04, F05 and F08 remain unverified at runtime. The full regression suite was not rerun.
