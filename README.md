# SIVAS Web personalization

**MVP 01 is closed across all four layers.** Start with the [reference application](samples/Sivas.Personalization.Reference/) to see the framework, both editor libraries and the application workflow together. See the [Layer 2 migration and before-and-after comparison](docs/research/application-readiness.md) before upgrading an earlier form.

[Project state](docs/research/project-state.md) · [Architecture](docs/research/scope-and-architecture.md#four-layers) · [Web requirements](docs/research/sivas-web-requirements.md) · [Closeout results](docs/research/mvp-01-closeout.md)

## Run the reference application

From the repository root, with the .NET 10 SDK and the existing local NuGet cache, run the following in PowerShell.

```powershell
dotnet restore samples/Sivas.Personalization.Reference --source "$env:USERPROFILE\.nuget\packages" -p:NuGetAudit=false
dotnet run --project samples/Sivas.Personalization.Reference -c Release --no-restore -- --environment Development --urls http://127.0.0.1:5340
```

Open [SIVAS on localhost](http://127.0.0.1:5340/). The three screens share one Interactive Server session. Save record and Save layout have separate effects. Switching screens keeps accepted changes in memory. Reloading starts over.

| Screen | Try it |
|---|---|
| [Sales order](samples/Sivas.Personalization.Reference/Components/OrderFields.razor) | Edit the customer and select Personalize. The modal blocks the form and navigation. Press Escape to keep editing. After Save or Discard, select Personalize again. Move or resize a field and save the layout. Switch between Radzen and native editors to replay it. Expand Layout JSON to download or preview a saved layout. |
| [Receiving checklist](samples/Sivas.Personalization.Reference/Components/ReceivingFields.razor) | Change a check and personalize before saving the record. Move the note into Checks. Verify that layout Save leaves the record modified. Return to the order to verify its independent layout. |
| [Shipment](samples/Sivas.Personalization.Reference/Components/ShipmentFields.razor) | Select **Receive dispatch**. Save or discard a record change. Pickup stays in place. Switch screens and reopen Shipment to see Pickup in Route. Select **Receive standard** and **Apply now** for an immediate change. Try it with unsaved edits before and after granting permission. Shipment has no configurator. |

For a new screen, start with the [form markup](samples/Sivas.Personalization.Reference/Components/Workspace.razor), [business callbacks](samples/Sivas.Personalization.Reference/Components/Workspace.razor.cs) and [validation rules](samples/Sivas.Personalization.Reference/Documents.cs). The sample uses the [native](src/Sivas.Personalization.Native/README.md) and [Radzen](src/Sivas.Personalization.Radzen/README.md) adapters, the [configurator](#enable-the-default-editor) and the [popup guard](src/Sivas.Personalization.PopupGuard/README.md). Each is a separate choice for an application.

Use ordinary Blazor `OnSubmit` or `OnValidSubmit` and `OnInvalidSubmit` for record actions. The application owns dirty-state decisions, validation, Save, Discard, navigation and record replacement. Layout Save sends authorized JSON to `OnLayoutChanged`. Keep the record and layout lifetimes separate. See [form workflow assistance](docs/research/scope-and-architecture.md#choosing-form-workflow-assistance).

Finish active editing before permitting preview. Supply an optional synchronous `CanPersonalize` check. The form exposes `IsPersonalizing` from entry through release. The application controls detached panels and outstanding business work, including results arriving after exit. A modified record can be safe. See the [migration guide](docs/research/application-readiness.md).

By default, store [external preferences](docs/research/application-readiness.md#applying-an-incoming-layout) per screen and pass the latest to `Initial` on the next form initialization. Keep the form key stable while editing. For an immediate update, protect the active record and call `await form.TryApplyLayoutAsync(layout)`. Use `TryUpdateStructureAsync` for a declaration change. A competing operation returns false. The host decides whether to retry. Forms with automatic browser IDs use a small ID helper. Preview isolation loads only after permission is granted on a preview request. See [form transitions](docs/research/scope-and-architecture.md#form-transition-policy).

In preview, the editor uses business labels and group titles where available. Saved preferences keep their original keys. If an interaction is interrupted, choose Retry and check the displayed position or width. Retry releases the interrupted gesture without replaying it. Cancel discards the preview. A request made while the form starts must be repeated once the form is ready.

With the host running and the [existing Playwright and Chrome setup](#run-exp-003), run the [application checks](checks/Reference/browser.cjs) from a second terminal. Set `REFERENCE_URL` to override the loopback address.

```powershell
node checks/Reference/browser.cjs
```

Run a subset by name. `node checks/Reference/browser.cjs shipmentSnapshot latePopup popupScope fractionalResize` exercises the [latest audit fixes](docs/research/application-readiness.md#full-stack-audit).

### Form contract checks

The [current form suite](checks/Reference/lifecycle.cjs) uses the configurator-only consumer and the same Chrome setup. Run the host in one terminal and the checks in another. Set `CONFIGURATOR_ONLY_URL` to override the address.

```powershell
dotnet run --project checks/WEB-067/ConfiguratorOnly -c Release --no-build -- --environment Development --urls http://127.0.0.1:5321
```

```powershell
node checks/Reference/lifecycle.cjs
```

To check recovery ownership alone, run `node checks/Reference/lifecycle.cjs obsoleteReadRecovery sharedRetryRecovery`.

The [historical contract suite](checks/Reference/contracts.cjs) uses a separate combined-adapter host and the [MVP 01 workflow fixture](experiments/Mvp01/). Its short interop timeout is for dropped-reply tests only. Use this command in a dedicated terminal after the Release solution build.

```powershell
dotnet run --project experiments/EXP-016.Combined -c Release --no-build -- --environment Development --urls http://127.0.0.1:5328 --CheckInterruptedInterop true
```

Run `node checks/Reference/contracts.cjs` from the repository root in another terminal. Use `COMBINED_URL` for a different loopback address. Stop the fixture before running the standard EXP-016 combination on the same port. The suite also exercises `/transition-checks`, `/protected-moves` and `/dense-checks` on this host. See the [audit checks](docs/research/mvp-01-closeout.md#third-audit) for coverage and recovery limits.

## Regression fixtures and earlier decisions

The [historical fixture](experiments/Mvp01/) preserves the earlier lifecycle for EXP-003 through EXP-017 and EXP-019. EXP-004 through EXP-016 also import the earlier document workflow. The fixture shares Core and unchanged sources. The six shipping libraries and reference app have no dependency on it. Use [the current form suite](#form-contract-checks), [reference screens](#run-the-reference-application) and [boundary checks](#web-067-architecture-checks) for the revised API.

[EXP-019](docs/research/experiments/EXP-019-editor-identity.md#closure) is closed. The framework retains nested groups. The [renderer comparison](#run-exp-019) remains available for regression checks.

[EXP-018](docs/research/experiments/EXP-018-reflection-free-numbers.md) fixes [Core JSON number validation](#run-exp-018) when JSON reflection is disabled.

[EXP-017](docs/research/experiments/EXP-017-trimming.md) tests [trimmed callback forwarding](#run-exp-017) and first reproduced the Core layout-reading failure.

[EXP-016](docs/research/experiments/EXP-016-native-adapters.md) adds [native text and date adapters](src/Sivas.Personalization.Native/README.md) and tests [layout exchange with Radzen](#run-exp-016).

[EXP-015](docs/research/experiments/EXP-015-datepicker-delegation.md) verified historical [DatePicker delegation](#run-exp-015) with the old standalone fallback.

[EXP-014](docs/research/experiments/EXP-014-optional-popup-guard.md) extracts an [independent Layer 2 popup guard](#run-exp-014). The application retains input rules and business decisions.

[EXP-013](docs/research/experiments/EXP-013-unified-popups.md) tests [one application guard](#run-exp-013) across business operations, incoming layouts and live configuration. [EXP-012](docs/research/experiments/EXP-012-business-popups.md) compares [application protection for external popups](#run-exp-012) during business operations. [EXP-011](docs/research/experiments/EXP-011-continuous-editing.md) compares three ways to [deliver layouts while a screen stays editable](#run-exp-011). [EXP-010](docs/research/experiments/EXP-010-layout-readiness.md) tests [application readiness for incoming layouts](#run-exp-010) without either add-on. [EXP-009](docs/research/experiments/EXP-009-external-popups.md) tests generic protection for external calendars and lists in the [optional configurator](#run-exp-009). [EXP-008](docs/research/experiments/EXP-008-radzen-integration.md) tests the optional Radzen date picker in a [standalone order application](#run-exp-008). The [MVP closeout](docs/research/project-state.md#mvp-01-closeout) leaves future interaction library use open.

[EXP-007](docs/research/experiments/EXP-007-interaction-libraries.md#closure) is closed. The configurator keeps its native pointer handling. The [comparison host](#run-exp-007) retains all six drivers for regression checks. [EXP-006](docs/research/experiments/EXP-006-optional-configurator.md) makes the configurator optional. EXP-005 uses `SivasForm` for sales orders and a receiving checklist. EXP-004 preserves their first integration. EXP-003 preserves the first working layout editor. See the [design](docs/research/mvp-design.md), [Web requirements](docs/research/sivas-web-requirements.md) and [verification plan](docs/research/verification-plan.md).

[EXP-003 closeout](docs/research/experiments/EXP-003-live-configurator.md#closeout) · [EXP-004 results and integration cost](docs/research/experiments/EXP-004-application-integration.md) · [Acceptance criteria](docs/research/live-configurator-acceptance.md) · [Configurator implementation plan](docs/research/live-configurator-plan.md)

[Project state](docs/research/project-state.md) · [EXP-005 SivasForm plan](docs/research/proposals/EXP-005-sivas-form.md) · [Open questions](docs/research/open-questions.md) · [Native SIVAS requirements](docs/reference/sivas-personalization-requirements.md)

## Layer 3 Radzen library

The optional [Sivas.Personalization.Radzen Razor class library](src/Sivas.Personalization.Radzen/README.md) provides `SivasTextBox` and `SivasDatePicker`. A consumer can reference this project without an experiment or the configurator. The library brings in the Blazor framework, Core and Radzen.Blazor.

Build it independently using the .NET 10 SDK and the existing local NuGet cache. To produce a local package set, pack all three SIVAS libraries. Radzen.Blazor remains an external dependency.

```powershell
dotnet restore src/Sivas.Personalization.Radzen --source "$env:USERPROFILE\.nuget\packages" -p:NuGetAudit=false
dotnet build src/Sivas.Personalization.Radzen -c Release --no-restore
foreach ($project in 'Core', 'Blazor', 'Radzen') {
    dotnet pack "src/Sivas.Personalization.$project" -c Release --no-restore -o bin/Layer3
}
```

Keep the default `bin/` exclusion when packing. When reusing an isolated build, pass its exact `-p:OutputPath=bin/Verified/Release/net10.0/` to `dotnet pack --no-build` and use a fresh package directory. Overriding `BaseOutputPath` at pack time can include old build files from sibling directories.

## Run EXP-019

[Plan](docs/research/proposals/EXP-019-editor-identity.md) · [Results and limitations](docs/research/experiments/EXP-019-editor-identity.md) · [Form](experiments/EXP-019/Components/Workspace.razor) · [Browser checks](checks/EXP-019/browser.cjs)

Use Windows, the .NET 10 SDK, the existing NuGet cache, Node.js and Playwright. Set `PLAYWRIGHT_MODULE` to an existing Playwright module directory if needed. Set `CHROME_PATH` to use an existing Chrome executable. From the repository root, stage the private library copies before building. Repeat staging after source changes. The solution and packaged libraries exclude this comparison.

```powershell
node checks/EXP-019/stage.cjs
dotnet build obj/Exp019Lab/experiments/EXP-019 -c Release --source "$env:USERPROFILE\.nuget\packages" -p:NuGetAudit=false
node checks/EXP-019/browser.cjs
```

The runner starts and stops its own loopback server. A full run writes `results.json` and section screenshots under `obj/Exp019Lab/`. Expected observations include the flat layout overflowing and the focused field writing to the model. To repeat just the two event probes, run `node checks/EXP-019/browser.cjs editorState captureControl`.

For manual use, run `dotnet run --project obj/Exp019Lab/experiments/EXP-019 -c Release --no-build -- --environment Development --urls http://127.0.0.1:5349`. Open [the slot comparison](http://127.0.0.1:5349/slots/radzen). Choose `nested`, `flat` or `slots` as the first path segment and `native` or `radzen` as the second. Enter a memo and an invalid quantity such as `1.5`, tab out and select **Deliver**. Use **Move fields** for preview. The fixture deliberately permits draft changes. Use the automated probes for the focused-field comparison because a real button click can itself blur the input.

## Run EXP-018

[Plan](docs/research/proposals/EXP-018-reflection-free-numbers.md) · [Results](docs/research/experiments/EXP-018-reflection-free-numbers.md) · [Shared numeric checks](checks/Sivas.Personalization.Core.Checks/NumericJsonChecks.cs) · [Consumer](experiments/EXP-018/Program.cs)

Run the [ordinary Core suite](#run-the-core-checks) and these independent publish checks from the repository root. They use Windows x64, Node.js and the .NET 10 SDK with matching runtime and linker packages in the local NuGet cache.

```powershell
node checks/EXP-018/publish.cjs
node checks/EXP-017/publish.cjs
```

The [Core runner](checks/EXP-018/publish.cjs) requires all six numeric checks in both the untrimmed and fully trimmed application. It verifies the reflection setting, confirms removal of unused code and fails on any publish warning. The second command checks the 40% layout through all five existing callback variants. Neither command changes global JSON settings.

## Run EXP-017

[Plan](docs/research/proposals/EXP-017-trimming.md) · [Results and limitations](docs/research/experiments/EXP-017-trimming.md) · [Consumer](experiments/EXP-017/Program.cs) · [Publish checks](checks/EXP-017/publish.cjs)

Use Windows x64, the .NET 10 SDK, Node.js and an existing NuGet cache containing the matching Windows runtime packs and ILLink tasks. Run from the repository root. The command publishes into fresh, isolated directories under `bin/Exp017`, executes the published binaries and removes its own successful run. It uses `NUGET_PACKAGES` or the default user cache. No C++ or WebAssembly tools are needed.

```powershell
node checks/EXP-017/publish.cjs
```

The default run checks the current adapter with `direct` and the archived tracking experiment with `baseline`, `trimmed`, `typed`, `generated` and `json-control`. Pass variant names to select a subset. The [direct probe](checks/EXP-017/Direct.cs) requires a warning-free trimmed build, preserved callback tasks and correct payloads. The five historical variants still check layout import and [earlier linker diagnostics](docs/research/experiments/EXP-017-trimming.md#diagnostics).

For the ordinary .NET consumer after a Release solution build, run the following commands. Use [EXP-016](#run-exp-016) for the corresponding Interactive Server browser checks.

```powershell
& '.\experiments\EXP-017\bin\Release\net10.0\EXP-017.exe'
& '.\experiments\EXP-017\bin\Release\net10.0\EXP-017.exe' --layout
```

## Run EXP-016

[Plan](docs/research/proposals/EXP-016-native-adapters.md) · [Results and limits](docs/research/experiments/EXP-016-native-adapters.md) · [Native library](src/Sivas.Personalization.Native/README.md) · [Shared form](experiments/EXP-016.Shared/OrderForm.razor)

Build the four .NET 10 hosts and API checks with the existing local NuGet cache. Start each host in its own terminal.

```powershell
foreach ($project in 'experiments/EXP-016', 'experiments/EXP-016.Configured', 'experiments/EXP-016.Exchange', 'experiments/EXP-016.Combined', 'checks/Sivas.Personalization.Native.Checks') {
    dotnet restore $project --source "$env:USERPROFILE\.nuget\packages" -p:NuGetAudit=false
    dotnet build $project -c Release --no-restore
}

dotnet run --project experiments/EXP-016 -c Release --no-build -- --environment Development --urls http://127.0.0.1:5325
dotnet run --project experiments/EXP-016.Configured -c Release --no-build -- --environment Development --urls http://127.0.0.1:5326
dotnet run --project experiments/EXP-016.Exchange -c Release --no-build -- --environment Development --urls http://127.0.0.1:5327
dotnet run --project experiments/EXP-016.Combined -c Release --no-build -- --environment Development --urls http://127.0.0.1:5328
```

| Example | Without configurator | With configurator |
|---|---|---|
| A · Manual baseline | [Manual](http://127.0.0.1:5325/manual) | [Manual with tools](http://127.0.0.1:5326/manual) |
| B · Native adapters only | [Native](http://127.0.0.1:5325/) | [Native with tools](http://127.0.0.1:5326/) |
| C · Radzen | [Radzen](http://127.0.0.1:5327/radzen) | [Radzen with tools](http://127.0.0.1:5328/radzen) |
| D · Native text and Radzen date | [Mixed](http://127.0.0.1:5327/mixed) | [Mixed with tools](http://127.0.0.1:5328/mixed) |
| E · Reopen with another editor | [Exchange](http://127.0.0.1:5327/) | [Combined](http://127.0.0.1:5328/) |

In the combined host, enter personalization, move Delivery date to Shipping, set the width to 40% and save the layout. Reopen with Radzen and then Native. The field should keep its position and width. Paste the exported JSON into a second host and select **Apply layout**. Applying it should leave the layout write count at zero. Change the customer width, save and replay the result in the original host.

Select **Pause callbacks**, change a field and try Save. Finish the callback. Only an explicit retry should save. Compare [two independent forms](http://127.0.0.1:5326/pair) and [native date and attribute options](http://127.0.0.1:5326/options). On the options page, pause input and then keydown before completing either event. **Complete oldest event** releases one at a time. Save should stay blocked until both finish. The [audit regressions](docs/research/experiments/EXP-016-native-adapters.md#audit-follow-up) also cover command IDs, custom callbacks, valid saves and same-field replacement.

Use the [Chrome and Playwright setup](#run-exp-003) with all four hosts running. The negative compilation fixture requires the ordinary Release build. Append a case name such as `radzen-to-native` to target one browser case.

```powershell
$env:EXP_URL = "http://127.0.0.1:5325"
$env:CONFIGURED_URL = "http://127.0.0.1:5326"
$env:EXCHANGE_URL = "http://127.0.0.1:5327"
$env:COMBINED_URL = "http://127.0.0.1:5328"
& '.\checks\Sivas.Personalization.Native.Checks\bin\Release\net10.0\Sivas.Personalization.Native.Checks.exe'
node checks/EXP-016/dependencies.cjs
node checks/EXP-016/typed-layout.cjs
node checks/EXP-016/browser.cjs
```

Build and verify a local native package set independently in PowerShell 7.

```powershell
dotnet restore src/Sivas.Personalization.Native --source "$env:USERPROFILE\.nuget\packages" -p:NuGetAudit=false
dotnet build src/Sivas.Personalization.Native -c Release --no-restore
foreach ($project in 'Core', 'Blazor', 'Native') {
    dotnet pack "src/Sivas.Personalization.$project" -c Release --no-build -o bin/Exp016Packages
}
./checks/EXP-016/package.ps1
```

## Run EXP-015

[Plan](docs/research/proposals/EXP-015-datepicker-delegation.md) · [Results and limits](docs/research/experiments/EXP-015-datepicker-delegation.md) · [DatePicker](src/Sivas.Personalization.Radzen/README.md#optional-popup-guard) · [Browser contract](docs/research/scope-and-architecture.md#delegating-an-external-panel)

The four hosts use the [EXP-014 shipment](experiments/EXP-014.Shared/GuardedOrder.razor) with the [historical DatePicker](experiments/EXP-015.Shared/TrialDate.razor). Build with .NET 10 and the existing local NuGet cache. Start each host in its own terminal.

```powershell
foreach ($hostName in 'EXP-015', 'EXP-015.Configured', 'EXP-015.Fallback', 'EXP-015.Editor') {
    dotnet restore "experiments/$hostName" --source "$env:USERPROFILE\.nuget\packages" -p:NuGetAudit=false
    dotnet build "experiments/$hostName" -c Release --no-restore
}

dotnet run --project experiments/EXP-015 -c Release --no-build -- --environment Development --urls http://127.0.0.1:5321
dotnet run --project experiments/EXP-015.Configured -c Release --no-build -- --environment Development --urls http://127.0.0.1:5322
dotnet run --project experiments/EXP-015.Fallback -c Release --no-build -- --environment Development --urls http://127.0.0.1:5323
dotnet run --project experiments/EXP-015.Editor -c Release --no-build -- --environment Development --urls http://127.0.0.1:5324
```

| Calendar scenario | Without configurator | With configurator |
|---|---|---|
| B · Delegated | [Guard](http://127.0.0.1:5321/) | [Both](http://127.0.0.1:5322/) |
| C · No guard package | [Fallback](http://127.0.0.1:5323/) | [Editor](http://127.0.0.1:5324/) |
| D · Change at runtime | [Toggle](http://127.0.0.1:5321/dynamic) | [Toggle both](http://127.0.0.1:5322/dynamic) |
| E · Two owners on separate forms | [Mixed](http://127.0.0.1:5321/mixed) | [Mixed with tools](http://127.0.0.1:5322/mixed) |

A is the recorded [EXP-008 baseline](#run-exp-008). The current EXP-008 host uses the updated local fallback. In D, pause an operation, save and try to toggle protection. After release the switch should succeed without remounting the input. In E only the first form has a guard. The second keeps the local calendar safeguard. The trial DropDown has no local fallback.

Try [on-demand opening](http://127.0.0.1:5322/lazy) and [keyboard opening without a trigger button](http://127.0.0.1:5321/no-button) using Alt+Down. Also try `/inline`, `/calendar-only`, `/disabled`, `/readonly`, `/generic` or `/boundary`.

Use the [Chrome and Playwright setup](#run-exp-003) with all hosts running. The tests activate the panel without an outside click and observe which module intercepted the event. Append a case name such as `both-switch` to run a single case.

```powershell
$env:EXP_URL = "http://127.0.0.1:5321"
$env:CONFIGURED_URL = "http://127.0.0.1:5322"
$env:FALLBACK_URL = "http://127.0.0.1:5323"
$env:EDITOR_URL = "http://127.0.0.1:5324"
node checks/EXP-015/dependencies.cjs
node checks/EXP-015/browser.cjs
```

Use PowerShell 7 to verify the current packages after the Release solution build. The Radzen package must contain no adapter script.

```powershell
foreach ($project in 'Core', 'Blazor', 'Radzen', 'Configurator', 'PopupGuard') {
    dotnet pack "src/Sivas.Personalization.$project" -c Release --no-build -o bin/Exp015Packages
}
./checks/EXP-015/packages.ps1
```

## Run EXP-014

[Plan](docs/research/proposals/EXP-014-optional-popup-guard.md) · [Results and limits](docs/research/experiments/EXP-014-optional-popup-guard.md) · [Library usage](src/Sivas.Personalization.PopupGuard/README.md) · [Shared shipment](experiments/EXP-014.Shared/GuardedOrder.razor)

The four .NET 10 hosts share a shipment form and thin trial editors. Build them with the existing local NuGet cache.

```powershell
foreach ($hostName in 'EXP-014.Foundation', 'EXP-014', 'EXP-014.Editor', 'EXP-014.Configured') {
    dotnet restore "experiments/$hostName" --source "$env:USERPROFILE\.nuget\packages" -p:NuGetAudit=false
    dotnet build "experiments/$hostName" -c Release --no-restore
}
```

Start each host in its own terminal. The dynamic case shares the combined host.

```powershell
dotnet run --project experiments/EXP-014.Foundation -c Release --no-build -- --environment Development --urls http://127.0.0.1:5319
dotnet run --project experiments/EXP-014 -c Release --no-build -- --environment Development --urls http://127.0.0.1:5317
dotnet run --project experiments/EXP-014.Editor -c Release --no-build -- --environment Development --urls http://127.0.0.1:5320
dotnet run --project experiments/EXP-014.Configured -c Release --no-build -- --environment Development --urls http://127.0.0.1:5318
```

| Variant | PopupGuard | Configurator |
|---|---|---|
| [A · Foundation](http://127.0.0.1:5319/) | Absent | Absent |
| [B · Guard](http://127.0.0.1:5317/) | Active | Absent |
| [C · Editor](http://127.0.0.1:5320/) | Absent | Active |
| [D · Combined](http://127.0.0.1:5318/) | Active | Active |
| [E · Dynamic](http://127.0.0.1:5318/dynamic) | Switchable | Switchable |

A and C are controls with no detached-panel protection. In E, select Pause operation and save. Try toggling protection while the form is busy and again after release. Changes should be refused while busy. Compare [direct delivery](http://127.0.0.1:5317/) with the [business boundary](http://127.0.0.1:5317/boundary). The [generic case](http://127.0.0.1:5318/generic) omits both shipment input scripts.

Use the [Chrome and Playwright setup](#run-exp-003) with all four hosts running. The browser checks include panel activation without an outside click. Append a case name such as `detach-list-locked` to target one case.

```powershell
$env:EXP_URL = "http://127.0.0.1:5317"
$env:CONFIGURED_URL = "http://127.0.0.1:5318"
$env:FOUNDATION_URL = "http://127.0.0.1:5319"
$env:EDITOR_URL = "http://127.0.0.1:5320"
node checks/EXP-014/dependencies.cjs
node checks/EXP-014/browser.cjs
```

To build a local package set for the guard independently of the experiments, use the .NET 10 SDK and PowerShell 7.

```powershell
dotnet restore src/Sivas.Personalization.PopupGuard --source "$env:USERPROFILE\.nuget\packages" -p:NuGetAudit=false
dotnet build src/Sivas.Personalization.PopupGuard -c Release --no-restore
foreach ($project in 'Core', 'Blazor', 'PopupGuard') {
    dotnet pack "src/Sivas.Personalization.$project" -c Release --no-build -o bin/Exp014Packages
}
./checks/EXP-014/package.ps1
```

## Run EXP-013

[Plan](docs/research/proposals/EXP-013-unified-popups.md) · [Results and limits](docs/research/experiments/EXP-013-unified-popups.md) · [Guard](experiments/EXP-013/Components/PopupGuard.razor) · [Shipment](experiments/EXP-013/Components/GuardedOrder.razor)

With .NET 10 and the existing local NuGet cache, build both hosts. Start each in a separate terminal.

```powershell
dotnet restore experiments/EXP-013 --source "$env:USERPROFILE\.nuget\packages" -p:NuGetAudit=false
dotnet restore experiments/EXP-013.Configured --source "$env:USERPROFILE\.nuget\packages" -p:NuGetAudit=false
dotnet build experiments/EXP-013 -c Release --no-restore
dotnet build experiments/EXP-013.Configured -c Release --no-restore
dotnet run --project experiments/EXP-013 -c Release --no-build -- --environment Development --urls http://127.0.0.1:5315
```

```powershell
dotnet run --project experiments/EXP-013.Configured -c Release --no-build -- --environment Development --urls http://127.0.0.1:5316
```

| Variant | Direct delivery | Wait for a business operation |
|---|---|---|
| A · Standalone | [Shipment](http://127.0.0.1:5315/) | [Boundary](http://127.0.0.1:5315/boundary) |
| B · Standard configurator | [Shipment](http://127.0.0.1:5316/) | [Boundary](http://127.0.0.1:5316/boundary) |
| C · Dynamic configurator | [Toggle](http://127.0.0.1:5316/dynamic) | [Toggle with boundary](http://127.0.0.1:5316/dynamic-boundary) |

Choose Move date and compare when the field moves to Dispatch. In the boundary view, save or discard first. In the dynamic view, start personalization, move a field and remove the configurator before saving the layout. The change should roll back. Add the configurator again and check that the editors remain usable. Try [two independent forms](http://127.0.0.1:5316/pair) or [on-demand calendar creation](http://127.0.0.1:5315/lazy).

Use the [Chrome and Playwright setup](#run-exp-003) with both hosts running. The tests can trigger operations without dismissing the popup by clicking elsewhere. Pass a case name such as `toggle-during-save-list` to run a single scenario.

```powershell
$env:EXP_URL = "http://127.0.0.1:5315"
$env:CONFIGURED_URL = "http://127.0.0.1:5316"
node checks/EXP-013/dependencies.cjs
node checks/EXP-013/browser.cjs
```

## Run EXP-012

[Plan](docs/research/proposals/EXP-012-business-popups.md) · [Results and limits](docs/research/experiments/EXP-012-business-popups.md) · [Application policy](experiments/EXP-012/Components/BusinessForm.razor.cs)

Use the .NET 10 SDK and the existing local NuGet cache.

```powershell
dotnet restore experiments/EXP-012 --source "$env:USERPROFILE\.nuget\packages" -p:NuGetAudit=false
dotnet build experiments/EXP-012 -c Release --no-restore
dotnet run --project experiments/EXP-012 -c Release --no-build -- --environment Development --urls http://127.0.0.1:5314
```

Compare [A · Replace](http://127.0.0.1:5314/), [B · Refuse](http://127.0.0.1:5314/refuse) and [C · Protect](http://127.0.0.1:5314/protect). Set the outcome to Failure, choose Pause operation, type an incomplete date and choose Discard. Release the operation and compare the date and validation message. Try [on-demand calendar creation](http://127.0.0.1:5314/lazy) and [two forms](http://127.0.0.1:5314/pair).

Use the [Chrome and Playwright setup](#run-exp-003) and [start EXP-009](#run-exp-009) on port 5311 for the shipped calendar baseline. The tests submit without an outside click and intercept browser acquisition to exercise events that are hard to time manually. Reproductions of known gaps are reported separately. Pass a case name such as `protect-list-acquire` for one check.

```powershell
$env:EXP_URL = "http://127.0.0.1:5314"
$env:BASELINE_URL = "http://127.0.0.1:5311"
node checks/EXP-012/dependencies.cjs
node checks/EXP-012/browser.cjs
```

## Run EXP-011

[Plan](docs/research/proposals/EXP-011-continuous-editing.md) · [Results and limits](docs/research/experiments/EXP-011-continuous-editing.md) · [Application policy](experiments/EXP-011/Components/ContinuousForm.Delivery.cs)

Use the .NET 10 SDK and the existing local NuGet cache.

```powershell
dotnet restore experiments/EXP-011 --source "$env:USERPROFILE\.nuget\packages" -p:NuGetAudit=false
dotnet build experiments/EXP-011 -c Release --no-restore
dotnet run --project experiments/EXP-011 -c Release --no-build -- --environment Development --urls http://127.0.0.1:5313
```

Open [A · Business](http://127.0.0.1:5313/). Request Layout 1, Layout 3 and then Layout 2. Edit the reference and save. Delivery date moves into Dispatch at 30% width. Continue editing the same shipment. Discard or successful navigation can also release a pending layout.

Compare [B · Interaction](http://127.0.0.1:5313/interaction), [C · Explicit](http://127.0.0.1:5313/explicit) and [two independent forms](http://127.0.0.1:5313/pair). On a clean idle form, B applies automatically and C waits for Apply latest layout. The browser checks deliver revisions without clicking away from the editor.

Use the [Chrome and Playwright setup](#run-exp-003) in another terminal. For the timing comparison only, also [start EXP-010](#run-exp-010) on port 5312. Run timing separately from other suites.

```powershell
$env:EXP_URL = "http://127.0.0.1:5313"
node checks/EXP-011/dependencies.cjs
node checks/EXP-011/browser.cjs
$env:REVIEW_URL = "http://127.0.0.1:5312"
node checks/EXP-011/timing.cjs
```

## Run EXP-010

[Plan](docs/research/proposals/EXP-010-layout-readiness.md) · [Results and limits](docs/research/experiments/EXP-010-layout-readiness.md) · [Readiness contract](experiments/Mvp01/Sivas.Personalization.Blazor/ILayoutReadiness.cs)

Use the .NET 10 SDK and the existing local NuGet cache. The application references Blazor and Radzen.Blazor 13.6.1 and links the same two trial components as EXP-009. Neither the configurator nor the Radzen integration library is referenced.

```powershell
dotnet restore experiments/EXP-010 --source "$env:USERPROFILE\.nuget\packages" -p:NuGetAudit=false
dotnet build experiments/EXP-010 -c Release --no-restore
dotnet run --project experiments/EXP-010 -c Release --no-build -- --environment Development --urls http://127.0.0.1:5312
```

Open [the shipment](http://127.0.0.1:5312/). While editing, choose Layout 1, Layout 3 and then Layout 2. Change the carrier and save. In Review, Delivery date moves to Dispatch at 30% width. Choose Edit shipment to resume. Repeat with Keep editing after Save. The layout waits until the application actually reaches Review.

Compare [existing editor readiness](http://127.0.0.1:5312/editor), [a one-time check](http://127.0.0.1:5312/check), [the unguarded baseline](http://127.0.0.1:5312/control) and [two forms](http://127.0.0.1:5312/pair). The browser tests pause individual browser operations to expose races that ordinary clicks may miss.

Use the [Chrome and Playwright setup](#run-exp-003) in another terminal. The runner reports four known limitations separately as reproductions. Pass a test name such as `reserve-release` to run a single case.

```powershell
$env:EXP_URL = "http://127.0.0.1:5312"
node checks/EXP-010/dependencies.cjs
node checks/EXP-010/browser.cjs
```

## Run EXP-009

[Plan](docs/research/proposals/EXP-009-external-popups.md) · [Results and limitations](docs/research/experiments/EXP-009-external-popups.md) · [Prototype configurator](experiments/EXP-009.Configurator/PopupActions.razor)

Use the .NET 10 SDK and the same cached dependencies as EXP-008. The standalone experiment references the default configurator and Radzen library. The prototype is a separate optional Razor class library.

```powershell
dotnet restore experiments/EXP-009 --source "$env:USERPROFILE\.nuget\packages" -p:NuGetAudit=false
dotnet build experiments/EXP-009 -c Release --no-restore
dotnet run --project experiments/EXP-009 -c Release --no-build -- --environment Development --urls http://127.0.0.1:5311
```

Open [the trial](http://127.0.0.1:5311/), expand Delivery date or Carrier and enter personalization. Try moving a field, saving the layout and reopening it. Compare [two forms](http://127.0.0.1:5311/pair), [lazy rendering](http://127.0.0.1:5311/lazy), [the existing calendar](http://127.0.0.1:5311/baseline), [stock editing](http://127.0.0.1:5311/control) and [no configurator](http://127.0.0.1:5311/plain). Controls for pausing Save, changing the record and withdrawing the editor use in-memory data.

Use the [Chrome and Playwright setup](#run-exp-003) in a second terminal. The browser runner bypasses normal outside-click dismissal to exercise the exact lock boundary. It reports known gaps as reproductions separately from acceptance cases. Pass a case name such as `list-filter` to run a single check.

```powershell
$env:EXP_URL = "http://127.0.0.1:5311"
node checks/EXP-009/dependencies.cjs
node checks/EXP-009/browser.cjs
```

## Run EXP-008

[Integration plan](docs/research/proposals/EXP-008-radzen-integration.md) · [Results and limits](docs/research/experiments/EXP-008-radzen-integration.md)

Use the .NET 10 SDK and the existing local NuGet cache with Radzen.Blazor 13.6.1.

```powershell
dotnet restore experiments/EXP-008 --source "$env:USERPROFILE\.nuget\packages" -p:NuGetAudit=false
dotnet build experiments/EXP-008 -c Release --no-restore
dotnet run --project experiments/EXP-008 -c Release --no-build -- --environment Development --urls http://127.0.0.1:5310
```

Compare [Radzen](http://127.0.0.1:5310/) and [native](http://127.0.0.1:5310/native) delivery dates. Try an incomplete date, Keep editing and a calendar correction. Save the order, move Delivery date to Shipping, save the layout and reopen the picker with Alt+Down. Experiment controls expose delayed callbacks, incoming layouts, replay and record replacement. [Two forms](http://127.0.0.1:5310/pair) exercises isolation. The [unadapted control](http://127.0.0.1:5310/control) deliberately reproduces unsafe behavior with in-memory data.

The [order](experiments/EXP-008/Components/DeliveryOrder.razor) imports `Sivas.Personalization.Radzen` and uses the [host's Radzen assets](experiments/EXP-008/Components/App.razor). The adapter supplies the label, input, validation message and popup handling.

```razor
<SivasDatePicker TValue="DateTime?" Id="deliveryDate" Label="Delivery date"
                 WidthPercent="50" MinWidthPercent="25" MaxWidthPercent="75" CanMove
                 DateFormat="yyyy-MM-dd" AllowInput AllowClear="@(!_readOnly)"
                 Culture="System.Globalization.CultureInfo.InvariantCulture"
                 ReadOnly="_readOnly" Disabled="_disabled"
                 @bind-Value:get="_draft.DeliveryDate" @bind-Value:set="SetDeliveryDate" />
```

Compare the [strict order](http://127.0.0.1:5310/) and [vendor defaults](http://127.0.0.1:5310/default) with the [two plain controls](http://127.0.0.1:5310/date-policies). Type `2026-1` and press Tab. The order's [application component](experiments/EXP-008/Components/OrderDateRule.razor) preserves the rejected text. The default picker accepts January 1. Both use the same adapter.

Use the [Chrome and Playwright setup](#run-exp-003) in a second terminal. The control runner reproduces a popup lock failure and the picker’s default date normalization. [WEB-074](docs/research/experiments/EXP-008-radzen-integration.md#web-069-through-web-074-results) leaves the interpretation of that date to the application. Count these observations separately from the acceptance checks.

```powershell
$env:EXP_URL = "http://127.0.0.1:5310"
node checks/EXP-008/dependencies.cjs
node checks/EXP-008/control.cjs
node checks/EXP-008/integration.cjs
node checks/EXP-008/popup.cjs
node checks/EXP-008/readiness.cjs
node checks/EXP-008/policy.cjs
```

The [audit checks](docs/research/experiments/EXP-008-radzen-integration.md#audit-regressions) exercise the earlier [editor readiness fixture](experiments/Mvp01/). To run a second Release build while another demo is open, set `$env:BaseOutputPath = "bin/Verified/"` for the build and dependency checks and launch the generated hosts from their own project directories on separate ports.

## WEB-067 architecture checks

[Acceptance](docs/research/acceptance-criteria.md#architectural-separation) · [Results and limitations](docs/research/experiments/EXP-008-radzen-integration.md#web-067-audit)

The [WEB-069 through WEB-074 checks](docs/research/experiments/EXP-008-radzen-integration.md#web-069-through-web-074-results) record the original evidence. Current checks enforce independent use, the typed API, direct callback forwarding, script-free adapters and application-owned readiness. The compiler check expects only the type mismatch in the opt-in invalid example. Run it before launching the test hosts.

Build all six shipping consumers with the existing .NET 10 SDK and local cache. The [graph check](checks/WEB-067/dependencies.cjs) checks each resolved project path under `src`, compares the compiled DLLs with the shipping outputs and checks Release assets and source boundaries. The [Native-only](checks/WEB-067/NativeOnly/) and [Native with configurator](checks/WEB-067/NativeConfigured/) hosts use the [same fields](checks/WEB-067/NativeOrder.razor) without Radzen or PopupGuard. The existing ConfiguratorOnly host exercises plain Blazor content. See the [Layer 3 and Layer 4 audit](docs/research/application-readiness.md#layer-3-and-layer-4-audit).

```powershell
dotnet restore Sivas.Personalization.slnx --source "$env:USERPROFILE\.nuget\packages" -p:NuGetAudit=false
dotnet build Sivas.Personalization.slnx -c Release --no-restore
node checks/WEB-067/dependencies.cjs
dotnet run --project checks/Sivas.Personalization.Radzen.Checks -c Release --no-build
node checks/WEB-067/typed-layout.cjs
```

Start [EXP-003](#run-exp-003) and [EXP-008](#run-exp-008) for the historical comparisons. Run each shipping test host in its own terminal.

```powershell
dotnet run --project checks/WEB-067/ConfiguratorOnly -c Release --no-build -- --environment Development --urls http://127.0.0.1:5369
dotnet run --project checks/WEB-067/RadzenOnly -c Release --no-build -- --environment Development --urls http://127.0.0.1:5370
dotnet run --project checks/WEB-067/BlazorOnly -c Release --no-build -- --environment Development --urls http://127.0.0.1:5371
dotnet run --project checks/WEB-067/Combined -c Release --no-build -- --environment Development --urls http://127.0.0.1:5372
dotnet run --project checks/WEB-067/NativeOnly -c Release --no-build -- --environment Development --urls http://127.0.0.1:5373
dotnet run --project checks/WEB-067/NativeConfigured -c Release --no-build -- --environment Development --urls http://127.0.0.1:5374
```

Use the [Chrome and Playwright setup](#run-exp-003) to run the [handoff and standalone checks](checks/WEB-067/browser.cjs). Override the addresses when using alternate loopback ports.

```powershell
$env:EXP_URL = "http://127.0.0.1:5310"
$env:STANDALONE_URL = "http://127.0.0.1:5187"
$env:CONFIGURATOR_ONLY_URL = "http://127.0.0.1:5369"
$env:RADZEN_ONLY_URL = "http://127.0.0.1:5370"
$env:BLAZOR_ONLY_URL = "http://127.0.0.1:5371"
$env:CURRENT_COMBINED_URL = "http://127.0.0.1:5372"
$env:NATIVE_ONLY_URL = "http://127.0.0.1:5373"
$env:NATIVE_CONFIGURED_URL = "http://127.0.0.1:5374"
node checks/WEB-067/browser.cjs
node checks/EXP-008/integration.cjs native-pendingChange radzen-pendingChange nativeReplacement
```

The last three cases are also part of the full EXP-008 integration runner. [EXP-006](#separation-checks) retains the historical workflow comparison.

## Run EXP-007

[Comparison plan](docs/research/proposals/EXP-007-interaction-libraries.md) · [Decision and results](docs/research/experiments/EXP-007-interaction-libraries.md#closure)

This separate host reuses EXP-005's pages. Only EXP-007 needs the JavaScript packages. When the pinned modules are already staged under `experiments/EXP-007/wwwroot/vendor`, skip the first four commands. Otherwise, with installation approval, use the existing pnpm runtime to restore the locked dependencies. Stage them before building so the static asset manifest includes the browser modules. The recorded versions were Node 24.24.0 and pnpm 11.25.0.

```powershell
Push-Location experiments/EXP-007
pnpm.cmd install --frozen-lockfile --ignore-scripts
node prepare.mjs
Pop-Location
dotnet restore Sivas.Personalization.slnx --source "$env:USERPROFILE\.nuget\packages" -p:NuGetAudit=false
dotnet build Sivas.Personalization.slnx -c Release --no-restore
dotnet run --project experiments/EXP-007 -c Release --no-build -- --environment Development --urls http://127.0.0.1:5307 --Variant baseline
```

Open [Baseline](http://127.0.0.1:5307/?variant=baseline), [A · interact.js](http://127.0.0.1:5307/?variant=a) or [B · Hybrid](http://127.0.0.1:5307/?variant=b). Select Personalize, drag a field by its body, resize from the right and try the arrow keys. The top selector reloads the document and resets the lab session. The embedded page still labels its original EXP-005 fixture. The command-line variant applies to URLs without a selector.

The [projected-target comparison](docs/research/experiments/EXP-007-interaction-libraries.md#projected-insertion-targets) adds [Native](http://127.0.0.1:5307/?variant=native), [Zones](http://127.0.0.1:5307/?variant=zones) (interact.js) and [Virtual](http://127.0.0.1:5307/?variant=virtual) (dnd-kit alone). These share the same Layer 1 choices and use native pointer input, keyboard and resize. The library comparison concerns target selection. Keep the two original drivers for the historical input comparison.

Use the [Chrome and Playwright setup](#run-exp-003) in a second terminal. The following runners switch variants themselves. Run measurements one at a time after the browser suites finish. Use the same Release host and viewport for each variant.

```powershell
$env:EXP_URL = "http://127.0.0.1:5307"
node checks/EXP-007/footprint.cjs
node checks/EXP-007/isolation.cjs
node checks/EXP-007/keyboard.cjs
node checks/EXP-007/isolation.cjs --projected
node checks/EXP-007/keyboard.cjs --projected
node checks/EXP-007/placement.cjs

# Historical rotation, then one complete four-driver rotation per editor path.
$env:EXP_ROUNDS = "3"
node checks/EXP-007/compare.cjs
$env:EXP_ROUNDS = "4"
node checks/EXP-007/compare.cjs --projected
node checks/EXP-007/dense.cjs
Remove-Item Env:EXP_ROUNDS
```

For each `--Variant` value (`baseline`, `a`, `b`, `native`, `zones`, `virtual`), start a fresh EXP-007 server, point `EXP_URL` to it and run the 12 browser commands under [EXP-005](#run-exp-005) followed by both [combined checks](#separation-checks) with `--combined`. Keep the EXP-007 URL for all 14 commands. This exercises the default variant on every route. The existing [full regression suite](#separation-checks) also runs on the original hosts.

## Run EXP-006

The [consumer](experiments/EXP-006/EXP-006.csproj) references only the Blazor library. It includes a form using saved preferences and a second instance with a [compact editor](experiments/EXP-006/Components/CompactEditor.razor). Both use the same [order declaration](experiments/EXP-006/Components/ConsumerOrder.razor). Use the .NET 10 SDK.

```powershell
dotnet restore experiments/EXP-006 --source "$env:USERPROFILE\.nuget\packages" -p:NuGetAudit=false
dotnet run --project experiments/EXP-006 -c Release --no-restore -- --environment Development --urls http://127.0.0.1:5206
```

Open [the orders](http://127.0.0.1:5206/). Type in the first customer field, then receive the 40% layout. It waits until the order is saved. In the compact editor, try Half width, Cancel and Apply.

### Enable the default editor

Forms without a `Configurator` parameter apply saved layouts and incoming updates. To migrate an existing interactive form, reference [Sivas.Personalization.Configurator](src/Sivas.Personalization.Configurator/Sivas.Personalization.Configurator.csproj), import `Sivas.Personalization.Configurator` in `_Imports.razor` and add `Configurator="@SivasConfigurator.Default"`. The add-on depends on the Blazor library. Keep the host's bundled stylesheet and static assets enabled. No page script or service registration is required.

```razor
<SivasForm @key="@Order.Id" EditContext="@Context" Initial="@Preferences"
           OnValidSubmit="SaveAsync" CanPersonalize="CanPersonalize"
           Configurator="@SivasConfigurator.Default" OnLayoutChanged="SavePreferencesAsync">
    @OrderFields
</SivasForm>
```

For consumption only omit `CanPersonalize`, `Configurator` and `OnLayoutChanged`. The permission check applies to preview entry. The application schedules direct delivery. Use a stable editor definition per form. Changing the definition cancels an active preview. Editor authors should use the current command handle and rebind view subscriptions on change. See the [current markup](samples/Sivas.Personalization.Reference/Components/Workspace.razor) and [public contract](docs/research/scope-and-architecture.md#public-editor-contract).

### Separation checks

Run the dependency check against the EXP-006 Release output. With the [Chrome and Playwright setup](#run-exp-003), run the consumer cases against EXP-006. Run [EXP-005](#run-exp-005) for the combined cases, which exercise [two instances with independent opt-ins](http://127.0.0.1:5196/optional).

```powershell
node checks/EXP-006/dependencies.cjs
$env:EXP_URL = "http://127.0.0.1:5206"
node checks/EXP-006/separation.cjs
node checks/EXP-006/audit.cjs
$env:EXP_URL = "http://127.0.0.1:5196"
node checks/EXP-006/separation.cjs --combined
node checks/EXP-006/audit.cjs --combined
```

[Editor lifetime checks](http://127.0.0.1:5206/editor-checks) exercise delayed commands, reentrant callbacks and external updates. [Compact editor checks](http://127.0.0.1:5206/compact-checks) mount two independent instances. The combined checks use the optional editor, target order and custom checklist pages. See the [audit findings and fixes](docs/research/experiments/EXP-006-optional-configurator.md#audit-regressions).

For the full regression run, build the Release solution from the existing package cache, then run [Core](#run-the-core-checks), [EXP-005](#run-exp-005), [EXP-004](#run-exp-004) and [EXP-003](#run-exp-003) against their respective hosts. Set `EXP_URL` to the matching loopback URL before each suite.

## Run EXP-005

Use .NET 10 with Radzen.Blazor 13.6.1 and its dependencies already cached. See the [experiment report](docs/research/experiments/EXP-005-sivas-form.md) for results, limits and integration costs.

```powershell
dotnet restore experiments/EXP-005 --source "$env:USERPROFILE\.nuget\packages" -p:NuGetAudit=false
dotnet build experiments/EXP-005 -c Release --no-restore
dotnet run --project experiments/EXP-005 -c Release --no-build -- --environment Development --urls http://127.0.0.1:5196
```

| Page | Try |
|---|---|
| [Target API](http://127.0.0.1:5196/target) | Open Personalize, resize a field and save the layout. Compare the JSON and separate save counters. |
| [Order](http://127.0.0.1:5196/) and [checklist](http://127.0.0.1:5196/checklist) | Edit a field, request personalization and choose Save, Discard or Keep editing. |
| [Custom checklist](http://127.0.0.1:5196/checklist/custom) | Change a note and use the application's batch review. Pause or reject the parent commit in Experiment controls. |
| [Block-only order](http://127.0.0.1:5196/order/block) and [checklist](http://127.0.0.1:5196/checklist/block) | Request entry with changes, finish editing through the ordinary controls and try again. |
| [Mixed workflows](http://127.0.0.1:5196/mixed) | Resolve one screen while the other has a pending decision. |

The [target markup](experiments/EXP-005/Components/Pages/Target.razor) and [batch example](experiments/EXP-005/Components/Pages/Checklist.razor.cs) now use the historical `DocumentForm`. Its acknowledgement and prompt types are test fixtures. Use [the migration guide](docs/research/application-readiness.md) for new screens.

With the [existing Chrome and Playwright setup](#run-exp-003), run the inherited and new checks against that host from a second terminal.

```powershell
$env:EXP_URL = "http://127.0.0.1:5196"
node checks/EXP-003/browser.cjs
node checks/EXP-004/business.cjs
node checks/EXP-004/guard.cjs
node checks/EXP-004/workflow.cjs
node checks/EXP-004/checklist.cjs
node checks/EXP-004/audit.cjs
node checks/EXP-005/target.cjs
node checks/EXP-005/decisions.cjs
node checks/EXP-005/batch.cjs
node checks/EXP-005/block.cjs
node checks/EXP-005/stale.cjs
node checks/EXP-005/navigation.cjs
```

## Run EXP-004

Use .NET 10 and the same locally cached Radzen dependencies as EXP-003. The plain EXP-004 commit is `995e4b1`. See the [integration results](docs/research/experiments/EXP-004-application-integration.md) for the page diff and remaining overhead.

```powershell
dotnet restore experiments/EXP-004 --source "$env:USERPROFILE\.nuget\packages" -p:NuGetAudit=false
dotnet build experiments/EXP-004 -c Release --no-restore
dotnet run --project experiments/EXP-004 -c Release --no-build -- --environment Development --urls http://127.0.0.1:5188
```

Open [the order form](http://127.0.0.1:5188/) or [the receiving checklist](http://127.0.0.1:5188/checklist). The [paired screens](http://127.0.0.1:5188/paired) and [two-order fixture](http://127.0.0.1:5188/isolation) exercise separate sessions. In the checklist, change a note, pause the business save in Experiment controls, then request Personalize and Save checklist. Preview must wait for Complete save.

The first unprefixed form to attach keeps its IDs until removal. Additional forms receive unique generated prefixes even when mounted above it. For stable selectors across mounts, set an explicit, unique `IdPrefix` on each additional instance, as in `<Home IdPrefix="second-" />`. Use the owner's `DomId` for custom HTML IDs and their label or ARIA references. Keep layout keys unchanged so the same JSON works on every instance.

Run these in a second terminal with the existing Chrome and Playwright setup described under [EXP-003](#run-exp-003). The last command deliberately runs the unmodified EXP-003 scenarios against EXP-004.

```powershell
$env:EXP_URL = "http://127.0.0.1:5188"
node checks/EXP-004/business.cjs
node checks/EXP-004/guard.cjs
node checks/EXP-004/workflow.cjs
node checks/EXP-004/checklist.cjs
node checks/EXP-004/audit.cjs
node checks/EXP-003/browser.cjs
```

## Run the Core checks

The [Core library](src/Sivas.Personalization.Core/) and [check runner](checks/Sivas.Personalization.Core.Checks/) use the .NET 10 SDK with no third-party packages. Run from the repository root.

```powershell
dotnet build checks/Sivas.Personalization.Core.Checks -c Release
dotnet run --project checks/Sivas.Personalization.Core.Checks -c Release --no-build
```

The runner loads the [seven datasets](experiments/EXP-003/Datasets/) from its output directory and exits with a nonzero status on failure. [EXP-003 Core results](docs/research/experiments/EXP-003-core.md) cover data resolution. The [Layer 1 review](docs/research/project-state.md#layer-1-verification) covers stale input detection and [width export](docs/research/proposals/personalization-v1.md#exporting-widths). The [planned sizing options](docs/research/sivas-web-requirements.md#planned-sizing) require no JSON migration.

## Run EXP-003

**No dirty state during personalization.** The [experiment](docs/research/experiments/EXP-003-live-configurator.md) uses stock Blazor numeric input. The [mid-edit implementation](docs/research/experiments/EXP-003-blazor.md#research-baseline) and its original checks remain available at `b2c3c65`.

The [experiment host](experiments/EXP-003/) uses Interactive Server with prerendering disabled. It uses Radzen.Blazor 13.6.1 through the [Layer 3 library](#layer-3-radzen-library). The [Blazor library](src/Sivas.Personalization.Blazor/) has no vendor dependency. With the .NET 10 SDK and the experiment dependencies already in the local NuGet cache, run from the repository root. The first command prepares a fresh checkout from that cache.

```powershell
dotnet restore experiments/EXP-003 --source "$env:USERPROFILE\.nuget\packages" -p:NuGetAudit=false
dotnet run --project experiments/EXP-003 --configuration Release --no-restore -- --environment Development --urls http://127.0.0.1:5187
```

Open [the layout playground](http://127.0.0.1:5187). Select **Use Radzen for carrier** to compare the composed control.

1. Edit a value and request **Personalize**, a dataset, **Reset layout** or Alt+1 through Alt+7. Pending edits require **Save order**, **Discard changes** or **Keep editing**. Invalid or failed saves leave the form editable.
2. In preview, click a field or use Tab and Enter. Change a property in the panel, drag the field to reorder or move between groups, or drag its right edge to resize. Drop on a group heading for automatic placement. Alt + Left or Right resizes by one point. Alt + Up or Down reorders. Escape abandons a drag.
3. **Download** saves the generated JSON. To reapply it, paste it into **Import JSON** and choose **Load JSON**. **Reset layout** previews application defaults. **Save layout** accepts the preview in memory. **Cancel** restores the entry preferences under current rules.
4. Use **Experiment controls** to simulate a failed or paused order save, permission changes and external layouts. A waiting layout applies after the order is settled and preview ends. Reloading starts a fresh experiment.

The [browser checks](checks/EXP-003/browser.cjs) use Node.js and an existing Playwright installation. In a second terminal, run `node checks/EXP-003/browser.cjs`. Set `PLAYWRIGHT_MODULE` to an existing Playwright module directory if it is outside Node's search path. Set `CHROME_PATH` to an existing Chrome executable to use it instead of Playwright's browser. The runner defaults to the loopback address above. Pass a scenario name such as `GuardedEntry` to run a single editor case on both paths.

The [mode checks](checks/EXP-003/mode.cjs) and [audit checks](checks/EXP-003/audit.cjs) use the same runner. Try `node checks/EXP-003/browser.cjs InvalidEntry PreviewBarrier ResetPreview DeferredLayout EditableHostGuard`. The [registration page](http://127.0.0.1:5187/registration-checks) deliberately catches and logs developer errors for `NestedDeclarations` and `EditableHostGuard`.

To check the [declaration order cache](docs/research/experiments/EXP-003-blazor.md#declaration-order-cache), run `node checks/EXP-003/browser.cjs DeclarationOrderCache StructuralOrderChanges PendingOrderRead`. The checks count order reads during edits and structural changes, and exercise delayed replies.

For a mixed session run `node checks/EXP-003/browser.cjs MixedSession LateDrop`. See the [live editing results](docs/research/experiments/EXP-003-live-configurator.md), [clean-entry baseline](docs/research/experiments/EXP-003-personalization-mode.md) and [comparison baselines](docs/research/verification-plan.md#implementation-overhead).

## Historical demo

The [archived solution](archive/attribute-demo/README.md) contains the HTML and Radzen feasibility demo, resolver, datasets, checks and run instructions. [EXP-001](docs/research/experiments/EXP-001-dataset-switching.md) and [EXP-002](docs/research/experiments/EXP-002-existing-form-integration.md) document what the `@attributes` approach achieved and where it required changes to the parent form. The [original proposal](docs/research/proposals/functional-specification.md) remains available for context.
