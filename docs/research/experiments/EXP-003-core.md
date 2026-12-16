# EXP-003 · Core layout results

**16 December 2026 · Layer 1 complete · Data only**

The [independent resolver](../../../src/Sivas.Personalization.Core/) passed all four [Core checkpoints](../implementation-plan.md#layer-1--independent-core). The .NET 10.0.400 Release build produced zero warnings and errors. The [executable checks](../../../checks/Sivas.Personalization.Core.Checks/) now report 43 passed, zero failed and zero skipped. All seven [shared datasets](../../../experiments/EXP-003/Datasets/) passed the [v1 schema](../proposals/personalization-v1.schema.json) using PowerShell `Test-Json`. See [run instructions](../../../README.md#run-the-core-checks).

## Checkpoints

Each row describes the expected outcome verified before proceeding. Counts are cumulative.

| Step | Evidence | Requirements covered at the data level |
|---|---|---|
| 1 · 4 passed | [Declarations](../../../checks/Sivas.Personalization.Core.Checks/DeclarationChecks.cs) preserved parent, sibling order, automatic and numeric widths, and the anonymous slot. Duplicate screen IDs, bad parents and conflicting bounds failed before publication. | WEB-001, WEB-002, WEB-010 |
| 2 · 13 passed | [JSON checks](../../../checks/Sivas.Personalization.Core.Checks/JsonChecks.cs) recovered independent valid properties, returned defaults for unreadable or unsupported documents, and kept the source intact. Removed and unauthorized IDs produced the same screen diagnostic. | WEB-007, WEB-011, WEB-012 |
| 3 · 22 passed | [Movement checks](../../../checks/Sivas.Personalization.Core.Checks/MovementChecks.cs) enforced both permission chains. With the destination locked at a 50% maximum, the 75% default stayed at the requested 40% in the source. The 45% default moved at 45%. Automatic width needed a compatible guarantee. | WEB-003, WEB-005, WEB-006, WEB-010, WEB-011 |
| 4 · 40 passed | [Ordering](../../../checks/Sivas.Personalization.Core.Checks/OrderingChecks.cs) kept fixed residents and hidden slots, compacted shrinking groups and resolved ties by declaration order. [Dataset checks](../../../checks/Sivas.Personalization.Core.Checks/DatasetChecks.cs) verified membership, one-based positions, widths, diagnostic ownership and repeatability. | WEB-002 through WEB-008, WEB-011, WEB-012 |

## V1 audit follow-up

The initial 40 checks passed at `bee228b`. The [v1 input limits](../proposals/personalization-v1.md#input-limits) now describe the existing reader behavior. Three [additional checks](../../../checks/Sivas.Personalization.Core.Checks/JsonChecks.cs) passed without changing the resolver or reader.

| Check | Observed result |
|---|---|
| `WidthPrecisionLimit` | Exact boundary values were accepted. An unrepresentable width produced `InvalidProperty`. The field still moved at its default width. |
| `DocumentDepthLimit` | An extension at depth 64 produced `UnknownProperty` and retained the 40% request. At 65 the entire input produced `InvalidDocument` and the default layout. |
| `OrderIntegerLimit` | Slot 2,147,483,647 passed parsing and exceeded the group size. The next integer failed parsing for that property alone. Both retained the 40% width. |

PowerShell `Test-Json` accepted some rounded widths that Core rejected. An independent comparison using integer arithmetic confirmed the schema’s width alternatives against the decimal limits for 619 boundary inputs. Use the original JSON when checking precision and nesting with Core.

## Dataset results

The in-memory fixture starts with two sections. In `order`, the `details` group contains customerName (100%), quantity (75%), deliveryDate (50%) and reference (automatic). The `shipping` group contains carrier (50%) and tracking (25%). Shipping caps widths at 50%. Tracking cannot resize or reorder. The separate `accounts` section contains costCenter (100%) in `billing`.

For each file, the expected and observed results matched. Each eligible item appeared once, billing stayed unchanged and reversing the JSON keys produced the same layout and diagnostics.

| Dataset | Observed result |
|---|---|
| Default | The declaration was reproduced exactly, including after reset. |
| Resized | Customer name reached 25%, quantity 100%, reference 50% and carrier 40%. Tracking stayed at 25% with a resize warning. |
| Reordered | Reference took slot 2 before quantity. The separate hidden-field check retained the hidden slot. |
| Relocated | Quantity arrived third in shipping at 50%. Reference stayed in details with a move warning. Reset restored quantity to 75%. |
| Combined | Details became deliveryDate, carrier, customerName (50%), reference. Shipping became quantity (40%), tracking. No warnings. |
| Invalid | The missing destination left quantity in details at 35%. Delivery date won slot 2. Five warnings covered invalid width, missing destination, section boundary, collision and reorder veto. |
| Outdated | The previous declaration accepted the file without warnings. Removing a field and a destination group, adding reference and tightening the date limit produced three warnings. Quantity retained its independent 50% width. |

`SwitchAndReset` compared a direct Combined result with five routes through another dataset, Combined, reset and Combined again. Layouts and diagnostics agreed. The checks also exercised malformed input separately from the seven schema-valid files.

## Export and limits

Loading retains the original JSON. Export writes recognized deviations for the current authorized declaration. A requested default slot can still matter. In A B C, B requesting 2 and C requesting 1 gives C B A. Dropping B’s request gives C A B. Export checks whether omitting a default slot changes the sequence before dropping it. All 64 combinations of omitted or one-based requests for three fields survived the round trip. This extra comparison runs during export only. Its cost has not been measured.

[Q-009 through Q-011](../acceptance-criteria.md#audit-cases) passed at the data level. Section callback counts, editor continuity, form validation, focus, DOM and keyboard order, actual rendered widths and Q-012 require the [Blazor experiment](../implementation-plan.md#5-register-content-and-coordinate-a-screen). No Radzen, integration overhead, performance or native parity conclusions follow from this run.
