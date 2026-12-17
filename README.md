# SIVAS Web personalization

**MVP 01 · Live form layout** — EXP-003 lets users resize, reorder and move existing fields, then export or reapply JSON v1. See the [design](docs/research/mvp-design.md), [Web requirements](docs/research/sivas-web-requirements.md) and [verification plan](docs/research/verification-plan.md).

[EXP-003 closeout](docs/research/experiments/EXP-003-live-configurator.md#closeout) · [EXP-004 integration proposal](docs/research/proposals/EXP-004-application-integration.md) · [Acceptance criteria](docs/research/live-configurator-acceptance.md) · [Configurator implementation plan](docs/research/live-configurator-plan.md)

[Project state](docs/research/project-state.md) · [Open questions](docs/research/open-questions.md) · [Native SIVAS requirements](docs/reference/sivas-personalization-requirements.md)

## Run the Core checks

The [Core library](src/Sivas.Personalization.Core/) and [check runner](checks/Sivas.Personalization.Core.Checks/) use the .NET 10 SDK with no third-party packages. Run from the repository root.

```powershell
dotnet build checks/Sivas.Personalization.Core.Checks -c Release
dotnet run --project checks/Sivas.Personalization.Core.Checks -c Release --no-build
```

The runner loads the [seven datasets](experiments/EXP-003/Datasets/) from its output directory and exits with a nonzero status on failure. [EXP-003 Core results](docs/research/experiments/EXP-003-core.md) cover data resolution.

## Run EXP-003

**No dirty state during personalization.** The [experiment](docs/research/experiments/EXP-003-live-configurator.md) uses stock Blazor numeric input. The [mid-edit implementation](docs/research/experiments/EXP-003-blazor.md#research-baseline) and its original checks remain available at `b2c3c65`.

The [experiment host](experiments/EXP-003/) uses Interactive Server with prerendering disabled. It references Radzen.Blazor 13.6.1. The [Blazor library](src/Sivas.Personalization.Blazor/) has no vendor dependency. With the .NET 10 SDK and the experiment dependencies already in the local NuGet cache, run from the repository root. The first command prepares a fresh checkout from that cache.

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
