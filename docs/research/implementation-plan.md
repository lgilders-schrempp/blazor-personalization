# EXP-003 · Implementation plan for layers 1 and 2

**16 December 2026 · [Core verified](experiments/EXP-003-core.md) · [Earlier Blazor implementation preserved](experiments/EXP-003-blazor.md#research-baseline) · [Personalization mode results](experiments/EXP-003-personalization-mode.md)**

**Baseline complete.** The [Layer 2 simplification plan](#layer-2-simplification-plan) has been exercised in EXP-003. The [paired commits](verification-plan.md#implementation-overhead) preserve the comparison. The [live configurator results](experiments/EXP-003-live-configurator.md) cover the subsequent [Layer 2 plan](live-configurator-plan.md).

[Design specification](mvp-design.md) · [Requirements](sivas-web-requirements.md) · [Acceptance criteria](acceptance-criteria.md) · [Verification and comparison](verification-plan.md)

## Working layout

The root solution is `Sivas.Personalization.slnx`. Keep the [archived demo](../../archive/attribute-demo/README.md) isolated. The following project names and host settings are implementation choices for the experiment.

| Project directory | Responsibility | References |
|---|---|---|
| `src/Sivas.Personalization.Core` | .NET 10 library for declarations, JSON, rules, resolved layout and diagnostics | .NET base libraries only |
| `checks/Sivas.Personalization.Core.Checks` | Executable checks with named cases, explicit expected results and a nonzero exit on failure | Core |
| `src/Sivas.Personalization.Blazor` | Razor class library for registration, coordination and rendering | Core and the ASP.NET Core shared framework |
| `experiments/EXP-003` | Blazor Web App with the input model, seven datasets, result viewer and instrumentation | Both libraries and Radzen.Blazor 13.6.1 |
| `checks/EXP-003` | Browser verification on both editor paths | Node.js and Playwright |

Run one `InteractiveServer` form with prerendering disabled to isolate one interactive lifecycle. Verify the SIVAS host separately before making deployment claims. Plan no third-party packages for layers 1 and 2.

Keep one set of JSON files under `experiments/EXP-003/Datasets/` for the checks and the browser. The Core assembly never reads files. Pass JSON in from the host or check runner. Write expected results independently of the resolver.

## Layer 1 · Independent core

### 1. Declarations and defaults

Start with the Core and Checks projects. Define `LayoutDeclaration`, `LayoutOptions`, `Personalization`, `ResolvedLayout` and `ResolutionResult` as immutable values following the [resolver contract](mvp-design.md#framework-independent-contract). Keep a private identity for fixed anonymous items separate from the optional public ID. Preserve declared parent, sibling position and a deterministic screen traversal order for ties. Distinguish automatic width, unset permissions and an empty destination set.

Build the screen index once per declaration snapshot. Validate unique IDs, parent relationships, section → group → item structure and compatible declared bounds. Exclude unauthorized entries from preference matching. Fail invalid developer declarations before publishing a result.

**First runnable result.** One screen, one section, two groups, a movable field and a fixed sibling. Resolving empty preferences reproduces the exact declaration order, defaults and fixed position. Repeated calls agree and leave inputs unchanged. A duplicate ID in a second section fails explicitly.

### 2. Read and write v1 deviations

Use `System.Text.Json` to read the [v1 format](proposals/personalization-v1.md) one property at a time. Return recognized requests plus diagnostics. Keep the source dataset intact. Use empty preferences with a document diagnostic for unreadable or unsupported input. Localize invalid properties so independent valid settings survive. Merge read and resolution diagnostics once.

Write only intentional deviations. Do not serialize an effective layout, implicit defaults, internal IDs or a destination-adjusted width. Check the [schema](proposals/personalization-v1.schema.json) against authored examples. Check runtime recovery separately with deliberately invalid inputs. Verify a valid read/write/read round trip, reset, unknown optional properties and removal of a formerly valid field.

### 3. Resolve permissions, movement and width

Implement `Resolve(LayoutDeclaration, Personalization)` as a stateless calculation. Derive inherited permissions and intersect bounds and destination sets before applying defaults. Compute the independent source width first. Evaluate each move from the same original declaration, including the section boundary, receiving group and [resize veto](mvp-design.md#width-precedence). Finalize all group memberships before assigning positions.

**Check.** Exercise each veto separately. Use the 75%, 45% and automatic-width [audit cases](acceptance-criteria.md#audit-cases). Reject disjoint ranges. Keep an independent valid width when a move fails. A rejected request must never mutate the original preference.

### 4. Order the groups and publish the result

For each group, reserve [fixed residents](mvp-design.md#fixed-residents). Walk them from last to first, limiting each original slot to the last free position before the next fixed resident. Then allocate one-based requests in declaration order. Fill gaps with unplaced locals and incoming items. Preserve temporarily hidden slots. Produce the ordered hierarchy and diagnostics with stable codes, severity, owner and property where applicable.

**Layer 1 exit.** Build the solution and run the complete executable checks over the [seven datasets](verification-plan.md#datasets). Assert expected IDs, membership, order, effective widths and diagnostics. Verify one occurrence per eligible item, no cross-section leakage and equivalent results after reordering JSON keys. Compare a direct switch to B with A → B → reset → B. Verify Q-009 through Q-011 at the data level. Browser behavior is checked separately in Layer 2.

## Layer 2 · Blazor framework

### 5. Register content and coordinate a screen

The [registration experiment](experiments/EXP-003-blazor.md#step-5--registration) established the screen coordinator, shared and standalone sections, deferred fragments, declared order and local callbacks. Keep the [order cache](experiments/EXP-003-blazor.md#declaration-order-cache) and its protection against stale reads.

### 6. Prove a native move and return

The [native round trip](experiments/EXP-003-blazor.md#step-6--native-move-and-return) showed that reparenting can recreate an editor. The original implementation added a number adapter to carry rejected input across that move.

### 7. Stress editing continuity and coordination

The [browser results](experiments/EXP-003-blazor.md#step-7--browser-evidence) record the original draft, focus, selection, submission and coordination checks. Steps 5–7 describe the preserved implementation. The revised exit criteria follow below.

## Layer 2 simplification plan

The following checkpoints describe the revised experiment. [Current results and limitations](experiments/EXP-003-personalization-mode.md) are separate from the [mid-edit baseline](experiments/EXP-003-blazor.md#research-baseline).

### 8. Establish safe entry

The [order host](../../experiments/EXP-003/Components/Pages/Home.razor.cs) owns the saved record, current `EditContext`, validation and business Save or Discard. [Browser input tracking](../../experiments/EXP-003/Components/Pages/Home.razor.js) covers input the model has yet to receive. Acquire the lock before changing the layout and recheck the record after awaits. Keep authorization changes immediate.

**Exit check.** Exercise the [entry checks](acceptance-criteria.md#personalization-mode-checks) on both editor paths. Pending and failed saves must block entry. Verify explicit discard and preservation of rejected input when entry is cancelled.

### 9. Separate active preferences from preview

[PersonalizationSession](../../src/Sivas.Personalization.Blazor/PersonalizationSession.cs) manages accepted, preview and deferred preferences. [SivasScreen](../../src/Sivas.Personalization.Blazor/SivasScreen.razor.cs) and standalone sections consume the current selection. The host disables business interaction, guards submission and exposes layout controls outside the disabled region. Keep these transitions outside Core and JSON v1.

**Exit check.** Verify both exits, reset, keyboard operation, blocked input, permission changes and external updates at safe points. Verify that raw preference changes and a replacement session cannot bypass the guard on an editable screen.

### 10. Remove draft transfer incrementally

| Removed from the current workflow | Retained behavior |
|---|---|
| Adapted number input and comparison switch | Stock `InputNumber<int>`, normal parsing, validation and correction |
| Per-field draft storage, synthetic changes, selection transfer and the outlet observer | A form-level input flag, a short entry check and normal business events outside preview |
| Draft-derived render keys and draft pruning | Stable item keys, edit-session isolation, hidden slots and immediate removal of revoked or missing content in [SectionOutlet](../../src/Sivas.Personalization.Blazor/SectionOutlet.razor) |
| Checks specific to transferring partial edits between parents | [Mode checks](../../checks/EXP-003/mode.cjs), ordinary editing, registration, ordering and access regressions. The old suite remains reproducible at `b2c3c65`. |

### 11. Verify the simplified stack

Run the [verification sequence](verification-plan.md#implementation-sequence) and compare with the [current results](experiments/EXP-003-personalization-mode.md). Keep the previously verified declaration-order cache and its browser regressions. Account for the new host responsibilities when measuring [implementation overhead](verification-plan.md#implementation-overhead).

## Radzen boundary

Keep one `SivasTextBox` composed around `SivasLayoutItem` and `RadzenTextBox`. Verify its disabled behavior in preview and its normal binding, validation and change forwarding after exit. Put any necessary vendor-specific handling in this wrapper. Keep vendor types out of Core and the Blazor framework. Broader vendor abstractions remain deferred.
