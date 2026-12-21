# EXP-013 · Unified popup protection

**18 December 2026** · [Plan](../proposals/EXP-013-unified-popups.md) · [Run instructions](../../../README.md#run-exp-013) · [Acceptance](../live-configurator-acceptance.md#unified-popup-protection) · [Q-022](../open-questions.md#application-integration)

## Decision

**One Layer 4 guard per form covered all three workflows** for the trial DatePicker and filterable DropDown. Business operations, incoming delivery and live personalization already lock the same business fieldset. The application can protect the corresponding detached panels without knowing which workflow acquired the lock.

Use the guard outside the configurator's lifetime. Keep direct delivery for screens that accept an incoming change as soon as the existing form checks allow it. Use [application readiness](../scope-and-architecture.md#incoming-layout-readiness) when the application wants the popup to remain open and the layout to wait for a successful business transition. The two policies have different user experiences.

**Keep the shipped WEB-073 calendar safeguard for now.** These hosts opt in and use thin trial controls. Existing consumers without the guard would lose protection. The next design question is whether to offer the generic lock and ownership code as an independent optional Layer 2 add-on. Keep the decision about unfinished input, such as a filter, in Layer 4. Specify who owns each panel before allowing any transition from the shipped adapter.

## What was compared

| Variant | Dependencies and lifetime | Observed behavior |
|---|---|---|
| A · [Standalone](../../../experiments/EXP-013/EXP-013.csproj) | Blazor, Core and the vendor runtime | Business operations and direct incoming layouts worked without the configurator or the Radzen integration library |
| B · [Configured](../../../experiments/EXP-013.Configured/EXP-013.Configured.csproj) | Adds the stock optional configurator | The same guard blocked business input during preview. The layout tools remained usable. Save exported the local layout once, even with an incoming change queued |
| C · [Dynamic](../../../experiments/EXP-013.Configured/Components/Home.razor) | Mount and withdraw the stock configurator on the same form | Withdrawal cancelled unsaved layout changes. Toggling during Save preserved protection. Repeated toggles and record replacement retained a single connection |

The EXP-008 calendar and EXP-012 business comparison remain the regression baselines. Both new hosts reuse the EXP-009 popup controls and EXP-011 text field. No additional Layer 3 JS, configurator-specific popup module or changes to the reusable projects were needed.

## How it works

The [shipment](../../../experiments/EXP-013/Components/GuardedOrder.razor) wraps `SivasForm` in [PopupGuard](../../../experiments/EXP-013/Components/PopupGuard.razor). The wrapper supplies readiness to the form's existing busy check. A failed connection leaves the form disabled with a visible retry action. One [application module](../../../experiments/EXP-013/wwwroot/popupGuard.js) associates triggers with their external panels through ARIA relationships and observed movement. It rejects duplicate registration for the same fieldset.

The guard checks the fieldset's inert or disabled state synchronously during event capture. This covers the first activation before mutation observers run. It also watches for panels attached later, requests dismissal through Escape and respects ownership of pre-existing inert states. It releases listeners and observers on removal. It never acquires the framework lock, writes a layout or calls a vendor API.

The [optional delivery policy](../../../experiments/EXP-013/Components/GuardedOrder.Delivery.cs) is a separate application decision. The direct option passes no `ILayoutReadiness` instance. A clean form can move a field even with an open, idle popup. The guard dismisses the popup. Uncommitted text, invalid dates and pending editor changes still block delivery. The boundary option defers until Save, Discard or navigation. A later snapshot supersedes an earlier pending one.

## Findings from the transition tests

- **Closing panels outlive the lock.** The list was still visible after Save and an incoming layout completed. A click changed the draft to South while the saved carrier remained North. The guard now retains protection on a visible panel whose trigger reports it collapsed. Other fields unlock normally. The panel is released when hidden.
- **A retired cell is different from a live activation.** Moving the date field can detach the old calendar. The checks exercise a connected replacement where one exists and verify visible and model values after release. Clicking an orphaned test node cannot establish whether the application received input.
- **Preview and delivery have different lifetimes.** A duplicated incoming snapshot once left the application waiting for a reservation that would never occur. A dirty-entry Save could also leave the tools inert. The boundary policy now accounts for an already accepted snapshot and lets a pending configurator request finish before offering another business boundary.
- **Filter text belongs to the editor instance.** Moving the DropDown itself recreated its search field and erased a focused search. The application now marks a focused, nonempty linked search as unsettled. It leaves the text in the browser. A programmatic Save is refused, an incoming update waits, and configurator entry offers the existing record decision. Keeping the edit preserves the search. Clearing or leaving the search ends that veto. This policy does not promise to restore an abandoned search after a component is recreated.

## Cost and scope

The [dependency and asset check](../../../checks/EXP-013/dependencies.cjs) verified the Release graphs and compared each served module to the source file. The configured host initially returned an empty linked asset. It now serves the linked file from its build output, and a failed connection leaves the form unavailable until retry.

The wrapper has 56 nonblank Razor and C# lines. The shared browser module has 142 nonblank lines, 6,844 bytes or 2,214 gzip. This excludes the application form, linked trial controls, existing date rule, vendor runtime and optional delivery policy. Each shipment integrates one wrapper, a busy predicate and a search notice inside its business region. The configurator needs no extra registration.

The panel must be identifiable through a suitable trigger, ARIA relationship and ownership evidence. The test controls expose separate detached panels. Unlinked overlays, shared panel containers, nested dialogs, other vendors, real remote operations, circuit recovery and production SIVAS workflows remain unverified. Duplicate registration detection covers the same module and fieldset. It cannot discover an unrelated implementation that also guards the panel. Do not combine these trial editors with a second guard and assume ownership has been negotiated.

## Verification

The [browser checks](../../../checks/EXP-013/browser.cjs) exercise real Radzen controls with test-only browser interception. The closing-panel fixture makes the interval after unlock deterministic. The suite also compares draft and saved values, visible selections, callbacks, layout exports and business writes.

| Requirement | Representative evidence |
|---|---|
| Protect business, incoming and live operations | `standalone-list-business-acquire`, `configured-date-incoming-release`, `configured-list-preview-acquire` |
| Survive transitions and late panels | `closing-panel`, `late-list`, `toggle-during-save-list`, `toggle-open-date` |
| Keep policy optional and preserve unfinished input | `standalone-incoming-filter`, `configured-preview-filter`, `dynamic-typing`, `configured-dirty-entry`, `standalone-repeat` |
| Keep one owner and recover independently | `one-guard-across-toggles`, `configured-duplicate-owner`, `standalone-startup`, `configured-pair`, `configured-teardown` |

### Full regression

.NET SDK 10.0.400, Interactive Server and local Chrome 158.0.8127.91. All 66 Core checks passed without skips. The Release build completed with zero warnings and errors. The dependency, architecture, API metadata, footprint and invalid-width compiler checks passed. Locally packed Core, Blazor and Radzen assemblies matched the binaries used for verification.

| Browser acceptance cases | Passed |
|---|---:|
| EXP-003, 004, 005 and 006 | 475 |
| EXP-007 baseline, variants, isolation and keyboard checks | 616 |
| EXP-008 and the architecture suite | 42 + 7 |
| EXP-009, 010, 011 and 012 | 35 + 18 + 54 + 69 |
| EXP-013 | 101 |
| **Total** | **1,417** |

Count each case once per target. The EXP-004 Radzen `ResizeCycles` case reported a browser console error during the parallel run. It passed in isolation with unchanged binaries and assertions. No specific cause was established. Two new preview-filter checks initially expected the generic blocked message. This form supplies business callbacks and presents a record decision. Both checks passed after verifying that prompt, preserving the search and retrying.

The 17 earlier diagnostic reproductions, 18 interaction comparison runs and 24 delivery timing observations completed separately.
