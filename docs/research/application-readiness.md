# Application-owned readiness

**Layer 4 decides when a layout change is safe.** Layer 2 handles the requested layout operation. Layer 3 registers fields and forwards the editor API. This is a breaking change for consumers of the [previous lifecycle](lifecycle-migration.md). Layout JSON and field declarations stay the same.

[Responsibilities](scope-and-architecture.md#form-transition-policy) · [Form markup with and without the configurator](scope-and-architecture.md#form-markup) · [Acceptance](acceptance-criteria.md#form-lifecycle-responsibility) · [Run the sample](../../README.md#run-the-reference-application)

## Migrating an existing form

| Previous contract | Current contract |
|---|---|
| `LayoutReadiness` and an asynchronous reservation | Finish conflicting work before requesting preview. Pass an optional, synchronous `CanPersonalize` predicate. Omitting it allows entry whenever the layout engine is available. |
| `Locked` | Read `IsPersonalizing` from entry through release. Use `IsPreviewing` for the editable layout and `IsBusy` for layout availability. |
| `RunEditorChangeAsync`, `Editors`, `EditorReadiness` and draft registration | Use ordinary events and bindings. The host tracks only business work that can conflict with the change. |
| `ReceiveAsync(layout, revision)`, `Deferred` and `LayoutName` | Store the current preference by scope and supply it through `Initial` at the next opening. Use `TryApplyLayoutAsync(layout)` only for an explicit update of an open form. |
| Standalone session with acquisition and settlement callbacks | Construct `PersonalizationSession(initial, canPersonalize)` with an optional predicate and supply it to one mounted screen. The standalone host provides preview isolation. |
| Tracked native and Radzen events, automatic calendar fallback | Use direct forwarding. Close detached panels, refuse entry or opt into [PopupGuard](../../src/Sivas.Personalization.PopupGuard/README.md) for supported panels. |

The [integrated form](../../src/Sivas.Personalization.Blazor/SivasForm.razor.cs) checks permission for toolbar entry, Reset from outside preview and programmatic preview. A refusal can trigger `OnPreviewRefused`. After a prompt, issue a fresh request. The framework neither checks for a clean record nor saves, validates or discards one. A consuming form can omit the configurator completely. [ID allocation and preview isolation](scope-and-architecture.md#form-transition-policy) have independent lifetimes. A failed preview import leaves the business fields available for editing.

```razor
<SivasForm @ref="_form" @key="_order.Number" EditContext="_context"
           Initial="_layout" Configurator="SivasConfigurator.Default"
           CanPersonalize="CanPersonalize" OnLayoutChanged="StoreLayout"
           OnValidSubmit="SaveOrderAsync">
    <DataAnnotationsValidator />
    <OrderFields Order="_order" Native="_native" />
    <button type="submit">Save order</button>
</SivasForm>
```

For example, a screen with a separate review mode can use `private bool CanPersonalize() => _reviewing && !_saving;`. The host must keep editing finished through the change. On continuously editable screens a cancellable `sivas-before-layout` event offers a final browser veto before preview isolation. The [reference host](../../samples/Sivas.Personalization.Reference/wwwroot/documents.js) uses this to detect edits made during the server round trip, including [calendar interactions](#layer-3-and-layer-4-audit).

Check `IsPersonalizing` before starting an incompatible action. For work already in flight, finish it first, defer the result or invalidate its request when entering review or changing records. Recheck the record and request version after an await. A result can arrive after personalization has ended. A check in `@bind-Value:after` runs after assignment. Guard the setter or prevent the edit earlier when assignment itself would be unsafe.

## Applying an incoming layout

**Default.** Store the latest applicable layout in Layer 4. Supply it to `Initial` when the user next opens the form. Keep the key stable as preferences arrive. There is no need to observe editing, take a lock or reload the page to receive a preference. A local layout Save still applies immediately. Do not defer access changes.

**Apply now.** For an immediate update, capture the selected document before acquiring the application's lock. Keep the form safe through [presentation](../../src/Sivas.Personalization.Blazor/SivasForm.Delivery.cs). No preview, permission callback, automatic business lock or layout Save occurs. Do not clear the stored preference on completion. It may have changed during the operation.

```csharp
// On the renderer context, with the application already ready for this operation.
var selected = screen.Layout;
bool applied = await form.TryApplyLayoutAsync(selected);
```

- A successful call means the current screen presented the layout under its current restrictions. Layer 1 can reject individual overrides. Inspect diagnostics separately.
- A busy, previewing, unmounted or replaced target returns `false`. Save and Cancel never retry a refused layout. The application may offer another explicit attempt.
- Use `TryUpdateStructureAsync` for a controlled declaration change. A refused entry skips the action. The application owns changes it has already made if the target is replaced mid-operation.
- `Initial` seeds a mounted scope. Change the form key to start a new preference scope. When replacing only the edit context, mount the new record before sending a layout intended for it.

The [workspace](../../samples/Sivas.Personalization.Reference/Components/Workspace.razor.cs) requires a clean sales order, permits an unsaved checklist and receives shipment changes without a configurator. Shipment simulates ordered arrivals and keeps the latest preference in memory across navigation. Reloading the site clears the sample. A production host must select the authoritative revision for each user and screen and persist it as required. Only the Radzen order and Shipment use the optional popup guard. The [native](../../src/Sivas.Personalization.Native/README.md) and [Radzen](../../src/Sivas.Personalization.Radzen/README.md) adapters require no callback registration or custom scripts.

## Before and after

These measurements describe the initial migration, before the [Layer 1 and Layer 2 audit](#layer-1-and-layer-2-audit).

| Measure | Previous working tree | At migration |
|---|---:|---:|
| Public form parameters including inherited | 23 | 22 |
| Required parameters including child content | 2 | 2 |
| Public methods for callers | 5 | 4 |
| Form and lifecycle code within Blazor | 815 | 644 |
| Complete Blazor library | 1,674 | 1,396 |
| Optional PopupGuard | 323 | 301 |
| Native and Radzen adapters | 385 | 246 |
| Reference screen composition and workflow | 385 | 406 |
| **Four libraries and reference workflow** | **2,767** | **2,349** |
| JavaScript within the four libraries | 464 | 338 |
| Layer 3 JavaScript files | 1 | 0 |

The four measured libraries shed 439 lines. The reference workflow grew by 21 lines. The combined reduction is **418 lines (15.1%)**. The three sets of field declarations are unchanged. Applications that need the sample's draft, navigation and popup policies still need to supply that behavior.

Counts compare the files immediately before this change with the migrated files. They include comments and exclude blank lines. Library counts cover C#, Razor and JavaScript. The form row uses the [prior measurement scope](lifecycle-migration.md#before-and-after) and is part of Blazor. The reference count covers `Workspace.razor`, its code-behind, `App.razor` and `documents.js`. Core, the configurator, CSS, tests and historical hosts are outside the total.

Keeping previous behavior reproducible adds five non-packable [historical projects](../../experiments/Mvp01/README.md) and 30 pinned files with 1,942 nonblank lines including CSS. They share unchanged sources. This increases repository maintenance without adding those projects to the shipping application. Historical workflow passes establish compatibility of the fixtures only.

## Verification

### Full stack audit

The default path is now **receive, store, reopen**. This removes the application's automatic retry loop and its comparison of layout object identities. The public API and layout JSON stay unchanged.

| Area | Permanent regression evidence |
|---|---|
| WEB-008, WEB-056 · External preferences | [Shipment cases](../../checks/Reference/browser.cjs) cover clean and dirty records, Save, Discard, navigation, failed validation and a change of draft policy. `shipmentSnapshot` interleaves Standard, Dispatch and Standard across the lock. `shipmentDuringRelease` checks that the next preference survives an earlier command. |
| WEB-055, WEB-057 · Recovery | [obsoleteReadRecovery and sharedRetryRecovery](../../checks/Reference/lifecycle.cjs) replace the owner of a failed read, both alone and while a form release still requires Retry. |
| WEB-072 · Optional guard | [latePopup and popupScope](../../checks/Reference/browser.cjs) cover a hidden portal revealed during a lock, an unlock in the same browser turn and navigation when the guard cannot start. |
| WEB-017, WEB-018 · Keyboard resizing | [fractionalResize](../../checks/Reference/browser.cjs) compares paced and buffered reversals at both limits. It checks the raw JSON number for a starting width just below 100% that would round to 100 as a JavaScript number. |

**Verification.** All 2,594 distinct cases passed. The [reproduction procedure](#reproduction) includes both runs of the reference application. Each reference case counts once.

| Suite | Passed |
|---|---:|
| Core, Native and Radzen | 101 |
| Shipping form lifecycle and WEB-067 consumers | 44 |
| Reference application, development and published | 43 |
| Historical form contracts | 42 |
| EXP-003 through EXP-006 | 477 |
| EXP-007 variants and placement | 1,246 |
| EXP-008 through EXP-016 | 641 |

The 48-project Release build passed. The six packages matched the published library DLLs and all five library modules. Compiler rejection, dependency, numeric publish and trimmed forwarding checks passed. The historical forwarding variants retain their [documented diagnostics](experiments/EXP-017-trimming.md#diagnostics). AOT remains outside scope. The 17 historical control outcomes and 72 EXP-019 observations are separate from the case total.

The parallel [EXP-012](experiments/EXP-012-business-popups.md) run timed out during the calendar click at the end of `protect-owner`. All 69 cases passed in isolation with the original timeout. The reference checks passed on both hosts, including the extended precision case.

### Layer 3 and Layer 4 audit

These results describe the prior application workflow. The [full stack audit](#full-stack-audit) supersedes its automatic shipment delivery policy.

The [reference order](../../samples/Sivas.Personalization.Reference/Components/Workspace.razor) requires a clean record. The checklist permits drafts and the shipment has a user-selectable policy. The application owns all three choices. The public framework API, the two adapter libraries and layout JSON are unchanged.

**One decision at a time.** Layer 4 renders a native modal dialog for Save, Discard or Keep editing. The browser prevents interaction with background documents, fields and detached panels. Escape keeps the draft. Only the current dialog can answer the request. Completing a decision about a refused preview never starts it automatically.

**One application lock.** The [workspace](../../samples/Sivas.Personalization.Reference/Components/Workspace.razor.cs) uses the same acquisition and release path for clean departure, record operations and incoming layouts. Each operation has a token. If a browser reply is lost, the host retires the token and retries only the unlock. If both attempts fail, Retry unlock is available outside the locked fieldset. Focus restoration is best effort. A new shipment preference arriving during release gets a fresh policy check, even after failed validation. An unchanged refused delivery waits for a new application decision.

**Browser checks.** The [sample script](../../samples/Sivas.Personalization.Reference/wwwroot/documents.js) remembers an edit until Save or Discard. It covers the last round trip before preview isolation, including calendar selection and clearing, which can bypass ordinary input events. It checks the trigger, panel and role before relying on PopupGuard. The two sample calendars render their panels up front. Other editors, render modes and application callbacks need their own readiness assessment. Native partial input stays available for correction.

The modal removes the need to compare edit revisions while deciding. The sample now has one lock implementation in place of three separate paths. Handling calendar events, actionable feedback and interrupted calls increases the [measured reference workflow](#before-and-after) from 406 to 520 nonblank lines. The three screens keep the same field declarations. A screen that already ends editing before entry needs none of this sample-specific tracking.

| Requirement | Evidence |
|---|---|
| WEB-009, WEB-056 · Clean order | [calendarDuringAcquisition, calendarClearDuringAcquisition and calendarPreview](../../checks/Reference/browser.cjs) select a different day and clear the date while acquisition is paused, then challenge an isolated preview separately. |
| WEB-063, WEB-064 · Modal decision | `modalDecision`, `dirtyNavigation` and `decisionFocus` check keyboard focus, background isolation, Escape, invalid and successful Save, navigation and Discard. |
| WEB-056, WEB-072 · Detached panel | `brokenCalendarLink` removes the trigger association or changes the panel role before preview, Save and incoming delivery. |
| WEB-008, WEB-056 · Delivery | `shipmentDuringRelease` and `shipmentReleasePolicy` cover superseding layouts, failed validation and draft permission withdrawal. |
| WEB-056, WEB-063 · Recovery | `acquireFailure`, `releaseFailure`, `manualUnlock` and `decisionFocusFailure` cover lost replies, repeated unlock failure, failed focus and single execution of Save. |
| WEB-074 · Native input | `incompleteNativeDate` rejects direct and modal Save with specific guidance. Correcting the date allows Save and a record round trip. |
| WEB-067, WEB-068, WEB-071 · Independent Native | [nativeOnlyReplay and nativeConfiguredReplay](../../checks/WEB-067/browser.cjs) exchange real JSON with Radzen across hosts. Both check moved fields, labels, fixed and explicit IDs, parsing, validation and callback success and failure. [Dependency checks](../../checks/WEB-067/dependencies.cjs) cover all six hosts. |

The initial eight new application cases failed against the earlier published build. Three additional cases cover keyboard clearing, manual recovery and draft policy during release. The functional checks use Chrome and Interactive Server. The modal also fit at 320, 390 and 1440 CSS pixels. The fault probes simulate interrupted calls on a live circuit. Process loss, reconnection, persistent record storage and AOT remain outside this verification.

| Distinct checks | Passed |
|---|---:|
| Core | 88 |
| Native and Radzen contracts | 13 |
| Current form | 31 |
| Reference application | 39 |
| WEB-067 consumers and comparisons | 11 |
| EXP-003 through EXP-006 | 477 |
| EXP-007, including projected variants | 1,246 |
| EXP-008 through EXP-016 | 641 |
| Historical integration contracts | 42 |
| **Total** | **2,588** |

Passed: 2588, Failed: 0, Skipped: 0

Each configured case counts once. The 39 reference cases passed in development and again against the published application. All 48 Release projects built with the same Core DLL. The six packaged library DLLs and five library scripts matched the published files. Dependency, compiler rejection and package checks passed. Both numeric publish modes passed. Direct forwarding passed trimming without warnings. The five historical variants retain their [documented diagnostics](experiments/EXP-017-trimming.md#diagnostics).

Two parallel runs of the historical EXP-015 host each timed out opening a calendar. The affected cases were `delegated-lazy-reopen` and `dynamic-date-business-release`. All 129 cases passed together on an isolated run with unchanged assertions and timeouts. The cause of the intermittent opening failures remains unverified. The 17 known control behaviors, 72 EXP-019 observations, EXP-007 comparisons, dense layouts and EXP-011 timings are separate from the case total. See [reproduction](#reproduction).

### Layer 1 and Layer 2 audit

The fixes preserve the public API, layout JSON and application ownership of readiness. A field reset clears that field's requests in one operation. An incoming field can reactivate an existing sibling order. The old group may still need order repairs after the field leaves.

The form only loads preview isolation after entry permission. Teams using automatic IDs still need the ID helper and all forms use the declaration reader. A host that needs detached panel protection can opt into [PopupGuard](../../src/Sivas.Personalization.PopupGuard/README.md). A panel must finish hiding, detach or explicitly reopen after Escape.

| Requirement | Evidence |
|---|---|
| WEB-039, WEB-043 · One full reset | [FieldResetRestoresDormantOrders](../../checks/Sivas.Personalization.Core.Checks/EditChecks.cs) returns C to its group, reactivates A's third slot, retains B's unavailable destination and verifies export, replay and a second reset. |
| WEB-048, WEB-054, WEB-066 · Exclusive layout Save | [structurePresentation-save and structurePresentation-cancelSave](../../checks/Reference/lifecycle.cjs) hold a declaration refresh. An edit attempted by a replacement editor at publication is rejected. Save reports the original width once. Cancel discards it. |
| WEB-057 · Obsolete entry | [obsoleteEntry-replace and obsoleteEntry-tools](../../checks/Reference/lifecycle.cjs) delay the browser call before acquisition. The new record receives no veto event or isolation, keeps focus and accepts input. |
| WEB-060 · Separate ID allocation and isolation | [isolationOnDemand and previewImportRecovery](../../checks/Reference/lifecycle.cjs) cover a veto, explicit delivery, first use, reuse, a failed import and a fresh attempt. |
| WEB-017 · Buffered keyboard input | [keyboardReversal](../../checks/Reference/browser.cjs) cancels two keys before submission, queues a third while completion is pending and verifies a single 51% change in the form and export. |
| WEB-067, WEB-072 · Optional panel protection | [animatedPopup, popupNoExpansion, popupRemovedExpansion and popupReopened](../../checks/Reference/browser.cjs) test a synthetic portal with delayed dismissal, an attempted click and release on hide or explicit reopening. The calendar cases cover the actual adapter separately. |
| WEB-067, WEB-069 · Independent shipping projects | [layoutOnlyColdStart and currentCombinedReplay](../../checks/WEB-067/browser.cjs) run the Blazor-only and combined consumers. [Graph checks](../../checks/WEB-067/dependencies.cjs) verify all four consumers' direct and transitive dependencies, resolved source paths, DLL content and static assets. |

The initial checks reproduced all six defects. Two fixture details were corrected during verification. The popup test keeps the click target inside the viewport and confirms a click after reopening. The ID check counts business editors separately from hidden framework inputs.

| Distinct checks | Passed |
|---|---:|
| Core | 88 |
| Native and Radzen contracts | 13 |
| Current form | 31 |
| Reference application | 28 |
| WEB-067 consumers and comparisons | 9 |
| EXP-003 through EXP-006 | 477 |
| EXP-007, including projected variants | 1,246 |
| EXP-008 through EXP-016 | 641 |
| Historical integration contracts | 42 |
| **Total** | **2,575** |

Passed: 2575, Failed: 0, Skipped: 0

The suite adds 13 cases to the [initial migration](#initial-migration) across Core, the form, the application and WEB-067. Each configured case counts once. Development and published builds both passed all 28 application cases. Historical workflow results remain separate from direct verification of the current lifecycle.

The original matrix run timed out switching to Radzen on the EXP-007 b host. The same check passed on a fresh host. The switch is outside the disabled fieldset, so [the business check](../../checks/EXP-004/business.cjs) now waits for an enabled carrier before switching. During parallel verification Chrome reported `ERR_NO_BUFFER_SPACE` for the native order on the virtual host. The affected cases passed after the parallel run ended. Both orders passed across all eight hosts with the original assertions and timeouts.

All 46 Release projects built with zero warnings and errors. The Core DLL matched across all outputs. All six packaged DLLs matched the published application. All five browser modules matched across source, packages and published files. The dependency, compiler rejection and package checks passed. Both numeric publish modes and all six trimming variants met expectations. Current direct forwarding produced no trimming warnings. The five historical variants retain their [documented outcomes](experiments/EXP-017-trimming.md#diagnostics). AOT was excluded.

Outside the count, the run reproduced 17 known control behaviors and collected 72 [EXP-019 observations](experiments/EXP-019-editor-identity.md). The EXP-007 comparisons, dense layout checks and EXP-011 timings completed separately. The measurements do not establish a performance improvement. See [reproduction](#reproduction) for the commands.

### Initial migration

| Requirement | Evidence |
|---|---|
| Preview permission, state, isolation and recovery | [Form cases](../../checks/Reference/lifecycle.cjs) include `refuseEveryPath`, `validationIsNotPermission`, `acquireRace-last`, `lostEntryReply` and `releaseRecovery`. |
| Explicit delivery and replacement | `consumerAppliesExplicitly`, `explicitRetry-save-layout`, `explicitRetry-cancel-layout` and `structurePresentation-replaceDelivery` check no replay, presentation and a replaced target. |
| Application-owned callbacks | `harmlessCallbackDoesNotBlock`, `hostLookup-during`, `hostLookup-after` and `hostLookup-replacement` cover unrelated work and obsolete results. |
| Thin adapters and independent consumers | [ForwardingChecks.RunAsync](../../checks/Sivas.Personalization.Native.Checks/ForwardingChecks.cs) checks identity, payload, pending and overlapping tasks and errors. [WEB-067](../../checks/WEB-067/browser.cjs) covers `parameterParity`, `popupModes` and `standaloneSession`. |
| Reference workflow | [Screen cases](../../checks/Reference/browser.cjs) include `inputDuringAcquisition`, `checklistIsolation`, `shipmentDelivery`, `shipmentDuringSave`, `calendarPreview` and `calendarDelivery`. |

`structurePresentation-replaceDelivery` first reproduced a refused layout reaching the replacement record. Acceptance now follows presentation to the original screen. This exposed `shipmentDelivery` targeting the outgoing record after Discard. Rendering the replacement edit context first fixed the application.

| Distinct checks | Passed |
|---|---:|
| Core | 87 |
| Native and Radzen contracts | 13 |
| Current form | 25 |
| Current reference application | 24 |
| WEB-067 consumers | 7 |
| EXP-003 through EXP-006 | 477 |
| EXP-007, including projected variants | 1,246 |
| EXP-008 through EXP-016 | 641 |
| Historical integration contracts | 42 |
| **Total** | **2,562** |

Passed: 2562, Failed: 0, Skipped: 0

Each configured case counts once. The reference cases passed in development and again after publishing. The historical EXP-015 `standalone-assets` check observed an empty adapter list during the full run and passed unchanged on a fresh host. It now waits for the independent module before checking the exact asset list. All three affected asset cases passed again.

The Release build completed with zero warnings and errors. All 44 outputs used the same Core DLL. All six packages matched the published libraries. Compiler rejection, package and dependency checks passed. Both numeric publish modes passed. Direct forwarding passed trimming without warnings. The five earlier trimming variants retained their [historical diagnostics](experiments/EXP-017-trimming.md#diagnostics). AOT was excluded.

Outside the count, the run reproduced 17 known control behaviors and collected 72 [EXP-019 observations](experiments/EXP-019-editor-identity.md). The EXP-007 comparisons, dense layouts and EXP-011 timings completed. These measurements do not establish a performance improvement.

### Reproduction

Use the [Release build, package, publish and experiment procedure](mvp-01-closeout.md#reproduction) and the [browser prerequisites](../../README.md#run-exp-003). Run the [six shipping consumers and two historical comparisons](../../README.md#web-067-architecture-checks). Include [EXP-017](../../README.md#run-exp-017), [EXP-018](../../README.md#run-exp-018) and [EXP-019](../../README.md#run-exp-019). Start the [form and historical hosts](../../README.md#form-contract-checks) and [reference host](../../README.md#run-the-reference-application) at their documented loopback addresses. Run the application checks again against the published host.

```powershell
node checks/Reference/lifecycle.cjs
node checks/Reference/contracts.cjs
node checks/Reference/browser.cjs
```
