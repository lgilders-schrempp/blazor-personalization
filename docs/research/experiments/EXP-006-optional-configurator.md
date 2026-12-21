# EXP-006 · Optional configurator

**MVP 01 · Layer 2 · 18 December 2026** · [Plan](../proposals/EXP-006-optional-configurator.md) · [Requirements](../sivas-web-requirements.md#personalizer-ui) · [Acceptance](../live-configurator-acceptance.md#personalizer-ui) · [Run instructions](../../../README.md#run-exp-006)

## Outcome

The same [order declaration](../../../experiments/EXP-006/Components/ConsumerOrder.razor) runs with a saved layout alone, a [compact editor](../../../experiments/EXP-006/Components/CompactEditor.razor) or [the default configurator](../../../experiments/EXP-005/Components/Pages/Optional.razor). The [EXP-006 host](../../../experiments/EXP-006/EXP-006.csproj) has one project reference, to Blazor. The full EXP-005 host links the same order component to exercise independent opt-ins.

The [optional Razor class library](../../../src/Sivas.Personalization.Configurator/) owns the toolbar, preview instructions, selection state, property panel, overlay and gesture assets. It uses the [public editor contract](../scope-and-architecture.md#public-editor-contract). Blazor retains the standard business decision prompt, stable protected fieldset and coordination of layout changes. Core, JSON v1 and the Radzen wrapper are unchanged.

## Integration cost

Compared with `ed8e05c`, an existing EXP-005 screen adds one `Configurator="@SivasConfigurator.Default"` attribute. The project reference and import are shared. The order and checklist retain their existing field markup and business callbacks. A consumer needs no layout Save callback. The [EXP-005 line estimates](EXP-005-sivas-form.md#integration-cost) remain historical measurements.

The lower-level EXP-004 owner takes the same attribute. The EXP-003 standalone example still supplies its own session and passes preview state into the extracted toolbar. Existing applications using the default UI must explicitly opt in when migrating.

## Separation checks

The [dependency check](../../../checks/EXP-006/dependencies.cjs) found Core and Blazor in the Release runtime graph, the input guard among the static endpoints and no configurator or Radzen dependency. The [browser checks](../../../checks/EXP-006/separation.cjs) use the existing Playwright runner.

| Case | Observed outcome |
|---|---|
| `layoutOnly` | Applied a saved 75% width and an incoming 40% width. Normal order submission worked without a layout write or add-on resources. |
| `deferredInput` | An unblurred edit held the incoming layout until business Save. No decision prompt opened. |
| `replacement` | The compact editor honored Keep editing and business Save, observed width changes, rejected a stale edit and supported Cancel, Reset and Apply. One authorized JSON callback omitted the retired field. |
| `mixedForms` | Enabling the first editor preserved the focused input element and buffered draft. Removing it dismissed the prompt while the second preview stayed active. |
| `revokePreview` | Removing the editor discarded the local width and applied the waiting layout without a layout write. Re-entry worked. |
| `revokeEntry`, `revokeConfirmation` | Paused the browser response after lock acquisition or business confirmation, removed the editor and delivered another layout. The record unlocked with the new layout. An acknowledged order save remained effective and a fresh preview succeeded. |

The initial replacement check exposed a double-prefixed Save button ID in the fixture. The form already scopes the ID, so the example now relies on that default.

## Audit regressions

An independent review identified two paths to an unintended layout Save, premature external delivery, an obsolete application dialog, undocumented overlay dependencies and keyboard issues. An in-memory Blazor renderer with simulated browser responses reproduced the four workflow failures before repair. The [browser checks](../../../checks/EXP-006/audit.cjs) exercise real Interactive Server forms.

| Finding | Change and regression evidence |
|---|---|
| A delayed command saved a later preview | [Layout commands](../../../src/Sivas.Personalization.Blazor/LayoutConfigurator.cs) expire on exit. `lateCommands` issues old Save, Cancel and Reset commands after entering another preview, then verifies that its own Save writes once. |
| A withdrawal callback could save a cancelled preview | The [owner](../../../src/Sivas.Personalization.Blazor/SivasPersonalization.razor.cs) revokes commands before notifying subscribers. `withdrawal-remove`, `withdrawal-replace` and `withdrawal-unmount` try a synchronous Save from a change subscription. |
| Removing the editor immediately applied a queued layout | Forced exit leaves delivery to the clean-record guard. `deferred-dirty`, `deferred-saving` and `deferred-invalid` keep the entry width while blocked and apply only the newer delivery when ready. |
| An application dialog could outlive its request | [DirtyResolution](../../../src/Sivas.Personalization.Blazor/DirtyResolution.cs) signals withdrawal to the waiting application. `retireDecision` checks dismissal, preserved checklist edits and a fresh, successful decision. The EXP-005 decision fixture deliberately ignores withdrawal to continue testing late callbacks. |
| Overlay discovery depended on styling | [Documented DOM attributes](../scope-and-architecture.md#layout-dom-contract) identify targets. `overlayContract` removes presentation classes, selects and resizes one field, and checks the other form is unchanged. |
| Reset appeared available while blocked | `resetReadiness` checks Reset before and after the dirty prompt. `SaveBoundary` and `SelectionTransitions` now assert that Reset is disabled, then use the enabled Default preset to exercise competing requests. |
| The compact editor skipped its controls, lost focus and reused IDs | `compactKeyboard` follows focus into the controls and back after Cancel and Apply. `independentEditors` checks unique IDs, simultaneous previews and visible rejection feedback after a target disappears. |

## Regression results

The Release solution built with .NET SDK 10.0.400, zero warnings and zero errors. The Core runner passed all 66 checks with none skipped. The standalone runtime and static asset check passed.

| Host and checks | Passed | Failed |
|---|---:|---:|
| EXP-003 · registration and both editor paths | 116 | 0 |
| EXP-004 · inherited 116 and 29 integration cases | 145 | 0 |
| EXP-005 · inherited 145 and 50 form cases | 195 | 0 |
| EXP-006 · consumer and replacement | 3 | 0 |
| EXP-005 optional page · composition and removal | 4 | 0 |
| EXP-006 · editor lifetime, delivery and compact editor audit | 9 | 0 |
| EXP-005 · checklist, Reset and overlay audit | 3 | 0 |
| **Browser executions** | **475** | **0** |

Chrome 158.0.8127.91 passed 475 browser executions across four hosts, including repeated compatibility scenarios. The seven separation cases and 12 audit regressions are counted separately from the EXP-005 baseline of 195. The [run instructions](../../../README.md#separation-checks) identify each suite and host.

The first run exposed two existing scenarios that tried to click Reset while it was disabled. After updating their assertions, all 116 shared cases passed on each of the three baseline hosts. An initial setup timeout in `resetReadiness` also cleared. The check now waits for the form to be ready before editing, and the full combined audit suite passed.

## Limits

Interactive Server, Chrome and the existing composed Radzen text editor are covered. The replacement exercises a small set of commands. Complex alternative UIs, popups outside the guarded region, durable preference storage, disconnect recovery, physical touch, other browsers and performance remain unverified. Project references demonstrate the assembly boundary. Distribution as a published NuGet package was outside the experiment.
