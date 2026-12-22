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
node checks/regression.cjs consumers
node checks/regression.cjs
```

Omit case names to run a whole focused suite. `consumers` runs the architecture browser cases and form lifecycle. The last command includes the .NET executables, dependency and compiler checks, configurator, consumers, lifecycle and reference screens. [Package and publish](#publish-and-package-checks) and [historical reproduction](#historical-checks) are separate.

### Configurator

The [standalone host](../checks/Configurator/Host/Host.csproj) exercises the public session, screen and configurator with native Blazor content and Radzen. The [browser suite](../checks/Configurator/browser.cjs) migrated all 63 EXP-003 scenarios. Ten run on the registration page and 53 run with each editor path, for 116 cases. Core and the browser host share the same [seven datasets](../checks/shared/Datasets/).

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

Keep the Release allocation checks in [EditChecks](../checks/Sivas.Personalization.Core.Checks/EditChecks.cs). The ceiling is below 12 MiB per measured operation. Compare shared and individual capabilities, inspect 400 fields with zero, 20 and 400 moves, and edit a dense 400-field reversal. For 400 and 1,000 fields with explicit default and reverse orders, warm up, measure export and single-position reset separately, then check every field on replay. The [conflicting orders stress case](project-state.md#open-review-findings) falls outside those two input patterns. The [historical 20×20 form check](../checks/Reference/contracts.cjs) requires valid handle references and fewer than 120,000 characters for movement tables and indices combined. These are local regression limits. Server latency and concurrency need separate measurements.

### Architecture consumers

```powershell
node checks/WEB-067/dependencies.cjs
node checks/WEB-067/typed-layout.cjs
```

The [dependency check](../checks/WEB-067/dependencies.cjs) verifies project origins, direct and transitive references, Release DLLs, static assets and source boundaries for the six shipping libraries, six isolated consumers and the standalone configurator host. This distinguishes shipping code from historical fixtures with the same assembly names. The compiler probe must reject the opt-in invalid width with only the expected type mismatch.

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

Use `node checks/WEB-067/browser.cjs` against these seven hosts. `crossEditorReplay` switches the editor on the shipping Combined host. `standaloneVeto` uses the standalone guard. Both run independently of EXP-008.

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
| Competing operations | Hold a declaration refresh during layout Save and attempt a write from a replacement editor at publication. The write is refused. Save publishes once and a Cancel during the wait discards the preview. |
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

Pack the six libraries into a fresh directory using the Release outputs from [Setup](#setup). The package scripts read the archives directly.

```powershell
$packages = "$PWD/bin/MvpCloseoutPackages"
foreach ($library in 'Core', 'Blazor', 'Configurator', 'Radzen', 'Native', 'PopupGuard') {
    dotnet pack "src/Sivas.Personalization.$library" -c Release --no-build --no-restore -o $packages
}
./checks/EXP-015/packages.ps1 -Directory $packages
./checks/EXP-016/package.ps1 -Directory $packages
dotnet publish samples/Sivas.Personalization.Reference -c Release --no-build --no-restore -o "$PWD/obj/Closeout/published"
```

Use a fresh output directory for the published app. Stop the Development host before reusing its port. In the host terminal, start Production from the publish directory. From the repository root in the runner terminal, run `node checks/Reference/browser.cjs` again.

```powershell
Set-Location obj/Closeout/published
./Sivas.Personalization.Reference.exe --environment Production --urls http://127.0.0.1:5340
```

Verify that all six `lib/net10.0` DLLs in the packages match the shipping Release outputs and the published application byte for byte. Compare the five JavaScript modules in `staticwebassets/` to their library sources and to the published copies under `wwwroot/_content/`. Blazor ships `SivasBusinessRegion.razor.js`, `SivasPersonalization.razor.js` and `SivasScreen.razor.js`. Configurator ships `SelectionLayer.razor.js` and PopupGuard ships `SivasPopupGuard.razor.js`. Check that the published app contains no experiment or historical fixture. The [package scripts](../checks/EXP-015/packages.ps1) check Radzen, PopupGuard and Native dependencies, contents and usage guides. The Native and Radzen libraries ship without adapter scripts.

When packaging an isolated build, keep the default `bin/` exclusion and pass the exact `-p:OutputPath=bin/Verified/Release/net10.0/` or corresponding build path with `--no-build`. Changing `BaseOutputPath` at pack time can include old sibling build files. The package scripts compare to the standard Release output paths.

### Numeric and trimming probes

```powershell
node checks/EXP-018/publish.cjs
node checks/EXP-017/publish.cjs direct
```

[EXP-018](../checks/EXP-018/publish.cjs) must pass all six numeric cases in both the untrimmed and fully trimmed Core consumer. It checks JSON reflection settings, exact numeric representation, removal of unused code and a warning-free publish. [EXP-017](../checks/EXP-017/publish.cjs) validates the current `direct` forwarding path and the five historical variants `baseline`, `trimmed`, `typed`, `generated` and `json-control`. Pass variant names to select a subset. The direct probe requires warning-free trimming and preserved payloads and tasks. Each historical variant must accept the 40% layout and reproduce its expected callback outcome and diagnostics. IL2060 and IL2091 remain recorded for the historical paths. The runners use isolated output directories and leave global JSON settings alone.

## Full regression

After [setup](#setup), run `node checks/regression.cjs`. The first consolidated run passed 304 cases across Core and adapters (101), the standalone configurator (116), the architecture consumers (11), lifecycle (33) and reference application (43). Dependency and compiler probes passed separately within that run. Use [publish and package checks](#publish-and-package-checks) for release validation.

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

Use the frozen tag for the original 48-project build, EXP-003 host, earlier automatic replay, library variants and source-sensitive comparisons. Inspect instructions with `git show mvp-01:README.md`. To reproduce the complete baseline, use a separate checkout of the tag, for example `git worktree add --detach ../personalization-mvp-01 mvp-01` with an unused path. Run the original restore, build and checks there. The current solution excludes historical projects.

The retained [historical fixture](../experiments/Mvp01/) supports targeted comparisons. EXP-004, EXP-005 and EXP-007 use the old registration components through [Registration.props](../experiments/Mvp01/Registration.props). EXP-008 still covers its earlier callback and deferred delivery policies with `native-pendingChange`, `radzen-pendingChange` and `nativeReplacement`. Inspect the current contract before promoting any more historical cases.

| Scope | Frozen instructions |
|---|---|
| EXP-003 through EXP-006 · base layouts, document workflow and optional configurator | `mvp-01:README.md` under **Run EXP-003** through **Run EXP-006**, including the combined separation checks |
| EXP-007 · six driver runs and layout placement | `mvp-01:README.md` under **Run EXP-007**. With installation approval, stage the locked browser modules before the solution build if `experiments/EXP-007/wwwroot/vendor` is empty. Test `baseline`, `a`, `b`, `native`, `zones` and `virtual` on fresh hosts. Run both projected and ordinary isolation and keyboard suites, then placement. Run timing and interaction measurements separately. |
| EXP-008 through EXP-016 · popups, delivery, adapters and comparisons | `mvp-01:README.md` under **Run EXP-008** through **Run EXP-016**. Use each group's host and URL settings, plus dependency checks and the EXP-016 typed-width probe. |
| Historical contracts and audit procedure | `mvp-01:docs/research/mvp-01-closeout.md` under **Full regression** and **Reproduction**. For the final results see **Full stack audit** in `mvp-01:docs/research/application-readiness.md`. |
| EXP-019 · editor identity | `mvp-01:README.md` under **Run EXP-019**. Stage fresh private copies, then build and run the standalone comparison. The runner manages its own host and writes results and screenshots under `obj/Exp019Lab/`. |
| Earlier acceptance criteria and measurements | `mvp-01:docs/research/acceptance-criteria.md`, `mvp-01:docs/research/live-configurator-acceptance.md` and `mvp-01:docs/research/verification-plan.md`. The pre-MVP `@attributes` demo has its own [run guide](../archive/attribute-demo/README.md). |

From the built historical checkout, run the 42 [historical form contracts](../checks/Reference/contracts.cjs) against a dedicated combined-adapter host. The short timeout flag is for interrupted interop probes. Stop the host before running standard EXP-016 on that port. Set `COMBINED_URL` if needed.

```powershell
dotnet run --project experiments/EXP-016.Combined -c Release --no-build -- --environment Development --urls http://127.0.0.1:5328 --CheckInterruptedInterop true
```

```powershell
node checks/Reference/contracts.cjs
```

## Assessing integration effort

Compare each personalized screen with the same business workflow without personalization. Exercise validation, interrupted and repeated transitions, keyboard access and recovery. Add, change and remove a field. Record files touched, repeated metadata, changes outside the screen, callback counts and replay of older preferences. Identify adapter exceptions and check which layer owns each change.

Report additional nonblank lines of recurring screen wiring separately from removals, reusable libraries, component declarations, setup, experiment controls and existing business logic. Separate layout wiring from application readiness, pending callbacks and detached panels, then give the combined cost. Include application JavaScript. Fewer than 20 recurring additions per screen was an exploratory target. Functional acceptance depends on agreed behavior and integration constraints. See `mvp-01:docs/research/verification-plan.md` for the original paired comparison.

## Coverage limits

The recorded browser results cover the three local sample workflows in Chrome on Interactive Server. Fault probes simulate disrupted calls on a live circuit. Process loss, reconnection, production SIVAS workflows, durable per-user storage, remote lookups, other component types and deployment modes require their own verification. The trimming probes cover console consumers and specific callbacks. AOT was excluded. Planned grid snapping and responsive stacking have acceptance criteria in the [requirements](requirements.md) and are outside the freeze. Use the [native checklist](reference/sivas-personalization-requirements.md) for any comparison with native SIVAS.
