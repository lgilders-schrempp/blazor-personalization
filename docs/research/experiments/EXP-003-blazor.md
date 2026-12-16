# EXP-003 · Blazor layout and editing results

**16 December 2026 · [Steps 5–7](../implementation-plan.md#layer-2--blazor-framework) · Interactive Server without prerendering**

**Finding.** One registration can move a field between real group elements. A sibling reorder reused the editor node. Crossing groups recreated it. The stock integer editor lost its rejected input and parse error on the first move. The [number adapter](../../../src/Sivas.Personalization.Blazor/SivasInputNumber.cs) and [browser draft handling](../../../src/Sivas.Personalization.Blazor/SectionOutlet.razor.js) preserved the tested edits. Wrapping arbitrary editors alone remains unproven.

The full Release solution built with zero warnings or errors. [Browser checks](../../../checks/EXP-003/browser.cjs) passed 13 scenarios with native text and the same 13 with a composed Radzen carrier. Chrome 158.0.8127.91 ran headlessly on Windows. The host used .NET 10 and Radzen.Blazor 13.6.1. [Reproduction instructions](../../../README.md#run-exp-003) cover the form, dependencies and browser runner.

## Step 5 · Registration

The [screen](../../../src/Sivas.Personalization.Blazor/SivasScreen.razor.cs) collects the current sections, groups and item reservations in a synchronous pass. A composed editor reserves its slot before passing it to the inner item. The screen closes the pass after render. It validates one screen-wide declaration in Core and distributes the result. Each [section outlet](../../../src/Sivas.Personalization.Blazor/SectionOutlet.razor) renders its own authorized fragments. The screen receives the complete result and each attached section handler receives only its local result.

The initial mixed declaration had seven fields, one declaration snapshot, one resolution and one callback for each of two sections. Reversing the first two fields, removing Reference while tightening Quantity, reinserting Reference and reversing back gave five snapshots and five resolutions in total. Switching to Outdated gave six resolutions but still five snapshots. Reapplying that JSON and changing read-only state left the counts unchanged. The unknown ID was reported once at screen level.

An isolated section exercised a local access change without a parent page update. Cascading notifications initially reserved positions for obsolete subscribers before the updated markup ran. Disposing open reservations and taking final sibling order from the direct pass corrected the mixed-order and reinsertion cases. A local change after closure requests a new pass. Stale batches cannot invalidate a newer pass.

## Step 6 · Native move and return

Use **Experiment controls** to choose the stock number comparison before editing. Enter `1.5` for the integer quantity, press Tab to produce the real parse error, then refocus it. Use Alt+4 for Relocated and Alt+1 for Default. The model stays at 7 and the quantity callback count stays at zero.

| Observation | Stock number | Adapted number |
|---|---|---|
| Before moving | 1.5, one error, mount 1 | 1.5, one error, mount 1 |
| In shipping | 7, no parse error, mount 2 | 1.5, one error, mount 2 |
| Back in details | Failed on the first move | 1.5, one error, mount 3 |
| Invalid submit and correction | Failure reproduced separately | Submit blocked, then 12 committed once and submitted once |

Before browser restoration the stock move also lost focus. With the browser observer, focus returned even for the stock control. The adapter keeps the native parser, records its rejected text and error in a field-owned validation store, and clears that store on correction, removal, revoked access or session replacement. Switching to the stock comparison starts a new edit session.

At a 1440 × 940 viewport the quantity wrapper measured 454.70 of 606.28 CSS pixels in Details (75%), 224.86 of 449.72 in Shipping (50%), then 454.70 back in Details. The measurement includes the field gutter. Labels, help, editor and validation moved inside the destination group.

## Step 7 · Browser evidence

The [experiment page](../../../experiments/EXP-003/Components/Pages/Home.razor) owns the model, edit context and application permissions. It starts with the [Core fixture](EXP-003-core.md#dataset-results). The **Use Radzen for carrier** switch replaces the native text wrapper with [SivasTextBox](../../../experiments/EXP-003/Components/Vendor/SivasTextBox.razor) at the same declaration position. The number remains a native Blazor control in both runs. The Blazor library references only Core and the ASP.NET Core shared framework.

| Requirement | Browser check and observed result |
|---|---|
| WEB-001, WEB-002 | `Registration` and `DatasetSequence` matched all seven identities, labels, initial parents and order. The isolated section retained its anonymous action while removing and restoring its other field. |
| WEB-003 | `DatasetSequence` checked actual percentage widths, including 25%, 50%, 75% and 100%. `WidthAndSlotAudit` verified the protected 75% and 45% defaults, lifting the veto and the automatic range guarantee. |
| WEB-004 | `KeyboardOrder` retained the same Reference node when it took slot 2. Tab and Shift+Tab matched the new order. Temporarily hiding the first field preserved slot 2. |
| WEB-005, WEB-006 | `Restrictions` and `WidthAndSlotAudit` covered disjoint bounds, outbound restrictions, receiving veto, locked residents, denied orders and default arrival positions. `ParseContinuity` checked the error and help in the moved unit. |
| WEB-007 | `Restrictions` switched from a move to a width-only request, then changed the declared parent. The 40% request followed the current parent. |
| WEB-008 | `Registration` covered callback rerenders, batched updates and repeat application. `NoLayoutChange` kept a single mount and resolution through editing and submission. |
| WEB-009 | `PendingEdits` and `PendingText` preserved raw numeric and text drafts, focus and text selection 2–6. After a round trip, Tab committed the pending text once. An empty carrier retained the required-field error and blocked submission until corrected. |
| WEB-010 | `Registration`, `HiddenDraft`, `HiddenText`, `BindingLifetime` and `SessionReplacement` checked restoration without stealing focus, error cleanup, read-only controls, removal, revoked access and five rapid record replacements. |
| WEB-011 | `DatasetSequence` compared all seven layouts and diagnostic codes forwards and backwards. Malformed and unsupported documents fell back to defaults. Combined still applied afterwards. `Registration` checked diagnostic ownership and one notification per section. |
| WEB-012 | `ParseContinuity` moved and reset the rejected integer twice. Five mounts retained one error, zero value callbacks before correction and the original model. `HiddenDraft` also corrected back to 7 without a spurious value change. |
| WEB-013 | `PendingText` and `DatasetSequence` verified the composed carrier's movement, width, validation and change forwarding. A committed edit triggered one binding update and one Radzen change. |

These observations cover [Q-009 through Q-012](../acceptance-criteria.md#audit-cases) on the exercised paths. Chrome fired a change event even during a focused sibling permutation. A per-section layout revision now distinguishes removal during rendering from a user blur. The browser observer retains pending input locally, restores supported selection and commits a restored draft on real blur if the browser did not emit change. It does not move DOM nodes.

## Limits and next comparison

- This is a synchronous registration experiment. Independently delayed asynchronous declarations and arbitrary nesting have not been verified.
- One text or number input per field was exercised. The numeric adapter targets non-nullable value types and was tested with integers. Other controls, multi-input composites, nullable parsing, IME interaction and reconnects remain open.
- The width rule uses typed CSS `attr()`. Desktop Chrome and a 390 × 844 phone-sized viewport were checked. Other engines, real mobile devices and screen readers remain unverified.
- The Radzen wrapper lives in the experiment. No production SIVAS host integration, general vendor library, paired-page overhead measurement or performance claim follows from these checks. The [plain-page comparison](../verification-plan.md#implementation-overhead) is still pending.
