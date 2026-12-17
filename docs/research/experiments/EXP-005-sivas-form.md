# EXP-005 · SivasForm

**MVP 01 · Layer 2 · 17 December 2026** · [Plan and target API](../proposals/EXP-005-sivas-form.md) · [Requirements](../sivas-web-requirements.md#sivasform-and-dirty-state) · [Acceptance](../live-configurator-acceptance.md#sivasform-and-dirty-state)

## Stage 0 · Comparison

The new host started from all 12 tracked EXP-004 files at `cc34736`. Before migration, they matched after changing only the experiment name. The Release build had zero warnings and errors. The three business checks, five checklist checks and three identity checks passed, including the native and Radzen orders and simultaneous previews. [EXP-004](EXP-004-application-integration.md) and its runners remain available.

## Stage 1 · One decision path

The [screen owner](../../../src/Sivas.Personalization.Blazor/SivasPersonalization.razor.cs) guards business actions and resumes only a confirmed request. A [custom decision](../../../src/Sivas.Personalization.Blazor/DirtyResolution.cs) can invoke one guarded operation. The browser tracks edits made while an application dialog is open, including input that has yet to reach the edit context. A blur that commits an already buffered value does not count as another browser edit.

All 21 existing prompt, workflow, guard and checklist cases passed, as did [nine new decision checks](../../../checks/EXP-005/decisions.cjs). The fixture verified clean bypass, confirmation, decline, missing acknowledgement, late actions, competing submits, invalid numbers and recovery. An unconfirmed staged change could not open preview.

## Stage 2 · Standard form

[`SivasForm`](../../../src/Sivas.Personalization.Blazor/SivasForm.razor) supplies the actions, notice, protected business region, keyed form and screen. The [order](../../../experiments/EXP-005/Components/Pages/Home.razor) requests a guarded record change. The application still chooses and loads the replacement. This removed its second prompt and navigation flags.

The first migration passed three business, six workflow and ten native and Radzen mode checks. The [target page](../../../experiments/EXP-005/Components/Pages/Target.razor) uses the agreed markup directly. Its first post-Cancel edit ran while the browser was still inert. The [check](../../../checks/EXP-005/target.cjs) now waits for unlock and verifies the typed value. After sharing the navigation prompt, all 17 business, workflow, stale decision and target cases passed. Layout Save publishes the authorized JSON snapshot. Cancel and business operations do not write preferences.

## Stage 3 · Checklist integration

The standard checklist passed all five batch and validation cases and three identity cases before adding custom resolution. The [custom checklist](../../../experiments/EXP-005/Components/Pages/Checklist.razor) supplies its own decision UI. Its ordinary actions remain available. [Five browser cases](../../../checks/EXP-005/batch.cjs) covered cancellation and restoration, delayed confirmation, rejection, newer staged edits after submission and an external layout during review. A parent confirmation of an older batch did not clear the later edit or start preview.

## Stage 4 · Independent business actions

[Order and checklist checks](../../../checks/EXP-005/block.cjs) covered the four order entry paths, retyping the original value, partial numbers, independent batch Save and Discard, partial callback configurations, deferred delivery and a [mixed pair](../../../experiments/EXP-005/Components/Pages/Mixed.razor). All 12 passed. The first selector matched both the order and an isolated example. The check now targets the fieldset carrying the record generation.

A blocked attempt leaves no pending request. `OnSubmit` and `RunDiscardAsync` let ordinary application controls use the guard without supplying resolution callbacks. In the custom workflow a resolver awaits the application decision, then runs the chosen business operation through the request. Custom resolution takes precedence when standard callbacks are also present. The screen still decides what a successful commit means.

## Stage 5 · Verification

[WEB-062 through WEB-066](../live-configurator-acceptance.md#sivasform-and-dirty-state) extend the EXP-004 checks. Use the [run instructions](../../../README.md#run-exp-005) to repeat the browser runs.

- **WEB-062.** [The target API](../../../experiments/EXP-005/Components/Pages/Target.razor) starts with a saved width. A local Save emits one authorized JSON document through `OnLayoutChanged`. An incoming layout neither writes back nor changes which snapshot the callback receives if delivery coincides with Save.
- **WEB-063 and WEB-066.** All three [stale prompt cases](../../../checks/EXP-005/stale.cjs) initially failed. The original prompt could save or discard later input or navigate away. The owner now records both browser and managed revisions before displaying either prompt type. All three passed after the fix.
- **WEB-064 through WEB-066.** A deliberately incorrect acknowledgement could enter preview with a partial number still present. A tenth decision case reproduced that gap. The owner now checks the rendered region under the same lock before entry. Invalid input prevents preview and a subsequent explicit restoration succeeds.
- **Compatibility.** The EXP-004 test that delays lock acquisition now forwards all other guard exports. Its assertions are unchanged. The original host passed all 29 business, guard, workflow, checklist and audit checks against the updated library.

### Check matrix at `26d9fa1`

The Release solution built with zero warnings and errors. The Core runner passed 63 checks with none skipped. On Chrome 158, the final EXP-005 build passed the following browser cases. Stage counts above describe earlier checkpoints and retries. They do not add to these totals.

| Cases | Passed | Failed |
|---|---:|---:|
| Inherited registration, native and Radzen | 112 | 0 |
| EXP-004 business, guard, workflow, checklist and audit | 29 | 0 |
| Target API and preference delivery | 3 | 0 |
| Guarded decisions and stale prompts | 13 | 0 |
| Custom batch review | 5 | 0 |
| Block-only, partial callbacks and mixed screens | 12 | 0 |
| **EXP-005 total** | **174** | **0** |

One earlier Radzen `SelectionTransitions` run reported two browser console errors. The runner did not capture their text. The case passed twice with diagnostics, then in the targeted guard checks and the final full run. The cause remains unconfirmed.

## Audit regressions

The independent review of `26d9fa1` found three ways to lose edits and one ignored layout Save. Each was reproduced before the change.

| Requirement | Regression evidence |
|---|---|
| WEB-055, WEB-057 | [Ordinary Restore](../../../checks/EXP-005/stale.cjs) preserves unblurred input typed before the browser lock, even with another button activation. A fresh Restore succeeds. |
| WEB-057, WEB-066 | [Standard and custom decisions](../../../checks/EXP-005/stale.cjs) reject an unrelated managed edit during a partial or equivalent numeric edit. The original buffered blur still permits Save. |
| WEB-054, WEB-057 | [Paused navigation](../../../checks/EXP-005/navigation.cjs) keeps the record locked through clean and confirmed loads, defers incoming layouts and allows retry after cancellation. |
| WEB-054, WEB-062 | [Layout Save](../../../checks/EXP-005/target.cjs) waits for the current declarations, exports the authorized local JSON once and then releases the record. Cancel withdraws the pending write. |

The [custom review checks](../../../checks/EXP-005/batch.cjs) also deliver two distinct layouts during review or preview. Each case observes one preview entry and a direct transition from the original width to the latest width. The earlier delivery never appears.

At `1b619ad`, Chrome 158 passed all 187 EXP-005 cases and 29 compatibility cases on the original EXP-004 host. Follow-up testing exposed another Restore race when a second button replaced the original activation before the guard sampled it. The framework now captures that revision inside the button event. The strengthened Restore check and affected suites passed on both hosts (66 EXP-005 and 12 EXP-004 cases). These are targeted reruns.

The browser guard sends start and end notifications for ordinary button activations inside the protected region and for the original pending change during a prompt. It sends no field values. Programmatic Discard outside a button handler samples the browser when the operation reaches it. The cost of the additional notifications has not been measured.

## Requirements review after `95e3db0`

| Requirement | Regression and outcome |
|---|---|
| WEB-053, WEB-057 | A [paused order load](../../../checks/EXP-005/navigation.cjs) used to replace a newer draft. The application checks the captured edit context after loading. Both switching records and returning to the same key preserve later edits and allow fresh navigation. |
| WEB-057, WEB-066 | Rebinding a draft on the same record previously left an old prompt active. [Standard and custom checks](../../../checks/EXP-005/decisions.cjs) now verify that the old choice loses authority. An acknowledged restoration can still rebuild the form and continue once. |
| WEB-030 | The [drag marker](../../../checks/EXP-003/move.cjs) appeared before fixed Tracking even though the label and drop placed Quantity after it. The marker now follows the permitted slot on both editor paths. |
| WEB-041, WEB-043 | The [Core reset checks](../../../checks/Sivas.Personalization.Core.Checks/EditChecks.cs) and [browser replay](../../../checks/EXP-003/export.cjs) cover a position retained after reversing an edit. Reset removes newly redundant orders in the affected group while preserving hidden fields, independent widths and imported reservations. |

The Release solution built without warnings or errors. All 66 Core checks passed. Across the four changes, 93 distinct targeted EXP-005 browser cases and all 29 EXP-004 compatibility cases passed in Chrome 158.

## Full browser rerun

After all four review fixes, **195 of 195 browser cases passed** on the EXP-005 host at `1f11142`. This [full run](../../../README.md#run-exp-005) includes the targeted EXP-005 cases above.

## Integration cost

The comparison and line ranges below describe `26d9fa1`, before the audit fixtures. The 26 and 19 line estimates exclude preference storage and use intermediate standard pages that were not committed separately. The final pages at that commit give reproducible counts of 28 and 21 under the same exclusions.

Follow the [paired comparison rule](../verification-plan.md#implementation-overhead). The counts below are manual classifications of nonblank additions relative to the plain pages at `995e4b1`. The [original EXP-004 report](EXP-004-application-integration.md#integration-cost) measured 35 and 20 at `ea4fd1d`. Recounting the audited version at `cc34736` includes the revised prompt handlers and the browser ID prefix parameter.

| Recurring additions | Order | Checklist |
|---|---:|---:|
| Audited EXP-004, Razor + C# | 18 + 22 = 40 | 12 + 8 = 20 |
| EXP-005 standard workflow before adding variants | 14 + 12 = 26 | 11 + 8 = 19 |
| Reduction for the equivalent standard workflow | 14 | 1 |
| Final pages with expanded callback declarations, excluding the custom dialog and test switches | 16 + 12 = 28 | 13 + 8 = 21 |

The standard checklist clears the provisional target of fewer than 20 additions. The order still exceeds it. The largest saving came from removing the separate navigation prompt and continuation logic. Both pages use six lines for the header, actions and child-content tags. The checklist still explicitly confirms the no-change, accepted batch and restore paths. Hiding those decisions would weaken its validation contract.

### Counting notes

The standard counts use the Stage 2 order and Stage 3 checklist before adding workflow selectors. Splitting each form's standard callbacks over more lines for the test variants added two lines to each final Razor count. Screen-specific helpers, named content slots, new record guarding and business acknowledgements count. Field declarations, existing business logic, test selectors, presets and inspector output are separate. The same 22 order and 7 checklist wiring lines were removed from the plain baseline in both comparisons.

| Page | Audited additions at `cc34736` | EXP-005 additions in the final page |
|---|---|---|
| Home.razor | 19–20, 28–32, 35, 42, 52–55, 61–62, 121, 242, 245 | 21–22, 24–27, 29, 34–36, 38, 40, 49, 109, 230, 236 |
| Home.razor.cs | 5, 16–17, 25–26, 31, 115, 117–119, 155, 157–165, 169, 203 | 5, 15–16, 27, 111–112, 145, 147–149, 153, 182 |
| Checklist.razor | 14–15, 19, 22, 24–25, 27, 30–31, 62, 67, 105 | 27–30, 32–33, 38–39, 41–42, 71, 75, 114 |
| Checklist.razor.cs | 2, 9–10, 83, 102, 120, 163, 172 | 3, 12–13, 114, 133, 151, 194, 203 |

- **Workflow variations.** The example custom checklist adds 12 Razor lines (16–26 and 31) and 16 C# lines (30–31, 35–36, 38–41, 43–49 and 209), including its own dialog. Block-only removes the two prompt callbacks. This experiment retains ordinary submit and restore controls and switches configurations by route. The order adds a five-line restore button branch. The checklist reuses its existing button.
- **Declaration cost.** The same seven order fields and four per-row checklist declarations were retained. Of 63 order-page `DomId` references, 47 are inside the inspector. There is no page JavaScript, direct interop, session construction or personalization lifecycle override. The two order-page refreshes track editor mounts and force record replacement in the test fixture.
- **Raw page diffs.** Across both files per page, ignoring whitespace, the final order is +340/−156 and checklist +94/−28 against `995e4b1`. Against `cc34736` they are +116/−136 and +65/−23. These figures include experimental controls, all workflow variants and moved code. Compare corresponding files under `experiments/EXP-004/Components/Pages` and `experiments/EXP-005/Components/Pages`.
- **Reusable work.** Layer 2 changed by +369/−39, including the new form and decision type. The Core, JSON schema and vendor adapter are unchanged.

## Limits

The measurements cover these forms on Interactive Server in Chrome with one composed Radzen editor path. The target page stores preferences in memory. Long-term storage, recovery after disconnect, other browsers, vendor popups outside the guarded region, physical touch and performance remain unverified. Keep screen IDs distinct when composing instances. Repeated DOM references and the cost of custom application UI remain visible in the example pages.
