# Archived demo architecture

This page describes the [historical demo](../../../archive/attribute-demo/README.md). See the [SIVAS Web design](../scope-and-architecture.md) for active research.

The feasibility MVP uses three logical layers. [ADR-001](decisions/ADR-001-layered-architecture.md) explains when the optional fourth layer from the [functional specification](../proposals/functional-specification.md#12-layered-architecture) would enter the design.

| Responsibility | Current code |
|---|---|
| Framework-independent core | [LayoutResolver](../../../archive/attribute-demo/Personalization/LayoutResolver.cs) reads schema version 1, validates the scope and preferences, applies the current constraints and returns ordered items and diagnostics. |
| Generic Blazor integration | [ItemAttributes](../../../archive/attribute-demo/Demo/Personalization/ItemAttributes.cs) supplies identifiers, visibility and HTML grid classes. [Home](../../../archive/attribute-demo/Demo/Components/Pages/Home.razor) renders keyed items in the resolved order. The Blazor code currently lives in the demo. |
| Application | [CustomerLayout](../../../archive/attribute-demo/Demo/CustomerLayout.cs) declares defaults and capabilities. [Home code-behind](../../../archive/attribute-demo/Demo/Components/Pages/Home.razor.cs) owns the shared draft, dataset selection and tax ID rule. [RadzenAttributes](../../../archive/attribute-demo/Demo/Personalization/RadzenAttributes.cs) maps spans to Radzen parameters inside this application. |

## Current layout semantics

- Declaration order supplies the defaults. The resolver uses case-sensitive IDs within one scope.
- `order` is a one-based destination including hidden slots. Locked positions are reserved. Earlier declarations win ties. Remaining items fill gaps in declaration order.
- Numeric spans are clamped to the declared bounds. Invalid properties and obsolete items produce diagnostics. Malformed documents or incompatible scopes and versions fall back to defaults.
- Changing the tax ID rule re-evaluates the same JSON. An incompatible visibility preference can apply again when the rule permits it.

[ADR-002](decisions/ADR-002-attribute-splatting.md) describes the rendering approach. The [known limitations](../known-limitations.md) distinguish what the attribute helper can do from what the parent must supply.
