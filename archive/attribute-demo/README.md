# Archived Blazor personalization demo

**Historical research · Archived 15 December 2026**

This [solution](Personalization.slnx) preserves the `@attributes` prototype from [EXP-001](../../docs/research/experiments/EXP-001-dataset-switching.md) and [EXP-002](../../docs/research/experiments/EXP-002-existing-form-integration.md). The projects stay together because [Checks](Checks/Checks.csproj) links the demo declarations and fixtures, and both projects reference the same resolver.

The research focus shifted from retrofitting arbitrary forms to designing [SIVAS Web components](../../docs/research/scope-and-architecture.md) with built-in personalization. Keep this snapshot for reproducing historical observations and identifying regression cases. No timing baseline was recorded.

[Demo architecture](../../docs/research/demo/architecture.md) · [Demo decisions](../../docs/research/demo/decisions/) · [Implementation log](../../docs/research/demo/implementation-log.md) · [Observed limitations](../../docs/research/known-limitations.md)

## What it demonstrates

A .NET 10 Interactive Server app renders one editable customer draft through plain HTML and Radzen.Blazor 13.6.1. Choose a dataset to compare the raw preferences, diagnostics and resolved fields. Data stays in memory for the current page. Reset demo restores the sample values and default scenario.

## Run locally

Use the .NET 10 SDK. From the repository root, enter the archive and restore the solution using an approved package source containing Radzen.Blazor 13.6.1 and its dependencies. Restore again if you previously built the solution at its old path.

```powershell
Set-Location -LiteralPath 'archive/attribute-demo'
dotnet restore Personalization.slnx --source "$env:USERPROFILE\.nuget\packages" -p:NuGetAudit=false
dotnet run --project Checks --no-restore
dotnet run --project Demo --no-restore
```

The example uses only the local NuGet cache. It assumes the dependencies are already present and disables the online vulnerability audit for this restore.

Open [the demo](http://localhost:5268). The checks are a console program with a nonzero exit code on failure. They exercise the resolver with the demo's actual declarations and files. They do not automate the browser.

## Existing form integration

Open [EXP-002](http://localhost:5268/exp-002) to compare the original Radzen material request with two retrofits. See the [experiment report](../../docs/research/experiments/EXP-002-existing-form-integration.md) for standalone routes, measured diffs and browser results.

## What to try

| Dataset | Expected result |
|---|---|
| Default | Both forms start with six half-width fields. Edit either copy to update the other. |
| Reordered | Tab from Company to City and then Phone in both forms. |
| Resized | Compare the rows of 12, 4+8 and 4+4+4 columns. Below 768px all fields stack. |
| Hidden | Edit Contact before switching. Return to Default and check that the edit survived. |
| Invalid | Company stays visible, Email respects its minimum, Phone keeps its defaults and City expands. |
| Outdated | Obsolete identifiers are ignored. Current fields keep their defaults unless explicitly changed. |
| Conflicting | Toggle Require tax ID. The same saved preference is suppressed while the field is required and reapplied when optional. |
| Malformed | The intentionally truncated fixture triggers whole-document fallback. |

Clear Company and change datasets to check validation. The app reloads the selected file on each click, so a local change to a fixture can be tried by selecting it again.

## How it works

1. [CustomerLayout](Demo/CustomerLayout.cs) declares the logical items in default reading order. IDs are case-sensitive within the scope. Company has a fixed position. Tax ID visibility depends on the application rule.
2. [LayoutResolver](Personalization/LayoutResolver.cs) reads version 1 [datasets](Demo/Datasets) in plain .NET. Order is a one-based destination including hidden slots. Locked positions are reserved. Earlier declarations win ties and the remaining items fill gaps in default order. Numeric spans are clamped. Invalid properties produce diagnostics without discarding valid siblings.
3. [ItemAttributes](Demo/Personalization/ItemAttributes.cs) emits identification and visibility attributes. The HTML renderer uses CSS grid classes. [RadzenAttributes](Demo/Personalization/RadzenAttributes.cs) supplies typed values for RadzenColumn parameters.
4. [Home](Demo/Components/Pages/Home.razor) renders both containers in the same resolved order. The Radzen example deliberately retains its explicit default parameters before the splat.

```razor
@foreach (var item in layout.Items)
{
    <RadzenColumn @key="item.Id" Size="12" SizeSM="6"
                  @attributes="RadzenAttributes.Column(item)">
        @Editor(item, true)
    </RadzenColumn>
}
```

## Feasibility findings

- Attribute splatting can override an existing component parameter and forward HTML metadata without subclassing Radzen. The adapter supplies the effective width on every render, including resets. Text boxes must also be styled to fit their column.
- Splatting alone cannot discover sibling defaults or change DOM order. The prototype uses an explicit definition list and keyed rendering for reading and keyboard order. Applying it to hand-written, fixed-order forms would require a change to the parent container.
- HTML `hidden` preserves mounted controls. It only affects presentation. Applications must independently exclude unauthorized data and controls.
- This experiment covers a single grid and text inputs. It does not establish lifecycle behavior for complex editors, arbitrary child components, or WebAssembly. There is no drag editor, preference writer or persistent store.

## Archived verification scenarios

### Resolver checks

The [console checks](Checks/Program.cs) use the demo's [field declarations](Demo/CustomerLayout.cs) and [datasets](Demo/Datasets/). They also supply JSON directly for edge cases.

| Behavior | Check names |
|---|---|
| Default values, order, sizing and visibility | `Default`, `Reordered`, `Resized`, `Hidden` |
| Invalid properties, obsolete IDs and dynamic visibility | `Invalid`, `Outdated`, `Conflicting` |
| Document fallback | `Malformed`, `WrongScope`, `WrongSchema`, `InvalidShape`, `AmbiguousId` |
| Locked, conflicting and out-of-range positions and span limits | `PositionConflicts`, `SpanLimits` |

### Browser checks

Use the [dataset walkthrough](#what-to-try) to compare the two renderers. The existing browser exercise also checked the following behaviors.

- Edit Contact in Radzen, hide it, then switch to Reordered and compare the two values.
- Tab from Company in both reordered forms. City should receive focus.
- Clear Company and switch datasets. Compare the required-field messages.
- Select Conflicting and toggle Require tax ID. Check both the field and the diagnostic.
- Compare input and column widths with Resized selected, including immediately below and at the 768px breakpoint.

[EXP-001](../../docs/research/experiments/EXP-001-dataset-switching.md) distinguishes observed results from automated checks. The [material request retrofit](../../docs/research/experiments/EXP-002-existing-form-integration.md) covers the separate integration-cost question.
