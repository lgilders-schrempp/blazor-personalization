# Implementation log

## 2026-12-14 — Initial feasibility MVP

- Implemented framework-independent layout resolution and eight switchable JSON datasets.
- Added matching HTML and Radzen views of an editable customer draft using `@attributes` and keyed rendering.
- Added the tax ID rule, layout inspector, diagnostics and 14 resolver checks.

[EXP-001](../experiments/EXP-001-dataset-switching.md) · [ADR-002](decisions/ADR-002-attribute-splatting.md)

## 2026-12-14 — Material request retrofit

- Preserved the original form alongside attributes-only and keyed versions, with four datasets and isolated routes.
- Recorded the stage diffs and validation, draft retention and tab order findings in [EXP-002](../experiments/EXP-002-existing-form-integration.md).
