# Verification

The [requirements](requirements.md) and [architecture](architecture.md) define the current contract. Use the [reference application](integration.md) for the application workflow and the shipping consumer checks for the framework boundary. The frozen `mvp-01` tag records the baseline.

## Setup

Run commands in PowerShell 7 from the repository root unless a step specifies another directory. Use Windows, the .NET 10 SDK and the existing local NuGet cache. Browser checks use Node.js and an existing Playwright installation with Chromium. Set `PLAYWRIGHT_MODULE` to an existing Playwright module directory outside Node's search path, or `CHROME_PATH` to use an existing Chrome executable. Publish probes also require matching Windows x64 runtime packs and ILLink tasks in the cache. They honor `NUGET_PACKAGES` and otherwise use the default user cache.

Build Release once before running checks. The active solution uses shipping projects and local test fixtures. It needs no experiment build or staged comparison assets.

```powershell
dotnet restore Sivas.Personalization.slnx --source "$env:USERPROFILE\.nuget\packages" -p:NuGetAudit=false
dotnet build Sivas.Personalization.slnx -c Release --no-restore --nologo -v:q
```

## Current checks

Run the [regression runner](../checks/regression.cjs) from the repository root. It starts and stops its own Development hosts on available loopback ports. An explicit URL override reserves that address for the run and must be free. Browser checks use the installed Playwright module and browser. A failed check exits nonzero. Run a focused command while editing and the full command for integration.

```powershell
node checks/regression.cjs configurator PendingPress MixedSession
node checks/regression.cjs lifecycle obsoleteReadRecovery sharedRetryRecovery
node checks/regression.cjs reference shipmentSnapshot latePopup popupScope fractionalResize
node checks/regression.cjs guard nestedListOwnership guardRuntimeSwitch
node checks/regression.cjs consumers
node checks/regression.cjs
```

