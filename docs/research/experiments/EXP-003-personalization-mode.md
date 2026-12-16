# EXP-003 · Personalization mode results

**16 December 2026 · [Layer 2 steps 8–11](../implementation-plan.md#layer-2-simplification-plan) · Interactive Server without prerendering**

**Finding.** The order form can preview and reset layouts with a clean business record. A user with pending input can save the order, discard the edits or keep editing. Layout Save and Cancel operate on the selected preferences. The [earlier experiment](EXP-003-blazor.md#research-baseline) transferred active drafts between editors. Its results and checks remain available at `b2c3c65`.

## No dirty state

The [Layer 2 session](../../../src/Sivas.Personalization.Blazor/PersonalizationSession.cs) asks the [host](../../../experiments/EXP-003/Components/Pages/Home.razor.cs) to confirm and lock the current record before preview or an external update. The host checks a saved copy of the order, pending saves, modification flags and validation messages. A [browser check](../../../experiments/EXP-003/Components/Pages/Home.razor.js) covers input that has yet to reach the model, including an incomplete native number. It retains flags only. Retyping the original value still requires an explicit save or discard.

The form locks while the browser and server complete the transition. A disabled fieldset, event filtering and a guarded submit handler keep preview separate from business editing. The host rechecks the candidate and validation before committing a save. Authorization changes still remove content immediately.

The experiment holds the latest incoming layout separately while the record is dirty, saving or in preview. A notice identifies the waiting layout. At the safe point it takes precedence over the local selection, including after layout Save or Cancel. This [provisional choice](../open-questions.md#personalization-mode) applies to complete, in-memory datasets.

## Verification

The Release solution built with zero warnings and errors. The Core runner passed 43 checks with none skipped. [Browser verification](../../../README.md#run-exp-003) passed 48 runs in Chrome 158.0.8127.91 on Windows with .NET 10 and Radzen.Blazor 13.6.1. Twenty scenarios ran with native text and again with the Radzen carrier. Eight registration scenarios ran separately. The four expected developer exceptions were caught by the registration fixtures.

| Requirements | Browser evidence |
|---|---|
| WEB-001, WEB-002, WEB-007 | `Registration`, `DatasetSequence` and `RetainedSection` verified declarations, defaults, seven layouts and updates under a retained wrapper. |
| WEB-003 through WEB-006 | `WidthAndSlotAudit`, `Restrictions` and `KeyboardOrder` exercised bounds, moves, fixed positions, visibility and keyboard traversal after exit. |
| WEB-008, WEB-009 | `GuardedEntry`, `InvalidEntry` and `FixtureGuard` blocked shortcuts, reset, dataset and structural controls with pending input. A lone minus sign survived refused entry. A rejected fraction blocked save. Discard restored the saved value. |
| WEB-008, WEB-009 | `SaveBoundary`, `DeferredLayout` and `KeyboardPreview` covered delayed and failed business saves, external changes during editing and preview, repeated incoming layouts and keyboard-only dataset switches. |
| WEB-009, WEB-010, WEB-013 | `PreviewBarrier` verified disabled inputs, ignored scripted input and submit, immediate revocation, and normal validation and change forwarding after exit. `NoLayoutChange`, `RapidRegrant` and `SessionReplacement` checked ordinary editing, access and record isolation. |
| WEB-010, WEB-011 | `NestedDeclarations` and `EditableHostGuard` rejected invalid nesting, swapping a session and replacing raw preferences in the same form. `DatasetSequence` checked diagnostics, invalid documents and recovery. |
| WEB-012 | `ResetPreview` started from Combined, previewed a different layout, reset twice and checked both exits. Cancel restored Combined. Save kept the default layout. Neither submitted the order. |
| Coordination | `StableSiblingOrder`, `OrderedCallbacks`, `DeclarationOrderCache`, `StructuralOrderChanges` and `PendingOrderRead` checked registration order, caching, notification order and stale replies. |

[Mode cases](../../../checks/EXP-003/mode.cjs) · [Layout and editing cases](../../../checks/EXP-003/browser.cjs) · [Audit cases](../../../checks/EXP-003/audit.cjs) · [Order cases](../../../checks/EXP-003/order.cjs)

## Blind audit regressions

The initial workflow at `8d033e5` passed 41 browser runs. The following cases exposed gaps. Each case ran against the parent with the new check and its fixture in place before the corresponding fix. Every pre-fix run exited with code 1 on the distinguishing assertion. The corrected runs exited with code 0.

| Requirement and check | Parent | Observed before the fix | Verified after the fix |
|---|---|---|---|
| WEB-009 · `StructuralEditBarrier` | `8d033e5` | Both editor paths unlocked the old input while the browser held the declaration order reply. | The form stays locked through the move and a same-ID replacement. The replacement accepts 23 once, without an extra resolution for the vendor switch. |
| WEB-008 · `DeferredDuringChange` | `bfc338c` | Both paths left the clean new record on Default with Relocated waiting. | The record opens with Relocated. A second delivery during a declaration change applies Resized. Each change resolves once. |
| WEB-003 · `AutomaticWidthBounds` | `3767318` | Both paths measured 68.9% at a 1024 px viewport with a declared maximum of 45%. | The wrapper respects 25–45% across group sizes, including after layout Save. Inside the range it sizes intrinsically. An explicit 40% override still works. |
| WEB-011 · `EmptyDocumentTransition` | `2091bb1` | The mounted screen emitted no error when switching from empty preferences to a null input document. | The screen reports `InvalidDocument` once, reuses the result on an identical read and clears the error when defaults return. |

The checks used .NET SDK 10.0.400 and Node.js 24.24.0. The first three cases each ran on both editor paths. The fourth ran once on the registration page. Each pre-fix browser run selected only the named case. After each fix the runner also checked related behavior, with 7, 8, 4 and 48 passes respectively. The Core checks ran after the width changes.

Build and run Core with the commands below. Start the [local host and configure the browser harness](../../../README.md#run-exp-003) before the Node command. The full browser run used no case names. Append a case name to check just that regression.

```powershell
dotnet build Sivas.Personalization.slnx --no-restore --no-incremental -c Release --nologo -v:q
dotnet run --project checks/Sivas.Personalization.Core.Checks -c Release --no-build --no-restore
node checks/EXP-003/browser.cjs
```

## Remaining limits

The host simulates saving and external delivery. No persistent preference store, production SIVAS integration, other browser engines, IME handling, reconnects or custom editors with different event models were tested. The browser guard supports this form. It cannot replace application authorization or server-side validation. The [plain-page comparison](../verification-plan.md#implementation-overhead) still needs to measure the cost of the host guard and mode controls.
