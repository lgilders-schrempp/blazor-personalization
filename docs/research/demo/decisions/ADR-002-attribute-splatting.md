# ADR-002 — Attribute splatting

**Experiment choice · Long-term declaration mechanism open**

Use Blazor `@attributes` to apply JSON-driven preferences to HTML elements and existing Radzen components. The aim is to assess how far existing markup can be retained without extending or forking vendor components.

The discussion also considered CSS classes, data attributes, Blazor wrappers and extended vendor components. The [draft integration examples](../../proposals/functional-specification.md#52-personalizable-elements) remain illustrative.

[EXP-001](../../experiments/EXP-001-dataset-switching.md) demonstrated parameter overrides. It used explicit definitions for defaults and parent-managed keyed rendering for order. [EXP-002](../../experiments/EXP-002-existing-form-integration.md) records the measured changes to an existing form.