Omit case names to run a whole focused suite. `consumers` runs the independent guard, architecture browser cases and form lifecycle. The last command includes the .NET executables, dependency and compiler checks, configurator, consumers, lifecycle and reference screens. [Package and publish](#publish-and-package-checks) and [historical reproduction](#historical-checks) are separate.

### Configurator

The [standalone host](../checks/Configurator/Host/Host.csproj) exercises the public session, screen and configurator with native Blazor content and Radzen. The [browser suite](../checks/Configurator/browser.cjs) includes all 63 migrated EXP-003 scenarios. Sixteen cases run on the registration page and 60 run with each editor path, for 136 executions. Core and the browser host share the same [seven datasets](../checks/shared/Datasets/).

| What changed | Representative checks |
|---|---|
| Declaration order, ownership, access and concurrent reads | `DatasetSequence`, `PendingOrderRead`, `OrderedCallbacks`, `PendingAccessPruning`, `IndependentConfigurators` |
| Width, drag threshold, focus, selection and cancellation | `PendingPress`, `LockedSelection`, `FractionalResize`, `ResizeCancellation`, `LateDrop` |
| Group placement, fixed neighbors, panel edits and replay | `MovePastFixedField`, `UnnamedDestinations`, `PanelPlacement`, `PositionResetReplay`, `MixedSession` |
| Preference arrival while editing, previewing, saving or replacing a record | `ExplicitDelivery` and `ReceiveDuringChange` replace the old automatic replay cases `DeferredLayout` and `DeferredDuringChange`. `SaveBoundary` and `KeyboardPreview` require an explicit request to change the mounted form. The reference app checks next-open delivery. |

For a manually started host, use `dotnet run --project checks/Configurator/Host -c Release --no-build -- --environment Development --urls http://127.0.0.1:5187` and run `node checks/Configurator/browser.cjs` in a second terminal. `CONFIGURATOR_URL` overrides the standalone address. The direct script also accepts case names.

### Core and adapters

```powershell
foreach ($library in 'Core', 'Native', 'Radzen') {
    dotnet run --project "checks/Sivas.Personalization.$library.Checks" -c Release --no-build
}
```

These executable checks exit with a nonzero status on failure. The [Core runner](../checks/Sivas.Personalization.Core.Checks/Program.cs) reads seven datasets and covers resolution, order, movement, permissions, diagnostics, reset, result reuse and JSON export and replay. To run Core alone, build `checks/Sivas.Personalization.Core.Checks` in Release before running its executable. Core needs no third-party packages. The [Native](../checks/Sivas.Personalization.Native.Checks/ForwardingChecks.cs) and [Radzen](../checks/Sivas.Personalization.Radzen.Checks/Program.cs) checks cover adapter contracts including callback identity, payload, asynchronous completion and failures.

For Core regressions, exercise an outdated or copied result after a change to declarations or preferences and compare it with a fresh resolution. Reset a moved field and verify that the source and destination order still replay. Export with a denied width, a permitted capped width and a refused move with a valid width at source. See the [v1 format and numeric limits](personalization-v1.md).

Keep the Release allocation checks in [EditChecks](../checks/Sivas.Personalization.Core.Checks/EditChecks.cs). The ceiling is below 12 MiB per measured operation. Compare shared and individual capabilities, inspect 400 fields with zero, 20 and 400 moves, and edit a dense 400-field reversal. For 400 and 1,000 fields with explicit default and reverse orders, warm up, measure export and single-position reset separately, then check every field on replay. The [conflicting orders stress case](project-state.md#open-review-findings) falls outside those two input patterns. The [20×20 form check](../checks/Configurator/layout.cjs) `SharedMovementTable` requires valid handle references and fewer than 120,000 characters for movement tables and indices combined. These are local regression limits. Server latency and concurrency need separate measurements.

### Architecture consumers

```powershell
node checks/WEB-067/dependencies.cjs
node checks/WEB-067/typed-layout.cjs
```

The [dependency check](../checks/WEB-067/dependencies.cjs) verifies project origins, direct and transitive references, Release DLLs, static assets and source boundaries for the six shipping libraries, seven isolated consumers, the standalone configurator host and the reference app. The compiler probe requires both Native and Radzen to reject a `DateTime` width with only the expected type mismatch.

For a manual browser run, start the [standalone host](#configurator) and each consumer in a separate terminal. Use the same command form with the project and port in each row.

```powershell
dotnet run --project checks/WEB-067/ConfiguratorOnly -c Release --no-build -- --environment Development --urls http://127.0.0.1:5369
```

| Project under `checks/WEB-067/` | Port | URL override | Configuration |
|---|---:|---|---|
| `ConfiguratorOnly` | 5369 | `CONFIGURATOR_ONLY_URL` | Plain Blazor fields and configurator |
| `RadzenOnly` | 5370 | `RADZEN_ONLY_URL` | Radzen fields |
| `BlazorOnly` | 5371 | `BLAZOR_ONLY_URL` | Plain Blazor fields |
| `Combined` | 5372 | `CURRENT_COMBINED_URL` | Radzen fields and configurator |
| `NativeOnly` | 5373 | `NATIVE_ONLY_URL` | Native fields |
| `NativeConfigured` | 5374 | `NATIVE_CONFIGURED_URL` | Native fields and configurator |
| `GuardOnly` | 5375 | `GUARD_ONLY_URL` | PopupGuard without a vendor or configurator |

Run `node checks/WEB-067/browser.cjs` against the first six consumers and the standalone configurator. The [guard suite](../checks/WEB-067/guard.cjs) runs independently with `node checks/WEB-067/guard.cjs` against `GuardOnly`. It uses synthetic detached panels to exercise the guard contract. The reference app covers the real Radzen calendar.

The [consumer tests](../checks/WEB-067/browser.cjs) cover independent use, layout exchange across editor implementations, fixed and automatic IDs, labels, parsing and validation, successful and failed callbacks after relocation and loading preview isolation on first permitted entry. For detached panels, test protection both with and without the configurator and verify the host still owns readiness. When a layout hides or moves a field, check that it renders at most once, that the label and validation travel with the editor and that Tab and Shift+Tab follow the visible order.

### Form lifecycle

Run the [current form suite](../checks/Reference/lifecycle.cjs) on the same `ConfiguratorOnly` project. Its default port when run separately is 5321. When reusing the architecture host, point the runner to 5369.

```powershell
$env:CONFIGURATOR_ONLY_URL = 'http://127.0.0.1:5369'
node checks/Reference/lifecycle.cjs
```

| Risk | Required observation |
|---|---|
| Bypassed entry policy | Allow a dirty record, refuse a clean one and try toolbar, keyboard, reset, preset, import and replacement tools. Refusal leaves the layout available and requires a fresh action. |
| Incomplete preview isolation | Delay entry, try typing, paste, business buttons and Enter, then Save or Cancel and try a fresh edit and Tab. Personalization stays active through release. Business input and submission stay isolated in preview and resume after exit. |
| Competing operations | Hold a declaration refresh during layout Save and attempt a write from a replacement editor at publication. The write is refused. Save filters revoked fields and publishes once. Cancel during the wait discards the preview. |
| Late or obsolete work | Race acquisition and delivery with a replaced form, removed tools or delayed replies. The obsolete action leaves the replacement's layout, focus and input intact. Explicit application needs a fresh request after refusal. The host decides whether a late business callback is relevant. |
| Failed browser steps | Simulate a failed module import, lost acquisition reply, failed presentation or release and stale read ownership. Preview changes require effective isolation. Retry discharges the pending obligation without another layout Save. |

To focus on read and release recovery, run `node checks/Reference/lifecycle.cjs obsoleteReadRecovery sharedRetryRecovery`.

### Reference application

Start the [Interactive Server sample](../samples/Sivas.Personalization.Reference/) in Development and run its [browser suite](../checks/Reference/browser.cjs). Set `REFERENCE_URL` if using a different loopback address.

```powershell
dotnet run --project samples/Sivas.Personalization.Reference -c Release --no-build -- --environment Development --urls http://127.0.0.1:5340
```

```powershell
node checks/Reference/browser.cjs
```

Run it again on the [published host](#publish-and-package-checks). Pass case names to target a fault. For example, `node checks/Reference/browser.cjs shipmentSnapshot latePopup popupScope fractionalResize` exercises the last audit fixes.

| Scenario | Required observation |
|---|---|
| Order and checklist | Compare clean-only entry and draft entry. Check modal keyboard focus and background isolation, Escape, failed Save, successful Save and Discard. Record and layout saves have independent effects. Input, validation and tab order work after exit. |
| Shipment preference changes | Receive multiple revisions through save, release, invalid record and changing draft permission. Opening a new form reads the latest received preference. **Apply now** uses the application lock and a busy or refused request requires another action. |
| Detached panels | Try a changed or cleared calendar during acquisition, a broken trigger association and a late, animated or reopened portal. Check that the lock covers the intended panel, isolated preview cannot edit the record and navigation works when guard startup fails. |
| Application lock recovery | Drop acquisition or release replies, fail focus restoration and fail both automatic unlock attempts. Save executes once and manual unlock is reachable outside the locked fieldset. |
| Resizing and data | Compare paced and buffered keyboard reversals at each width limit. Check raw JSON for starting widths near 100% and verify independent replay in Native and Radzen. |

## Publish and package checks

After [setup](#setup), run the [package check](../checks/release/packages.ps1) from the root. It creates a fresh directory under `obj/ReleaseChecks/`, publishes the sample and packs the six libraries without installing them. It returns the published directory. Run the Production host in that directory.

```powershell
$published = ./checks/release/packages.ps1
Push-Location $published
try {
    ./Sivas.Personalization.Reference.exe --environment Production --urls http://127.0.0.1:5340
} finally { Pop-Location }
```

With the Development host stopped, run `node checks/Reference/browser.cjs` from the repository root in another terminal. Use `REFERENCE_URL` for a different loopback port.

The script verifies package IDs, exact dependency and script sets, bundled usage guides and the absence of historical files. It compares all six DLLs and five JavaScript modules byte for byte with their Release assemblies or original sources and published copies. Blazor owns three modules, Configurator and PopupGuard one each. Native and Radzen have no adapter scripts. Use the standard Release output paths so packing cannot include old sibling builds.

### Numeric and trimming probes

```powershell
node checks/release/publish.cjs
```

The [publish runner](../checks/release/publish.cjs) runs the six Core numeric cases with JSON reflection enabled in the baseline and disabled under full trimming. It also checks direct native callback forwarding in a fully trimmed executable. Each probe requires a warning-free publish and checks an unused type to establish whether linking took place. They use isolated output directories and leave global JSON settings alone.

## Full regression

After [setup](#setup), run `node checks/regression.cjs`. The consolidated 20-project Release build completed without warnings or errors. All 343 cases passed across Core and adapters (101), configurator (136), architecture consumers (13), independent guard (5), lifecycle (42) and reference app (46). The runner also checks dependency boundaries and both compiler failures. All 46 sample cases passed again in Production. The [release probes](#publish-and-package-checks) passed for the six packages and both trimmed consumers. These checks are recorded separately from the 343 cases.

### Coverage migration

Each row identifies a supported behavior and where to test it. Several experiments exercised the same behavior on different hosts. Earlier prototypes, policy comparisons, timings and screenshots remain available in [Git history](#historical-checks).

| Source | Current evidence | Historical scope |
|---|---|---|
| EXP-001–002 | Core datasets, JSON diagnostics, `KeyboardOrder` and `Restrictions` | Attribute retrofits, original schema and demo forms |
| EXP-003 | [Configurator](#configurator), Core and shared datasets | Deferred delivery replaced by explicit application or next initialization |
| EXP-004–006 | `dirtyNavigation`, `checklistIsolation`, `modalDecision`, `toolsAtRestPreserveEditor`, `staleEditorCommands-*`, `retiredEditorSave-*`, `structurePresentation-revoke` | Earlier document host, prompt, batch and automatic navigation policies |
| EXP-007 | `DenseSingleGroupMove`, `OccludedDestination`, `ReleaseBeforeOverlayRefresh`, `WithdrawnConfiguratorDrag`, `KeyboardGestureFocus` | Alternative interaction libraries, placement simulations and performance comparisons |
| EXP-008 and EXP-016 | `parameterParity`, `crossEditorReplay`, `nativeOptions`, `nativePreviewIsolation`, `nativeConfiguredReplay`, adapter and compiler checks | Adapter-owned pending work, parsing rules and private scripts |
| EXP-009 and EXP-012–015 | `calendarKeyboardFocus`, `calendarLock`, `brokenCalendarLink`, `latePopup`, `popupImportRetry`, `popupConnectionRetry`, [guard suite](../checks/WEB-067/guard.cjs) and package checks | Guard prototypes, unprotected controls and vendor fallback comparisons |
| EXP-010–011 | `refuseEveryPath`, `explicitRetry-*`, `standaloneReadiness`, `shipmentDelivery`, `shipmentDuringSave`, `shipmentDuringRelease` | Framework-owned readiness, reservation and automatic replay queues |
| EXP-017–018 | [Numeric and trimming probes](#numeric-and-trimming-probes), `native-custom-event` | Reflection-based callback tracking, generated dispatch and linker warning comparisons |
| EXP-019 | `ResponsiveRelocation`, `AutomaticFormIds`, `nativeOnlyReplay` and `nativeConfiguredReplay` | Alternate renderers and editor identity measurements across groups |
| Earlier form contracts | `StandaloneLayoutRestrictions`, `SharedMovementTable`, `ProtectedArrival`, `AutomaticFormIds`, `screenImportRecovery`, `previewImportRecovery`, `OverlayImportRetry`, `OverlayConnectRetry`, `OverlayCancel` and the [form lifecycle](#form-lifecycle) | Old attachment machinery and document workflow transitions |

### Frozen MVP 01 results

The following totals describe the original full-stack audit at `mvp-01`. They include comparisons and superseded form contracts. Migrated scenarios overlap these results. Count each configured case once across modes and retries. All 48 Release projects built and six packages matched the published application.

| Suite | Passed |
|---|---:|
| Core, Native and Radzen | 101 |
| Shipping form lifecycle (33) and WEB-067 consumers (11) | 44 |
| Reference app, all 43 cases on both Development and published hosts | 43 |
| Historical form contracts | 42 |
| EXP-003 through EXP-006 | 477 |
| EXP-007 variants and placement | 1,246 |
| EXP-008 through EXP-016 | 641 |
| **Total** | **2,594** |

The parallel EXP-012 run timed out during the calendar click at the end of `protect-owner`. All 69 passed in isolation with the original assertions and timeout. The 17 historical control reproductions, 72 EXP-019 observations, other measurements, package and compiler checks, numeric publish and trimmed forwarding are recorded separately from the acceptance case count.

## Historical checks

Use `git show mvp-01:README.md` for the original run instructions. To reproduce the 48-project baseline, create a separate checkout with `git worktree add --detach ../personalization-mvp-01 mvp-01` using an unused path. Run the historical restore, build and checks there. The last intermediate tree before retirement is `8a28196`. Its [successor suites](#coverage-migration) exercise the shipping contracts.

- The pre-MVP guide is at `mvp-01:archive/attribute-demo/README.md`.
- The tag's README covers EXP-003–019, host addresses, compiler checks and comparison variants. EXP-007 needs its locked browser modules staged before building. Obtain installation approval if they are missing. EXP-019 stages private copies for its renderer comparisons.
- For the 42 earlier form contracts and the interrupted interop host options, use `8a28196:docs/verification.md` under **Historical checks**. The original audit procedure is at `mvp-01:docs/research/mvp-01-closeout.md`. See **Full stack audit** in `mvp-01:docs/research/application-readiness.md` for final results.
- The original acceptance and measurement plans are at `mvp-01:docs/research/acceptance-criteria.md`, `mvp-01:docs/research/live-configurator-acceptance.md` and `mvp-01:docs/research/verification-plan.md`.

## Assessing integration effort

Compare each personalized screen with the same business workflow without personalization. Exercise validation, interrupted and repeated transitions, keyboard access and recovery. Add, change and remove a field. Record files touched, repeated metadata, changes outside the screen, callback counts and replay of older preferences. Identify adapter exceptions and check which layer owns each change.

Report additional nonblank lines of recurring screen wiring separately from removals, reusable libraries, component declarations, setup, experiment controls and existing business logic. Separate layout wiring from application readiness, pending callbacks and detached panels, then give the combined cost. Include application JavaScript. Fewer than 20 recurring additions per screen was an exploratory target. Functional acceptance depends on agreed behavior and integration constraints. See `mvp-01:docs/research/verification-plan.md` for the original paired comparison.

## Coverage limits

The recorded browser results cover the three local sample workflows in Chrome on Interactive Server. Fault probes simulate disrupted calls on a live circuit. Process loss, reconnection, production SIVAS workflows, durable per-user storage, remote lookups, other component types and deployment modes require their own verification. The trimming probes cover console consumers and specific callbacks. AOT was excluded. Planned grid snapping and responsive stacking have acceptance criteria in the [requirements](requirements.md) and are outside the freeze. Use the [native checklist](reference/sivas-personalization-requirements.md) for any comparison with native SIVAS.
