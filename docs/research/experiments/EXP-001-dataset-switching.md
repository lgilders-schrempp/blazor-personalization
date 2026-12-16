# EXP-001 — Dataset switching

**Initial implementation and verification · 14 December 2026**

## Setup

The [.NET 10 Interactive Server demo](../../../archive/attribute-demo/Demo/Demo.csproj) renders a shared six-field customer draft using plain HTML and Radzen.Blazor 13.6.1. Both views consume the same ordered definitions and [eight JSON fixtures](../../../archive/attribute-demo/Demo/Datasets/). The [verification plan](../../../archive/attribute-demo/README.md#archived-verification-scenarios) lists the scenarios.

## Recorded results

The solution built with zero warnings and zero errors. The [resolver checks](../../../archive/attribute-demo/Checks/Program.cs) reported 14 passed, 0 failed and 0 skipped. The browser observations below were made separately during the initial implementation.

| Browser exercise | Observation |
|---|---|
| Override an existing parameter | The splat following `SizeSM="6"` applied the requested widths. Default restored equal widths. |
| Edit, hide and reorder | A Contact edit made in Radzen was visible in both views after switching from Hidden to Reordered. |
| Keyboard order | With Reordered selected, Tab from Company reached City in both views. The parent rendered the items in that order. |
| Validation | After Company was cleared and the dataset changed, both views showed the required-field message. |
| Dynamic constraint | With Conflicting selected, disabling the tax ID requirement hid the field in both views. Enabling it again restored both instances. |
| Invalid and stale input | Invalid showed four diagnostics, Outdated two and Malformed one. All six fields remained visible in both views for each dataset. |
| Responsive sizing | After the styling fixes, input widths matched across the renderers to within one pixel at viewport widths of 390, 576, 767, 768, 960 and 1280px. |

## Findings

Radzen text boxes initially stayed 212px wide even when their columns narrowed. The demo now sizes them to the column. The installed Radzen theme applied `SizeSM` at 768px, so the HTML grid breakpoint was aligned with it.

The experiment demonstrates parameter overrides for these controls. The use of a shared declaration list and keyed loops leaves [existing-form integration cost](EXP-002-existing-form-integration.md) open. See [known limitations](../known-limitations.md).
