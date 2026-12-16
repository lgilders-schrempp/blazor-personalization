# SIVAS Web personalization

**MVP 01 · Declarative form layout** — Build a standalone framework for resizing, reordering and moving annotated fields while preserving edits. See the [MVP design](docs/research/mvp-design.md), [Web requirements](docs/research/sivas-web-requirements.md), [implementation plan](docs/research/implementation-plan.md) and [EXP-003 verification plan](docs/research/verification-plan.md).

[Project state](docs/research/project-state.md) · [Open questions](docs/research/open-questions.md) · [Native SIVAS requirements](docs/reference/sivas-personalization-requirements.md)

## Run the Core checks

The [Core library](src/Sivas.Personalization.Core/) and [check runner](checks/Sivas.Personalization.Core.Checks/) use the .NET 10 SDK with no third-party packages. Run from the repository root.

```powershell
dotnet build Sivas.Personalization.slnx -c Release
dotnet run --project checks/Sivas.Personalization.Core.Checks -c Release --no-build
```

The runner loads the [seven datasets](experiments/EXP-003/Datasets/) from its output directory and exits with a nonzero status on failure. [EXP-003 Core results](docs/research/experiments/EXP-003-core.md) cover data resolution. Blazor and Radzen verification remain open.

## Historical demo

The [archived solution](archive/attribute-demo/README.md) contains the HTML and Radzen feasibility demo, resolver, datasets, checks and run instructions. [EXP-001](docs/research/experiments/EXP-001-dataset-switching.md) and [EXP-002](docs/research/experiments/EXP-002-existing-form-integration.md) document what the `@attributes` approach achieved and where it required changes to the parent form. The [original proposal](docs/research/proposals/functional-specification.md) remains available for context.
