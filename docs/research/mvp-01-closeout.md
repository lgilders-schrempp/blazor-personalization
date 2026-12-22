# MVP 01 closeout

This report preserves the original workflow and its audit evidence. For the shipping API, reference screens and new verification, see the [Layer 2 lifecycle migration](lifecycle-migration.md).

**21 December 2026 · All four layers closed for the agreed [scope](sivas-web-requirements.md).**

The [reference application](../../README.md#run-the-reference-application) is the default working example. Its [project](../../samples/Sivas.Personalization.Reference/Sivas.Personalization.Reference.csproj) consumes the public libraries directly. The numbered hosts stay separate so their checks can still detect accidental dependencies, including a configurator or popup guard being required where it should be optional.

## Application verification

The [original 13 browser cases](../../checks/Reference/browser.cjs) cover the [reference application acceptance criteria](acceptance-criteria.md#four-layer-reference-application). They passed against both the development host and the published application running in Production mode on loopback. Each case counts once.

| Requirement | Evidence |
|---|---|
| Protect edits during navigation and adapter changes | `dirtyNavigation` rejects an invalid save, keeps edits on request, commits a correction and discards a later draft. |
| Keep layout identity independent of the editor | `adapterReplay` cancels a preview, saves a width, reopens it with native editors, edits the date width and verifies both changes with Radzen. |
| Transfer authorized layout JSON | `layoutTransfer` rejects an unsupported version, previews valid JSON, verifies the download and cancels a reset. |
| Isolate screens and session state | `checklistIsolation` saves a checked item and moves an inspection note. The order retains its own layout. A reload restores sample defaults. |
| Deliver layouts without the configurator | `shipmentDelivery` verifies that a pending change waits through editing, applies after Save or Discard and survives a round trip to another screen. |
| Protect external editors | `calendarLock` submits while the calendar is open, checks that the panel is inert or dismissed during the lock and selects a date after release. |
| Confirm shipment navigation with queued updates | `shipmentNavigation` covers Stay, Save, Discard and superseding an earlier delivery. |
| Keep inputs usable at minimum width | `receivingMinimum` rejects 1%, saves 40% and measures input geometry in both the original and new group after replay at 1280 and 390 CSS pixels. |
| Protect form state and keyboard access | `retainedBrowserInput` and `decisionFocus` verify status, focus and tab order after business decisions. |
| Keep the order date usable | `dateMinimum` measures both adapters. `calendarOwnership` preserves an application-owned restriction. |
| Explain a browser-only edit | `browserDirtyStatus` retypes the original value and checks the footer during and after a decision. |

The [application workflow](../../samples/Sivas.Personalization.Reference/Components/Workspace.razor.cs) uses a separate draft, saved record and preference scope for each screen. Only one draft is active. The order and checklist use the optional editor. The shipment receives versioned preferences through `ReceiveAsync`. One popup guard surrounds the workspace. The sample uses the controls’ own parsing and applies required-field validation in Layer 4.

## Audit follow-up

The [application checks](../../checks/Reference/browser.cjs) exercise real navigation and layout replay. The [form contract checks](../../README.md#form-contract-checks) use a separate host to pause callbacks and drop browser replies. These are permanent regressions alongside the [Core checks](../../checks/Sivas.Personalization.Core.Checks/) and [popup checks](../../checks/EXP-014/browser.cjs).

| Finding | Resolution | Evidence |
|---|---|---|
| H1 · Deferred layout lost on navigation | Resume the verified session under the original lock before Layer 4 captures the departing preferences. The latest eligible delivery wins. | `shipmentNavigation` |
| H2 · Pending Radzen events bypassed readiness | Both adapter libraries use the same Layer 2 event forwarding helper. Track typed vendor callbacks, HTML events and DatePicker input attributes until their tasks finish. | `typedKey`, `contextMenu`, `datePointer`, `binding` |
| M1 · Standalone restrictions | Use one merge of flat settings and presets before applying inherited constraints. | `standaloneRestrictions` |
| M2 · Overlapping inputs | Declare a 40% application minimum for Receiving and Shipment. Keep numeric validation in Core unchanged. The renderer uses the permitted percentage. Layer 4 must choose a minimum that accommodates the control in its narrowest supported container. | `receivingMinimum` |
| M3 · Repeated inspection | Defer options until read. Share projections and positions per publication. Reuse serialized destinations and inspect order reservations within the affected group. | `SharedInspectionParity`, `LargeFormInspection` |
| M4 · Interrupted browser calls | Retry the interrupted browser operation on a retained form. Preserve the draft, original lock and confirmation. Reclaim a popup observer only for its original owner. | `recover-watch`, `recover-read`, `recover-connect`, `recover-tryLock`, `recover-confirmed`, `recover-release`, `connect-recovery` |
| M5 · Reset superseded a save | Disable Reset and reject an already dispatched request while Save awaits presentation. | `resetDuringSave` |
| M6 · Hidden elements remained selectable | Suppress hidden group headings and vendor targets. Retain the logical position and clear stale selection. | `hiddenTargets` |
| L1 · Misleading footer | Show the pending decision or last record outcome. | `browserDirtyStatus` |
| L2 · Ineffective orders survived export | Preserve source requests in memory. [Export](proposals/personalization-v1.md#exporting-orders) drops denied, unreachable and losing requests, retaining necessary reservations. | `ExportEffectiveOrders`, `RetainNecessarySlotReservation` |

Recovery tests execute JavaScript and withhold the reply on a live circuit. The fixture uses a two-second interop timeout. Retry must finish the operation without repeating a business save. The popup test separately drops a successful attachment result. Physical network loss, circuit expiration and server restarts remain outside this evidence.

## Second audit

All twelve findings have permanent regression coverage. The [form contracts](../../checks/Reference/contracts.cjs) use a real form unmount, a short interop timeout and a 400-field page. The [reference checks](../../checks/Reference/browser.cjs) exercise the ordinary application. Neither fixture adds an application dependency.

| Finding | Resolution | Evidence |
|---|---|---|
| F1 · Navigation with a readiness policy | Clean and confirmed departures share one check. Reserve and settle the latest queued layout before invoking navigation. On refusal retain the form, explain the delay and wait for a fresh navigation request. | `departure-save-record`, `departure-discard`, `departure-stay`, `departure-veto` |
| F2 · Unavailable browser modules | Retry failed imports with a new URL. Isolate the optional selection tools so Cancel still works. Reuse an existing connection if its acknowledgement was lost. | `import-SivasScreen`, `import-SivasPersonalization`, `overlay-cancel`, `overlay-import`, `overlay-connect` |
| F3 · Default move refused | Use the offered position when a previously out-of-range order becomes active. Verify the same sibling order after explicit and automatic moves and JSON replay. | [`AutomaticArrivalWithDormantOrder`](../../checks/Sivas.Personalization.Core.Checks/EditChecks.cs) |
| F4 · Unreadable Delivery date | Require 40% in both order declarations and allow the field to wrap on narrow screens. Measure the input and its content from 320 to 1440 CSS pixels. | `dateMinimum` |
| F5 · Calendar restriction lost | Release only the fallback's own inert restriction. Preserve application ownership through Save and Cancel. | `calendarOwnership`, `calendarLock` |
| F6 · Missing switch reply | Expose unknown ownership through `StateKnown`. Reassert the desired state in the browser, including when it matches the last confirmed state. | [`lost-switch-false`, `lost-switch-true`](../../checks/EXP-014/browser.cjs) |
| F7 · Keyboard focus lost | Return to the editor on Keep editing. Prefer invalid input after failed Save and verify the next Tab. | `decisionFocus` |
| F8 · Repeated form IDs | Scope generated DOM IDs for additional forms at attachment. Keep layout keys stable. Exercise both labels and command sets across an accepted resize. | `twoDefaultForms` |
| F9 · Inspection after moves | Share projections for equivalent arrivals while preserving individual constraints. Verify against individual inspection. | `SharedInspectionParity`, `LargeFormInspection` |
| F10 · Dense reorder and repeated data | Reuse the resolver's slot calculations within affected groups. Share position arrays and destination metadata across gesture handles. | `DenseReorderBudget`, `sharedMovementTable` |
| F11 · New revision matched the entry layout | Queue the newest revision during preview even if its contents match the accepted layout. Preserve the local write on Save and apply the queued layout after either exit. | [`matching-save`, `matching-cancel`](../../checks/EXP-006/audit.cjs) |
| F12 · Uncommitted draft looked clean | Use retained browser input alongside application state to show unsaved changes after Keep editing. Clear the status after confirmation. | `retainedBrowserInput`, `browserDirtyStatus` |

### Allocation and browser data

Release measurements for 400 fields used allocated bytes on the calling thread after initial resolution. Each checked operation has a 12 MiB ceiling. Figures exclude transport and rendering.

| Operation | Audit baseline | After second audit |
|---|---:|---:|
| Inspect 20 groups with no moves | 2,530 KiB | 2,527 KiB |
| Inspect with one move from each group | 43,626 KiB | 2,674 KiB |
| Inspect with every field moved | 43,605 KiB | 4,093 KiB |
| Move the last field to first in one reverse-ordered group | 53,473 KiB | 918 KiB |

The browser check validates each of 400 handles and all 19 destinations per handle, limits the shared movement data and indices to 120,000 characters, then reorders and saves. This limit excludes other HTML. Repeated slot trials can still take quadratic time. The allocation ceiling gives no end-to-end latency guarantee.

The permanent popup checks throw after a successful browser switch. A separate local probe of the published binaries also withheld actual replies for two seconds. Reassertion restored browser ownership in both directions.

## Third audit

The four findings are covered by [form contracts](../../checks/Reference/contracts.cjs) and [Core checks](../../checks/Sivas.Personalization.Core.Checks/EditChecks.cs). These exercise the public libraries through independent hosts. The reference screens keep their existing markup and business callbacks.

| Finding | Resolution | Permanent checks |
|---|---|---|
| High · Leaving through `TryChangeAsync` could lose the newest queued layout | Use one [transition policy](scope-and-architecture.md#form-transition-policy) and one departure path. Both departure methods settle an eligible revision before calling the application. A veto retains the form and requires a fresh departure request. | `tryDepartureVeto`, `previewTransitionPolicy`, `rebindRetainsDelivery`, existing `departure-veto` |
| High · A prepended form could redirect labels to another record | Preserve [ID ownership](../../src/Sivas.Personalization.Blazor/SivasPersonalization.razor.js) for the mounted form regardless of document order. Scope additional forms independently and release ownership on detach. | `prependAndRemount`, existing `twoDefaultForms` |
| Medium · An advertised move could fail and leave the wrong group selected | [Project the insertion](../../src/Sivas.Personalization.Core/LayoutEditor.cs) with the same protected sibling ordering as placement. Disable impossible targets, explain refusals and restore the [panel selection](../../src/Sivas.Personalization.Configurator/PropertyPanel.razor) on rejection. | `ProtectedArrivalWithDormantOrder`, `AdvertisedMoveReplay`, `protectedArrival` |
| Medium · Dense export and reset allocated fresh slot arrays for each candidate | Reuse [per-group slot buffers](../../src/Sivas.Personalization.Core/LayoutResolver.cs) within an operation and cache the [screen export](../../src/Sivas.Personalization.Blazor/SivasScreen.razor.cs) until the next resolution. | `DenseExportAndResetBudget`, existing `DenseReorderBudget` |

### Transition choices

During regression, the stricter departure rule blocked three EXP-011 Next actions. Each keeps the form and preference scope mounted. Use `TryRebindRecordAsync` for that case. It retains queued revisions and requires a clean record outside preview. `business-next`, `interaction-next` and `explicit-next` check automatic and manual delivery. For changes to declarations within the same record, use `TryUpdateStructureAsync`, which can reuse a preview lock. Use `RequestChangeAsync` or `TryChangeAsync` whenever the owner might unmount or the preference scope might change.

### Move replay and allocations

With seed 4242, the audit generated 1,000 two-group screens of two to six fields. Twelve of 14,431 offered moves failed. The permanent check now verifies 14,419 offers, each of which applies at the advertised slot and reproduces the resulting item order on export and reload.

Warmed Release calls measured cumulative allocations on the calling thread. Explicit default positions reproduce the audit baseline. The reverse-order case also checks that necessary positions survive export.

| Fields | Audit default export / reset | Default export / reset | Reverse export / reset |
|---:|---:|---:|---:|
| 400 | 19.92 / 21.21 MiB | 204 / 334 KiB | 408 / 334 KiB |
| 1,000 | 123.61 / 131.44 MiB | 549 / 946 KiB | 1,174 / 946 KiB |

The 12 MiB ceiling applies to each operation separately. The 400-field dense reorder measured 943 KiB in this run. Repeated slot trials can still take quadratic CPU time. Server concurrency, rendering and end-to-end latency remain unmeasured.

## Fourth audit

The [acceptance checks](acceptance-criteria.md#fourth-audit) extend the existing MVP. The reference screens retain their original declarations and callbacks. The [form owner](../../src/Sivas.Personalization.Blazor/SivasPersonalization.razor.cs) now retires a single pending decision with its prompt, resolver and edit baseline. The [form contracts](../../checks/Reference/contracts.cjs) still exercise all three workflows. The six [additional reference cases](../../checks/Reference/browser.cjs) use real components with faults confined to the browser page. The [Core checks](../../checks/Sivas.Personalization.Core.Checks/EditChecks.cs) use the public inspection, editing and replay APIs.

| Finding | Outcome and regression |
|---|---|
| 1 · Focus failure | `focusFailure` makes focus throw once on entry and once on exit. Cancel, a subsequent layout Save and navigation remain available. |
| 2 · Stale placement | `StaleDestinationReplay` rejects the impossible protected insertion, explains the restriction and enables it after the obsolete request is reset. It checks 12,632 generated offers including obsolete destinations. `AdvertisedMoveReplay` keeps the original 14,419 offers. Both verify position and exported replay. |
| 3 · Initial startup | `ownerStartup` delays the form module before any editor attachment. Both JSON preview and requested departure explain the refusal and require a fresh request. |
| 4 · Lost replies | `gestureRecovery` interrupts Begin, End and Cancel both before dispatch and after handling. A second interruption during Retry preserves recovery. A completed edit occurs once and prior edits survive. |
| 5 · Popup dismissal | `animatedPopup` uses a linked dialog that remains protected during CSS dismissal. The guard releases the hidden panel and permits switching without another attribute change. This covers the generic popup contract independently of the Radzen calendar. |
| 6 · Many sections | `SectionInspectionBudget` checks 400 fields across 80 and 100 sections. Each field lists its local group only. A direct cross-section move is rejected. |
| 7 · Keyboard bursts | `keyboardBurst` holds the first submission while nine more keystrokes arrive. It also checks limits, direction changes and Escape with another pending edit. |
| 8 · Display names | `displayNames` checks native, Radzen and checkbox labels, group titles and stable exported keys. `protectedArrival` checks the fallback for an unlabeled fragment. |

On the original implementation the stale insertion was offered and the 80-section check allocated 17,399 KiB. Both new Core checks failed. The complete Release run after correction measured 588 KiB for 80 sections and 630 KiB for 100. The original one-section, 20-group case used 2,556 KiB. These are allocations on the calling thread, subject to the 12 MiB ceiling. They do not predict server latency.

## Full regression

### Fourth audit verification

The 39-project Release build completed with zero warnings and errors. All projects used the same Core DLL. The six packed libraries matched the published application, with no experiment assembly. Comparing the exported types and declared public member signatures in the previous and current six libraries found no difference across 1,248 entries. The reference screens required no changes.

| Scope | Passed |
|---|---:|
| Core, including generated placement and allocation checks | 83 |
| Native and Radzen adapter contracts | 13 |
| EXP-003 through EXP-006 | 477 |
| EXP-007, including the three original and three projected drivers | 1,246 |
| EXP-008 through EXP-016 and WEB-067 | 648 |
| Reference application | 19 |
| Form contracts | 42 |
| **Total** | **2,528** |

Passed: 2528, Failed: 0, Skipped: 0

Each host and scenario counts once. The 19 application cases passed on development and published hosts. The counts include successful retries. Eight cases initially failed during overlapping browser runs. The following cases passed on fresh hosts with the original assertions and timeouts.

| Initial symptom | Cases |
|---|---|
| Browser console error | EXP-007 virtual Native `FixtureGuard`, WEB-067 `standaloneVeto` |
| Timed out waiting for the Radzen editor | EXP-007 native Radzen `Registration`, EXP-007 virtual Radzen order |
| Unexpected focus | EXP-007 A Native `ReorderKeyboardReplay` |
| Timed out opening or selecting a popup | EXP-015 `standalone-date-business-acquire`, EXP-013 `standalone-list-incoming-release` |
| Timed out waiting for the next screen | Development reference `dirtyNavigation` |

The EXP-013 list case also timed out on a first retry during the parallel run. It passed after those hosts exited. The cause remains unconfirmed. The [reproduction commands](#reproduction) can use separate ports and sequential runs to isolate failures.

Both negative compilation checks, dependency checks, package checks, both numeric reflection modes and all five callback publish variants passed with their expected outcomes. Native trimming still reports IL2060 and IL2091. AOT was excluded. The 17 historical control reproductions, 24 layout delivery observations and EXP-007 measurements completed separately. The latter covered 18 original comparison rounds, 32 projected rounds and 32 large-form rounds.


### Combined verification

**21 December 2026 · [EXP-007 closed](experiments/EXP-007-interaction-libraries.md#closure) and [form lifecycle changes integrated](acceptance-criteria.md#form-lifecycle-responsibility).** The original checkout retains the existing configurator. All six interaction drivers remain available in the experiment host. The standard, custom and block-only paths use the same guarded transition policy.

| Scope | Passed |
|---|---:|
| [Core](../../README.md#run-the-core-checks), including projected edge and arrival replay | 81 |
| Native and Radzen adapter contracts | 13 |
| EXP-003 through EXP-006 | 477 |
| [EXP-007](../../README.md#run-exp-007), six drivers × 202 cases, two sets of ten isolation and keyboard checks, and 14 placement cases | 1,246 |
| EXP-008 through EXP-016 and WEB-067 | 648 |
| [Reference application](../../README.md#run-the-reference-application) | 13 |
| [Form contracts](../../README.md#form-contract-checks), including 13 lifecycle cases | 42 |
| **Total** | **2,520** |

Passed: 2520, Failed: 0, Skipped: 0

Each of the 2,426 browser cases counts once per intended host and editor path. The 13 reference scenarios passed in both development and published output. The lifecycle additions exercise delayed or failed editor attachment, actual edits during attachment, pending callbacks and dirty departure. The [placement checks](../../checks/EXP-007/placement.cjs) verify identical Layer 1 choices, automatic and protected arrivals, overlap, final release and reconnect. Disabling either library’s detector prevented placement.

Five cases failed in the first parallel run. Chrome reported `ERR_NO_BUFFER_SPACE` for EXP-005 `revokeConfirmation` and EXP-016 `configured-date-validation`. EXP-012 `protect-list-submit` and EXP-015 `dynamic-date-preview-release` and `no-button-local` timed out during popup interaction. All four affected scripts passed in full on fresh hosts run sequentially with unchanged assertions and timeouts. The cause of the popup timeouts remains unconfirmed.

The 39-project Release build produced no warnings or errors. All outputs had the same Core DLL. The published application matched the six tested packages and included no experiment assembly. Both invalid-width compiler checks, dependency checks, both numeric reflection modes and all five callback publish variants passed. Native trimming still reports IL2060 and IL2091. AOT was excluded.

The [reproduction steps](#reproduction) also cover 17 historical control reproductions and 24 layout delivery observations. The [EXP-007 commands](../../README.md#run-exp-007) ran separately for 18 original comparison rounds, 32 projected comparison rounds and 32 large-form rounds. Controls, measurements and retries are excluded from the acceptance total.

### Third audit baseline

.NET SDK 10.0.400, Interactive Server and Chrome 158. The final Release build covered 39 projects with zero warnings and zero errors. All 39 outputs contained the same Core DLL. The published app contained all six verified library binaries and no experiment assembly.

| Suite | Passed | Failed | Skipped |
|---|---:|---:|---:|
| [Core](../../README.md#run-the-core-checks) | 79 | 0 | 0 |
| [Native](../../README.md#run-exp-016) and [Radzen](../../README.md#web-067-architecture-checks) adapter contracts | 13 | 0 | 0 |
| [EXP-003 through EXP-006](../../README.md#separation-checks) | 477 | 0 | 0 |
| [EXP-007 variants and isolation](../../README.md#run-exp-007) | 616 | 0 | 0 |
| [EXP-008](../../README.md#run-exp-008) and [WEB-067](../../README.md#web-067-architecture-checks) | 49 | 0 | 0 |
| [EXP-009](../../README.md#run-exp-009) through [EXP-012](../../README.md#run-exp-012) | 176 | 0 | 0 |
| [EXP-013](../../README.md#run-exp-013) through [EXP-015](../../README.md#run-exp-015) | 351 | 0 | 0 |
| [EXP-016](../../README.md#run-exp-016) browser | 72 | 0 | 0 |
| [Reference application](../../README.md#run-the-reference-application) | 13 | 0 | 0 |
| [Form contracts](../../README.md#form-contract-checks) | 29 | 0 | 0 |
| **Total** | **1,875** | **0** | **0** |

Passed: 1875, Failed: 0, Skipped: 0

The total includes 1,783 browser cases. Development and published runs of the same reference case count once, as do retries. The first implementation blocked retained-record navigation in EXP-011. The unchanged Next checks passed after the transition policy distinguished record replacement from departure.

During parallel verification, some browser cases timed out. On the final build these were `dateMinimum` in the development reference app, the Radzen order switch in EXP-007 variant B and `standalone-date-incoming-acquire` in EXP-015. All three scripts passed in full on fresh hosts when run sequentially with the original assertions and timeouts. Earlier runs also timed out in `adapterReplay`, `checklistIsolation`, `browserDirtyStatus`, `standalone-teardown` and variant A's `FractionalResize`. Those scripts also passed on rerun. The cause of the intermittent timeouts remains unconfirmed.

Additional checks passed for dependency graphs, asset isolation, both typed-width compiler rejections, interaction footprint and package contents. The 17 historical control reproductions, 18 interaction comparison rounds and 24 layout delivery timing observations completed separately. The [Core publish checks](experiments/EXP-018-reflection-free-numbers.md) passed with reflection enabled and disabled. All five [callback publish variants](experiments/EXP-017-trimming.md) matched their expected outcomes. Native trimming still reports IL2060 and IL2091. AOT was excluded.

## Reproduction

Use the repository root, the existing local package cache and the [browser prerequisites](../../README.md#run-exp-003). Build the complete solution before the compiler checks. Run the existing browser commands linked in the table against their own hosts, including each EXP-007 variant and all optional dependency combinations. Use a fresh loopback port per host and the corresponding URL variables. Run the timing and interaction measurements separately.

```powershell
dotnet restore Sivas.Personalization.slnx --source "$env:USERPROFILE\.nuget\packages" -p:NuGetAudit=false
dotnet build Sivas.Personalization.slnx -c Release --no-restore --nologo -v:q
foreach ($library in 'Core', 'Native', 'Radzen') {
    $app = "Sivas.Personalization.$library.Checks"
    & "./checks/$app/bin/Release/net10.0/$app.exe"
}
node checks/WEB-067/typed-layout.cjs
node checks/EXP-016/typed-layout.cjs
node checks/EXP-018/publish.cjs
node checks/EXP-017/publish.cjs
$packages = "$PWD/bin/MvpCloseoutPackages"
foreach ($library in 'Core', 'Blazor', 'Configurator', 'Radzen', 'Native', 'PopupGuard') {
    dotnet pack "src/Sivas.Personalization.$library" -c Release --no-build --no-restore -o $packages
}
./checks/EXP-015/packages.ps1 -Directory $packages
./checks/EXP-016/package.ps1 -Directory $packages
dotnet publish samples/Sivas.Personalization.Reference -c Release --no-build --no-restore -o "$PWD/obj/Closeout/published"
```

For the published check, start the app from its output directory on Windows. Run `node checks/Reference/browser.cjs` in a second terminal at the repository root.

```powershell
Set-Location obj/Closeout/published
./Sivas.Personalization.Reference.exe --environment Production --urls http://127.0.0.1:5340
```

## Boundary of the result

This is an in-memory reference implementation. The write delay simulates an asynchronous operation. Production SIVAS workflows, durable per-user storage, remote lookups, other component types and deployment modes need their own acceptance criteria. The [next planning cycle](project-state.md#planning-cycle) starts with a concrete requirement.
