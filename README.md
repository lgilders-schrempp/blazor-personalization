# SIVAS Web personalization

**MVP 01 · Declarative form layout** — Build a standalone framework for resizing, reordering and moving annotated fields while preserving edits. See the [MVP design](docs/research/mvp-design.md), [Web requirements](docs/research/sivas-web-requirements.md), [implementation plan](docs/research/implementation-plan.md) and [EXP-003 verification plan](docs/research/verification-plan.md).

[Project state](docs/research/project-state.md) · [Open questions](docs/research/open-questions.md) · [Native SIVAS requirements](docs/reference/sivas-personalization-requirements.md)

## Run the Core checks

The [Core library](src/Sivas.Personalization.Core/) and [check runner](checks/Sivas.Personalization.Core.Checks/) use the .NET 10 SDK with no third-party packages. Run from the repository root.

```powershell
dotnet build checks/Sivas.Personalization.Core.Checks -c Release
dotnet run --project checks/Sivas.Personalization.Core.Checks -c Release --no-build
```

The runner loads the [seven datasets](experiments/EXP-003/Datasets/) from its output directory and exits with a nonzero status on failure. [EXP-003 Core results](docs/research/experiments/EXP-003-core.md) cover data resolution.

## Run EXP-003

The [experiment host](experiments/EXP-003/) uses Interactive Server with prerendering disabled. It references Radzen.Blazor 13.6.1. The [Blazor library](src/Sivas.Personalization.Blazor/) has no vendor dependency. With the .NET 10 SDK and the experiment dependencies already in the local NuGet cache, run from the repository root. The first command prepares a fresh checkout from that cache.

```powershell
dotnet restore experiments/EXP-003 --source "$env:USERPROFILE\.nuget\packages" -p:NuGetAudit=false
dotnet run --project experiments/EXP-003 --configuration Release --no-restore -- --environment Development --urls http://127.0.0.1:5187
```

Open [the layout playground](http://127.0.0.1:5187). Use Alt+1 through Alt+7 to change the dataset without clicking away from the editor. Select **Use Radzen for carrier** to compare the composed control. **Experiment controls** includes the stock integer editor and permission changes.

The [browser checks](checks/EXP-003/browser.cjs) use Node.js and an existing Playwright installation. In a second terminal, run `node checks/EXP-003/browser.cjs`. Set `PLAYWRIGHT_MODULE` to an existing Playwright module directory if it is outside Node's search path. Set `CHROME_PATH` to an existing Chrome executable to use it instead of Playwright's browser. The runner defaults to the loopback address above. Pass a scenario name such as `PendingText` to run a single editor case on both paths.

The [audit checks](checks/EXP-003/audit.cjs) run with the same command. For example, `node checks/EXP-003/browser.cjs RestoredSubmit OrderedCallbacks` exercises both editor paths and the separate [registration page](http://127.0.0.1:5187/registration-checks). The `NestedDeclarations` case deliberately triggers two invalid nesting errors. The test page catches them and the server logs them.

To check the [declaration order cache](docs/research/experiments/EXP-003-blazor.md#declaration-order-cache), run `node checks/EXP-003/browser.cjs DeclarationOrderCache StructuralOrderChanges PendingOrderRead`. The checks count order reads during edits and structural changes, and exercise delayed replies.

See the [Blazor results and limitations](docs/research/experiments/EXP-003-blazor.md) for the observed stock input failure and the tested adapter.

## Historical demo

The [archived solution](archive/attribute-demo/README.md) contains the HTML and Radzen feasibility demo, resolver, datasets, checks and run instructions. [EXP-001](docs/research/experiments/EXP-001-dataset-switching.md) and [EXP-002](docs/research/experiments/EXP-002-existing-form-integration.md) document what the `@attributes` approach achieved and where it required changes to the parent form. The [original proposal](docs/research/proposals/functional-specification.md) remains available for context.
