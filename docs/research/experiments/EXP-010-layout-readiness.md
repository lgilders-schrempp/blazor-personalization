# EXP-010 · Application readiness for incoming layouts

**18 December 2026** · [Plan](../proposals/EXP-010-layout-readiness.md) · [Run instructions](../../../README.md#run-exp-010) · [Acceptance](../live-configurator-acceptance.md#incoming-layout-readiness) · [Q-022](../open-questions.md#application-integration)

## Decision

**Use an application reservation for screens that have a reliable safe point.** The shipment application deferred incoming layouts while the user edited a date or carrier. After Save or explicit Discard it presented a read-only view, granted the reservation and held off a competing Edit request until layout presentation and browser unlock finished. Save could also leave the record in editing mode, with the layout still queued.

The [host](../../../experiments/EXP-010/EXP-010.csproj) references the Blazor framework and Radzen.Blazor 13.6.1. It links the [same date](../../../experiments/EXP-009/Components/TrialDate.razor) and [list](../../../experiments/EXP-009/Components/TrialList.razor) fixtures as EXP-009. No configurator, SIVAS Radzen integration library or new browser script participates. The vendor's own runtime and the existing framework guard still load.

## Comparison

| Approach | What happened | Implication |
|---|---|---|
| EXP-009 control | A choice activated synchronously at browser lock acquisition changed the draft on both controls. | A disabled fieldset alone cannot protect an external popup. |
| A · [EditorHold](../../../experiments/EXP-010/Components/EditorHold.razor) | Holding `EditorReadiness.BeginChange()` while editing deferred both layouts. It also blocked ordinary Save even with no pending callback. Explicit Discard could end the hold. | Continue using this signal for actual pending editor work. Using it for a whole business state can prevent the transition needed to leave that state. |
| One-time check | The application was ready at the first check. An Edit request reopened the form before browser acquisition completed. The incoming layout then moved a field during editing. | Sampling readiness once leaves an unprotected interval. |
| B · [ReviewReadiness](../../../experiments/EXP-010/Components/ReviewReadiness.cs) | The application refused new editing during acquisition and through unlock. The latest eligible layout applied without changing a value or generating a business callback. | Prefer an exclusive reservation for incoming layouts. The user can retry Edit after release. |

### Ownership

- **Layer 4** defines a safe point. In [ShipmentForm](../../../experiments/EXP-010/Components/ShipmentForm.razor.cs), Review replaces the editable controls. The application waits for that view to be presented before signalling readiness. A dirty flag alone cannot distinguish a clean but open editor from this state. Application code decides when to save, validate or discard.
- **Layer 2** keeps one latest-revision queue in [PersonalizationSession](../../../src/Sivas.Personalization.Blazor/PersonalizationSession.cs). The [form owner](../../../src/Sivas.Personalization.Blazor/SivasPersonalization.Delivery.cs) checks ordinary readiness, obtains the application reservation, then asks the existing browser guard to lock. Save confirmation and preview exit cannot bypass a required reservation. A revision arriving during acquisition replaces the queued one. A revision arriving during release gets another opportunity after unlock.
- **Layer 3** continues to forward bindings and track their actual callbacks. Neither trial component knows the delivery policy. Core, preference JSON, the optional configurator and both reusable Radzen wrappers are unchanged.

### Integration effort

A screen opts in through one parameter on the existing form. A policy can be shared as an implementation across screens. Its mutable instance belongs to a single mounted form.

```razor
<SivasForm RecordKey="_number" EditContext="_context"
           LayoutReadiness="_gate" OnSubmit="Save" OnDiscard="Discard">
    <ChildContent>
        @* Existing layout declarations and application editors *@
    </ChildContent>
</SivasForm>
```

[ILayoutReadiness](../../../src/Sivas.Personalization.Blazor/ILayoutReadiness.cs) has two members. `TryReserve()` returns null to defer or an `IDisposable` to hold the safe point. The `Ready` event asks the owner to retry. It never forces acceptance. See the [contract and lifecycle](../scope-and-architecture.md#incoming-layout-readiness).

The [source check](../../../checks/EXP-010/dependencies.cjs) counts nonblank lines including comments. A used 8 lines for the existing readiness hold. B used 48 lines in the application policy, including comparison counters and the one-time-check variant. The framework contract and delivery helper used 11 and 62 lines respectively, plus wiring in the form, owner and session. These counts exclude screen workflow, fixtures and tests. The main integration cost is identifying a safe state and enforcing it at **every** route back into editing.

## When the calendar exception is needed

The [EXP-009 finding](EXP-009-external-popups.md#why-the-add-on-cannot-replace-the-exception) is resolved for **incoming delivery on this workflow**. The layout can wait until no interactive popup exists. No extra Layer 3 JS is needed for that purpose.

Keep the existing WEB-073 calendar safeguard for now. This experiment did not replace live configurator protection or prove safe delivery on continuously editable screens. Layer 4 owns its business Save policy. Choosing a safe time for incoming layouts does not by itself protect a detached control during a long Save. A screen that never offers a safe point can defer a layout indefinitely.

## Verification

The [browser suite](../../../checks/EXP-010/browser.cjs) exercises both trial editors with events at the actual lock boundary. It pauses acquisition and release independently, tests overlapping revisions and Save while continuing to edit, rejects invalid input, holds binding callbacks and replaces records. It verifies release after browser refusal, retry, removal and independent forms. Test-only interception delays the browser module. The application contains no test-specific JavaScript.

Four EXP-010 reproductions remain separate from acceptance. `date-controlRace` and `list-controlRace` show the original limitation. `editorHoldBlocksSave` and `checkOnlyRace` distinguish the two rejected approaches.

### Full regression

.NET SDK 10.0.400, Interactive Server and Chrome 158.0.8127.91. All 66 Core checks passed without skips. The Release build had zero warnings and errors. The dependency, footprint, API metadata and invalid-width compiler checks passed. The locally packed Core, Blazor and Radzen assemblies matched the binaries used for verification.

| Browser acceptance cases | Passed |
|---|---:|
| EXP-003, 004, 005 and 006 | 475 |
| EXP-007 baseline, variants, isolation and keyboard checks | 616 |
| EXP-008 and the architecture suite | 42 + 7 |
| EXP-009 | 35 |
| EXP-010 | 18 |
| **Total** | **1,193** |

Count each scenario once per target. Three earlier cases passed on retry. EXP-005 Radzen `NoLayoutChange` and EXP-007 B Radzen `Restrictions` reported browser console errors during the parallel run. The first retry of `NoLayoutChange` timed out while switching the editor. EXP-007 B `resetReadiness` reported `ERR_NO_BUFFER_SPACE`. All three passed with the same assertions and binaries. No specific cause was established for the first two console errors.

The 12 diagnostic reproductions across EXP-008, EXP-009 and EXP-010 and the 18 EXP-007 comparison runs completed separately from acceptance. The EXP-010 asset check now recognizes the SDK's fingerprinted vendor script name.

### Limits

Evidence covers Interactive Server and local in-memory shipment data. A production SIVAS workflow, delayed remote lookups, reconnection, real persistence and other control families remain unverified. Next, identify the natural safe points on a representative continuously editable screen before changing the default adapter.
