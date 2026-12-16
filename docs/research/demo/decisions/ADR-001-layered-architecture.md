# ADR-001 — Layered architecture

**Decision for the feasibility MVP**

Use a framework-independent core, a component-library-independent Blazor layer and application integration. Defer the dedicated component-library layer until after the feasibility assessment.

The experiment needs to reveal where generic personalization stops and how much work application developers must do. Keep vendor-specific workarounds in the application and document their cost. The demo's [Radzen parameter mapping](../../../../archive/attribute-demo/Demo/Personalization/RadzenAttributes.cs) is an example.

The [four-layer design](../../proposals/functional-specification.md#12-layered-architecture) remains available for later use. Recurring vendor-specific needs identified during integration can inform an optional layer.

[Current implementation](../architecture.md) · [Material request retrofit](../../experiments/EXP-002-existing-form-integration.md)
