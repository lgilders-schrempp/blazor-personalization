# EXP-003 · Historical mid-edit layout results

For current behavior, see [personalization mode results](EXP-003-personalization-mode.md). All source paths and test names below refer to the preserved revision.

**16 December 2026 · [Steps 5–7](../implementation-plan.md#layer-2--blazor-framework) · Interactive Server without prerendering**

## Research baseline

**Historical implementation · `b2c3c650c92ca48cbf9106c8aff9f4439ad0d542`**. This report, its WEB IDs and the 42 browser runs below refer to the original draft-preserving workflow. That revision contains the full source, datasets, checks, requirements and run instructions together. To reproduce it independently of later changes, export that snapshot to a new ZIP file from the repository root, extract it and follow its README.

```powershell
git archive --format=zip --output=EXP-003-b2c3c65.zip b2c3c650c92ca48cbf9106c8aff9f4439ad0d542
```

[WEB-009 and WEB-012](../sivas-web-requirements.md#personalization-mode) now separate personalization from business editing. The [revised acceptance checks](../acceptance-criteria.md#personalization-mode-checks) have [separate evidence](EXP-003-personalization-mode.md).

**Finding.** One registration can move a field between real group elements. A sibling reorder reused the editor node. Crossing groups recreated it. The stock integer editor lost its rejected input and parse error on the first move. The historical number adapter (`SivasInputNumber.cs`) and browser draft handling (`SectionOutlet.razor.js`) preserved the tested edits. Wrapping arbitrary editors alone remains unproven.

The full Release solution built with zero warnings or errors. [Browser checks](../../../checks/EXP-003/browser.cjs) passed all 42 runs. The runner exercised 18 scenarios with native text, the same 18 with a composed Radzen carrier and six registration scenarios once each. Chrome 158.0.8127.91 ran headlessly on Windows. The host used .NET 10 and Radzen.Blazor 13.6.1. Use the README in the exported revision for the corresponding form, dependencies and browser runner.

## Step 5 · Registration

The [screen](../../../src/Sivas.Personalization.Blazor/SivasScreen.razor.cs) keeps a [registry](../../../src/Sivas.Personalization.Blazor/Registration.cs) of mounted sections, groups and items. A composed editor passes its metadata to its inner item. The item registers the fragment and unregisters on disposal. A local change requests a new pass. Each [section outlet](../../../src/Sivas.Personalization.Blazor/SectionOutlet.razor) renders its own authorized fragments. The screen receives the complete result and each attached section handler receives only its local result.

The initial mixed declaration had seven fields, one declaration snapshot, one resolution and one callback for each of two sections. Reversing the first two fields, removing Reference while tightening Quantity, reinserting Reference and reversing back gave five snapshots and five resolutions in total. Switching to Outdated gave six resolutions but still five snapshots. Reapplying that JSON and changing read-only state left the counts unchanged. The unknown ID was reported once at screen level.

The original per-render collection passed those checks. The audit exposed two assumptions. Blazor can skip an unchanged wrapper entirely, and parameter delivery order can differ from markup order. The screen keeps fixed cascading contexts alive across renders. A [browser helper](../../../src/Sivas.Personalization.Blazor/SivasScreen.razor.js) reads the relative positions of hidden declaration markers. The screen accepts only a complete permutation from the current structure. Membership, parentage, permissions and constraints come from the server. Core still validates and resolves one combined declaration.

Editor bindings that lose access are retired before any pending order read completes. Equivalent inputs reuse the previous resolution. A later layout can render while an earlier callback waits. Callback sets run in resolution order and stop on disposal.

### Declaration order cache

Layer 2 owns the cache for one screen instance. Neither the application nor a component library has to announce a change. The registry tracks structural changes separately from ordinary parameter refreshes. The screen reads marker order on initial registration and after the following changes.

- Adding, removing or replacing a mounted declaration changes the registry. A replacement needs new marker tracking even when it keeps the same public ID.
- Reordering retained keyed declarations can skip registration entirely. A hidden `sivas-order-marker` custom element checks its relative position on reconnection. It signals a changed sequence during the DOM update. The earlier mutation observer could report a move after Blazor published a simultaneous width change, causing two callbacks.

The screen reuses the index order, including a read already in flight, with fresh metadata and fragments. It ignores superseded replies. A dataset can change editor widths, order and destination groups without changing the original declaration order. The UI can also revoke access or hide a mounted field without a new order read. Conditional Razor markup that unmounts the declaration is a structural change.

**Measurement.** A Chrome debugger counter at the browser reader entry point measured calls on the main order form before caching (`e4a84b9`) and after caching. Both runs used the same actions on the native path. These are counts of order reads, excluding module loading and other Blazor traffic.

| Action | Before | Cached | Cached layout resolutions |
|---|---:|---:|---:|
| Initial page load | 2 | 1 | 1 |
| Focus Reference | 0 | 0 | 0 |
| Type five letters | 5 | 0 | 0 |
| Left arrow | 1 | 0 | 0 |
| Tab to commit | 1 | 0 | 0 |
| Expand experiment controls | 0 | 0 | 0 |
| Reapply the same dataset | 1 | 0 | 0 |
| Switch to Resized | 2 | 0 | 1 |
| Reverse two declarations | 2 | 1 | 1 |
| Enable read-only mode | 1 | 0 | 0 |

The main form went from 15 order reads to 2 across the sequence. With caching, the isolated screen read its order once at load and zero times during subsequent actions. The [browser regressions](../../../checks/EXP-003/order.cjs) count calls at the actual JS reader. `DeclarationOrderCache` covers both carrier implementations and same-ID replacement. `StructuralOrderChanges` checks insertion, removal, keyed moves, simultaneous width changes and local revocation. `PendingOrderRead` holds a reply while the screen changes and verifies that the latest layout wins.

## Step 6 · Native move and return

Use **Experiment controls** to choose the stock number comparison before editing. Enter `1.5` for the integer quantity, press Tab to produce the real parse error, then refocus it. Use Alt+4 for Relocated and Alt+1 for Default. The model stays at 7 and the quantity callback count stays at zero.

| Observation | Stock number | Adapted number |
|---|---|---|
| Before moving | 1.5, one error, mount 1 | 1.5, one error, mount 1 |
| In shipping | 7, no parse error, mount 2 | 1.5, one error, mount 2 |
| Back in details | Failed on the first move | 1.5, one error, mount 3 |
| Invalid submit and correction | Failure reproduced separately | Submit blocked, then 12 committed once and submitted once |

Before browser restoration the stock move also lost focus. With the browser observer, focus returned even for the stock control. The adapter keeps Blazor’s `InputNumber<int>` parser, records its rejected text and error in a field-owned validation store, and clears that store on correction, removal, revoked access or session replacement. Switching to the stock comparison starts a new edit session.

At a 1440 × 940 viewport the quantity wrapper measured 454.70 of 606.28 CSS pixels in Details (75%), 224.86 of 449.72 in Shipping (50%), then 454.70 back in Details. The measurement includes the field gutter. Labels, help, editor and validation moved inside the destination group.

## Step 7 · Browser evidence

The [experiment page](../../../experiments/EXP-003/Components/Pages/Home.razor) owns the model, edit context and application permissions. It starts with the [Core fixture](EXP-003-core.md#dataset-results). The **Use Radzen for carrier** switch replaces the native text wrapper with [SivasTextBox](../../../src/Sivas.Personalization.Radzen/SivasTextBox.razor) at the same declaration position. Both runs use the same adapted Blazor number editor unless the stock comparison is selected. The Blazor library references only Core and the ASP.NET Core shared framework.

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

These observations cover [Q-009 through Q-012](../acceptance-criteria.md#audit-cases) on the exercised paths. Chrome fired a change event even during a focused sibling permutation. A per-section layout revision now distinguishes removal during rendering from a user blur. The browser observer retains pending input locally, restores supported selection and commits a restored draft once on blur or before its form submits if the browser did not emit change. It does not move DOM nodes.

## Layer 2 audit regressions

The seven original cases failed against `9e4f632`. The [regression checks](../../../checks/EXP-003/audit.cjs) use the existing order form and a separate [registration fixture](../../../experiments/EXP-003/Components/Pages/RegistrationChecks.razor). The table records the corrected behavior.

| Case | Check and observation |
|---|---|
| WEB-009, WEB-010 · Submit a restored draft | `RestoredSubmit` blocked `1.5` and submitted 12 and the edited carrier on Enter after moves. Reveal followed by submit without refocusing also blocked invalid input and submitted 17. Repeated submission produced no extra change callbacks. |
| WEB-008, WEB-010 · Retained declarations | `RetainedSection` applied a 40% width inside a parameterless wrapper, then removed the field on local revocation. `RapidRegrant` discarded pending and rejected drafts when access returned before the order query completed. |
| WEB-010 · Invalid nesting | `NestedDeclarations` rejected a group inside a denied group and a section inside a denied section. The fixture caught both developer errors before either prohibited editor appeared. |
| WEB-009 · Incomplete numbers | `PartialNumber` preserved a lone minus sign across a move. Typing 2 yielded −2 and the application range check blocked submission. An incomplete `1e` also survived a move and remained invalid. |
| WEB-002, WEB-008 · Markup order | `StableSiblingOrder` kept a direct field before a composed sibling with a constant ID through unchanged rerenders, insertion and removal. Removing the inner item dropped its registration. An independent keyed swap also changed the displayed order. |
| WEB-008, WEB-011 · Delayed callbacks | `OrderedCallbacks` displayed the 40% layout while the 30% handler waited. Both section and screen notifications completed in 30%, 40% order. Removing the screen prevented remaining callbacks. |
| WEB-009 · Backward selection | `BackwardSelection` preserved the selection direction and range 8–10. One more Shift+Left extended it to 7–10. |

## Limits and next comparison

- Interactive rendering uses JavaScript and custom elements for declaration order. The measurements count reads. End-to-end latency and independently delayed asynchronous declarations remain untested.
- The adapted number editor uses `type="text"` with `inputmode="decimal"` because Chrome exposes an incomplete numeric edit as an empty value. Blazor parses on change and the form validates the model. The adapter gives up native spinners and browser enforcement of `min`, `max` and `step`. The stock input remains available for comparison.
- One text or number input per field was exercised. The numeric adapter targets non-nullable value types and was tested with integers. Other controls, multi-input composites, nullable parsing, IME interaction and reconnects remain open.
- The width rule uses typed CSS `attr()`. Desktop Chrome and a 390 × 844 phone-sized viewport were checked. Other engines, real mobile devices and screen readers remain unverified.
- The Radzen wrapper originally lived in the experiment and moved to the [Layer 3 library](EXP-008-radzen-integration.md#standalone-radzen-library) in EXP-008. No production SIVAS host integration, general vendor library, paired-page overhead measurement or performance claim follows from these checks. The [plain-page comparison](../verification-plan.md#implementation-overhead) is still pending.
