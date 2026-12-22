# EXP-015 · DatePicker popup ownership

[Plan](../proposals/EXP-015-datepicker-delegation.md) · [Run instructions](../../../README.md#run-exp-015) · [Ownership contract](../scope-and-architecture.md#delegating-an-external-panel) · [Acceptance](../live-configurator-acceptance.md#datepicker-delegation)

## Result

The shipped `SivasDatePicker` can delegate protection of a linked external calendar during a business lock. With PopupGuard absent or switched off, the existing Radzen module continues to protect the calendar. No new editor parameters, registrations, JS files or references between optional libraries are required. The same form works with or without the configurator.

**Recommendation.** Keep delegation for applications that already use PopupGuard or need it for other external panels. A screen that needs only the shipped DatePicker can keep its existing setup. Retain the [WEB-073 exception](EXP-008-radzen-integration.md#external-calendar-exception). Delegation prevents two competing owners, but the vendor script remains necessary and total code size grew.

## What was compared

| Variant | Evidence |
|---|---|
| A · Before changes | Ran the 14 EXP-008 popup and 10 readiness cases against the original adapter before editing it. The same checks passed after the change. |
| B · Delegated | With an eligible calendar, Layer 2 set `inert`, intercepted the synthetic click and keydown and sent one Escape. This worked with and without the configurator. |
| C · Standalone | The adapter handled the same events in the absence of the package. Both controls returned HTTP 404 for the guard module. No browser request for it occurred in either host. |
| D · Dynamic | With the same mounted input, the owner changed from the guard to the adapter and back. Open, locked or closing panels prevented a switch. |
| E · Mixed | Two shipments on the same page used different owners. Each calendar remained usable after release. |

The four consumers link the [EXP-014 shipment](../../../experiments/EXP-014.Shared/GuardedOrder.razor). A [test component](../../../experiments/EXP-015.Shared/TrialDate.razor) supplies the shipped adapter in place of the earlier trial date field. The carrier control is still a thin trial editor. A form without PopupGuard protects its DatePicker only. This experiment supplies no local fallback for the carrier.

## Ownership and limitations

The adapter reports one verified panel ID through the [Layer 2 browser contract](../scope-and-architecture.md#delegating-an-external-panel). The [guard](../../../src/Sivas.Personalization.PopupGuard/SivasPopupGuard.razor.js) accepts a direct body child linked by matching trigger ID and role. A synchronous check covers activation before mutation observers run. A panel stays protected through dismissal. The guard checks the owning fieldset, including during incoming layout delivery and live preview. The [adapter](../../../experiments/Mvp01/Sivas.Personalization.Radzen/DateInput.razor.js) handles trigger restrictions and cleanup regardless of the owner.

Opening with Alt+Down and no trigger button produced an identifiable calendar without the required ARIA link. The adapter correctly kept it local. A missing link, mismatched role, read-only editor or pending callback cannot rely on generic dismissal alone. A failed adapter attachment still blocks editing and Save. On-demand calendars reopened after both dismissal paths. Layer 4 retains date and search policy, business readiness and persistence.

The browser checks trace the actual writer of `inert` and the module stopping event propagation on the live panel, independently of the ownership predicate. They verify calls and model state. The earlier guard experiment used an editor without an adapter script. Its conclusion about zero additional Layer 3 JS cannot be applied to this compatibility path.

Use matching builds when combining the two libraries. Pre-EXP-015 combinations lack the handoff contract. The tests cover Chrome and Interactive Server with Radzen.Blazor 13.6.1. Shared portals, other vendor versions, browsers, render modes and mismatched or stale assets remain unverified. The guard can only evaluate current browser state. The application still decides when to request a runtime switch.

## Cost

The previous local packages supplied the baseline modules. The [dependency check](../../../checks/EXP-015/dependencies.cjs) verified the Release graphs and actual served files, with no change to the Core, Blazor or configurator projects.

| Module | Before and after nonblank JS lines | Before and after bytes | Before and after gzip bytes |
|---|---:|---:|---:|
| DateInput | 67 → 79 | 3,696 → 4,236 | 1,319 → 1,506 |
| PopupGuard | 181 → 204 | 8,398 → 9,851 | 2,602 → 2,945 |

The adapter adds 187 compressed bytes for consumers without the guard. Combined consumers add 530 compressed bytes over the two earlier modules. No reduction in vendor maintenance was demonstrated. The figures exclude framework, vendor runtime, styles and application scripts. Runtime overhead was not measured.

## Verification

The [browser suite](../../../checks/EXP-015/browser.cjs) ran 101 [shared workflow cases](../../../checks/shared/popup-workflows.cjs) and 28 additional cases. The new cases exercise the adapter directly. The shared tests retain their original asset expectations in EXP-013 and EXP-014 and require the adapter module in EXP-015.

| Requirement | Evidence |
|---|---|
| One owner and independent consumption | `delegated-owner`, `both-owner`, `fallback-owner`, `editor-owner` |
| Business, incoming layout and preview | `standalone-date-business-acquire`, `configured-date-incoming-release`, `fallback-incoming-acquire`, `configured-date-preview-acquire` |
| Safe handoff and independent forms | `both-switch`, `delegated-switch`, `closing-switch`, `both-mixed` |
| Unsupported and unavailable calendars | `no-button-local`, `missing-link-local`, `unsupported-role`, `failed-editor-attachment` |
| Local restrictions and modes | `disabled-local`, `readonly-local`, `editor-local-veto`, `inline-picker`, `calendar-only-picker` |
| Focus, lazy opening and cleanup | `delegated-keyboard-focus`, `fallback-lazy-reopen`, `both-lazy-reopen`, `configured-teardown` |

An early architecture test caught a direct check of the pending-input marker in the generic switch. The switch now checks the lock and the actual panel. Editor-local readiness remains outside the add-on. Two fixture issues required correcting a selector after the test removed its own ARIA link and waiting for the keyboard target to become enabled. An early `missing-link-local` run reported `ERR_NO_BUFFER_SPACE`. It passed in the full 129-case run. The closing check also passed with a forced visible dismissal and direct activation after unlock.

### Full regression

.NET SDK 10.0.400, Chrome 158.0.8127.91 and Interactive Server. All 66 Core checks passed without skips. All three adapter API comparisons, dependency and architecture checks, footprint checks and the negative compilation test passed.

| Browser acceptance cases | Passed |
|---|---:|
| EXP-003 through EXP-006 | 475 |
| EXP-007 baseline, variants, isolation and keyboard | 616 |
| EXP-008 and WEB-067 | 42 + 7 |
| EXP-009 through EXP-012 | 35 + 18 + 54 + 69 |
| EXP-013 and EXP-014 | 101 + 118 |
| EXP-015 | 129 |
| **Total** | **1,664** |

Count each case once per target. The original 24 baseline checks and individual retries do not increase the total. The EXP-012 `protect-assets` case reported a browser console error during the parallel run. It passed in isolation with unchanged code and assertions. Its original log did not identify a cause.

The 17 historical diagnostics, 18 interaction comparison rounds and 24 layout delivery timing observations completed separately. The Release build had zero warnings and errors. All 30 assembly hashes matched the tested binaries. Five local packages contained matching assemblies. The [package checks](../../../checks/EXP-015/packages.ps1) also verified the guard and adapter manifests, scripts and usage guides. The browsers exercised project references. No packages were installed or published.

The .NET checks are executable projects. The [browser instructions](../../../README.md#run-exp-015) cover the separate Node and Playwright runner.

```powershell
& '.\checks\Sivas.Personalization.Core.Checks\bin\Release\net10.0\Sivas.Personalization.Core.Checks.exe'
if ($LASTEXITCODE -ne 0) { exit 1 }
& '.\checks\Sivas.Personalization.Radzen.Checks\bin\Release\net10.0\Sivas.Personalization.Radzen.Checks.exe'
if ($LASTEXITCODE -ne 0) { exit 1 }
```

Core reported `Passed: 66, Failed: 0, Skipped: 0`. The Radzen checks compared one text surface and two DatePicker type instantiations.
