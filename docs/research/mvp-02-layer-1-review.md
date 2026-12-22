# MVP 02 · Phase 1 · Layer 1 review

**22 December 2026 · Core at `mvp-01` · Reviewed at `ec18c91`**

**Recommendation.** Keep the [four-layer architecture](scope-and-architecture.md#four-layers). Before adding card reordering, make inspection and execution agree on which edits are possible and simplify the internal ordering logic. These findings inform MVP 02 scope selection. All five remain open.

## Architecture and reliability

The [Core project](../../src/Sivas.Personalization.Core/Sivas.Personalization.Core.csproj) has no Blazor, vendor or application dependency. [LayoutDeclaration](../../src/Sivas.Personalization.Core/LayoutDeclaration.cs) validates the hierarchy and indexes authorized nodes. [LayoutRules](../../src/Sivas.Personalization.Core/LayoutRules.cs) combines inherited restrictions. The resolver computes placement from immutable inputs. The editor [checks result identity](mvp-design.md#result-reuse) before reusing a result. [JSON export](proposals/personalization-v1.md#exporting-widths) reuses placement decisions and preserves the original import separately.

[Blazor](../../src/Sivas.Personalization.Blazor/SivasScreen.razor.cs#L36) delegates resolution, inspection, edits and export to Core. This division supports independent use of Core under [WEB-067 and WEB-069](sivas-web-requirements.md#architectural-separation). The main maintenance risk lies in the interaction between edit projections, order repair and export. The observed width refusals preserved the layout, and both ordering scenarios below replayed correctly.

## F01 · Width controls can offer impossible edits

**Medium · Reproduced · [WEB-020, WEB-022](sivas-web-requirements.md#feat-002--interactive-resizing) and [WEB-037](sivas-web-requirements.md#feat-005--live-configuration-panel)**

Use an automatically sized, movable field A and a destination capped at 50%. The [resolver](../../src/Sivas.Personalization.Core/LayoutResolver.cs#L101) accepts automatic sizing only when the entire source range fits.

| Starting preferences | Observed result |
|---|---|
| Unrestricted home group. Request the destination alone. | A stays home with `AutomaticWidthUncertain`. Inspection allows resizing. Setting 0.5%, 40%, 50% or 100% would activate the move, so Core refuses each edit. Resetting the group first allows 40%. |
| Home range 25–80%. Request 40% and the destination. | A moves successfully. The [panel](../../src/Sivas.Personalization.Configurator/PropertyPanel.razor#L24) enables Reset width. Restoring automatic sizing would send A home, so Core refuses. A full field reset succeeds. |

Keep the [group-change guard](../../src/Sivas.Personalization.Core/LayoutEditor.cs#L198). Have Core report whether setting and clearing the width are each possible, with separate refusal reasons. Check that individual inspection, bulk inspection and execution agree in both scenarios and that refused edits preserve the working preferences.

## F02 · The displayed lower width bound includes zero

**Low · Reproduced in Core · [WEB-017 and WEB-018](sivas-web-requirements.md#feat-002--interactive-resizing)**

Without a declared minimum, inspection reports 0 and the [panel](../../src/Sivas.Personalization.Configurator/PropertyPanel.razor#L18) displays 0–100%. Core rejects 0% and accepts 0.5%, consistent with [JSON v1](proposals/personalization-v1.md#input-limits). The [gesture code](../../src/Sivas.Personalization.Configurator/ConfiguratorState.cs#L109) uses a 1% floor when the maximum permits it.

Make the open lower bound explicit in Core and the panel. Decide the Layer 2 gesture floor before introducing snapping. Check 0%, 0.5%, a positive declared minimum and a maximum below 1% across input methods.

## F03 · Position reset allocates heavily with conflicting requests

**Medium · Measured stress case**

In one group of 1,000 named fields, reset field 500's position with `LayoutEdit.Position(null)`. Supply the current result, warm once and measure only `LayoutEditor.Apply` with `GC.GetAllocatedBytesForCurrentThread`. All three measured calls in each case gave the same rounded allocation.

| Imported orders | Allocation per reset | Export and replay |
|---|---:|---|
| All fields request their original slots | 0.93 MiB | Same order |
| Fields 1–500 request their original slots and 501–1,000 request slot 1 | 16.22 MiB | Same order |

[TrimResetOrders](../../src/Sivas.Personalization.Core/LayoutEditor.cs#L208) repeatedly invokes [slot trials](../../src/Sivas.Personalization.Core/LayoutResolver.cs#L222) that construct conflict diagnostics even when only placement matters. Skip unused diagnostics and retain them where the decision depends on warnings. Add the conflict case alongside the [existing allocation checks](../../checks/Sivas.Personalization.Core.Checks/EditChecks.cs#L442). The [12 MiB ceiling](acceptance-criteria.md#third-audit) currently covers default and reverse orders only.

## F04 · Inspection and insertion must stay in sync

**Medium · Maintainability risk**

[LayoutEditor](../../src/Sivas.Personalization.Core/LayoutEditor.cs#L75) projects destinations and positions, then [reconstructs the expected order](../../src/Sivas.Personalization.Core/LayoutEditor.cs#L242), identifies collision winners, repairs competing requests and trims reservations. A rule change can affect several paths. Keep the public entry points. Share internal eligibility decisions and separate placement projection from reservation repair. Preserve [advertised move and replay checks](../../checks/Sivas.Personalization.Core.Checks/EditChecks.cs#L369) during any refactoring.

## F05 · Edit refusals expose only English text

**Low · Architectural refinement**

[Resolution diagnostics](../../src/Sivas.Personalization.Core/ResolutionResult.cs#L20) include stable codes. [Edit outcomes and options](../../src/Sivas.Personalization.Core/LayoutEdit.cs#L17) expose refusal strings. Add machine-readable reasons alongside the existing messages so consumers can localize them and handle refusals without parsing prose. Address this with F04 and use F01 to check consistency.

## Scope and evidence

A fresh reviewer inspected all eight Core source files, the project definition, direct consumers and relevant contracts. Independent follow-up probes used the existing .NET 10 Release assembly in PowerShell 7.7 on .NET 11. Its matching debug symbols verified all eight source checksums. The probes covered F01–F03. Browser behavior was assessed from source. The full regression suite was not rerun.

Before extending the section, group and item hierarchy, decide which card and tab choices must persist. Keep persisted placement rules in Core and visual alignment, snapping gestures and tab navigation in Layer 2. Additional Radzen editors can use the existing Layer 3 boundary.
