# Live configurator acceptance criteria

**FEAT-002 through FEAT-007 · Agreed behavior · [EXP-003 results](experiments/EXP-003-live-configurator.md)**

A user can personalize the running order form, inspect the result, and reproduce it from JSON. These checks extend the [FEAT-001 baseline](acceptance-criteria.md). The [implementation plan](live-configurator-plan.md) gives the build order. The experiment records evidence for both editor paths by stage, including the [field body and resize edge checks](experiments/EXP-003-live-configurator.md#field-body-and-resize-edge).

Run the shared workflow with native Blazor editors and again with the composed Radzen Carrier. Exercise the actual Carrier as well as Quantity. Start each independent case with a clean record and known preferences unless stated otherwise. Compare business values, callbacks and submit counts before and after each interaction. Use the same declarations for export and replay.

## FEAT-002 · Interactive resizing

[WEB-014 through WEB-022](sivas-web-requirements.md#feat-002--interactive-resizing)

| Exercise | Pass condition |
|---|---|
| Inspect the form before and after entering personalization mode. Hover inside and just outside the rightmost 8 CSS px at the top, middle and bottom of an eligible field. Try Tracking with resizing prohibited and a field under a group veto. | The eligible strip blends into the field at rest. In personalization mode it shows a visible edge highlight and an `ew-resize` cursor on hover. Outside that strip the edge highlight and resize cursor are absent. A veto blocks both edge resizing and the panel action. |
| From Quantity’s right edge, move 4 CSS px, then reach 5 CSS px and drag from 75% to 40%. Use the resize arrow-key shortcut to reach 41% and return. Change the group’s rendered width. | The width preview starts at 5 CSS px, follows the pointer and shows a live percentage. Each key step changes one percentage point. At 40% the field occupies 40% of its current group at both sizes. |
| Drag past a 25% minimum and a 50% destination maximum. Repeat using the keyboard. | The preview and accepted width stop at the respective boundary. No out-of-range request is produced. |
| Start with an automatically sized field. Start and cancel a drag, then resize and reset its width. | The resize starts at the rendered width without a jump. Cancel preserves automatic sizing. A completed resize sets an explicit percentage. Reset removes the override and restores automatic sizing within current limits. |
| Enlarge a field until its neighbor wraps, then shrink it. | The other fields retain their configured widths and logical order throughout. |
| Complete one resize, start another and press Escape. Then test layout Cancel and Save in separate sessions. | Escape restores the width at gesture start and stays in the configurator. Cancel restores the entry preferences. Save keeps the completed change, which survives export and reapplication. |
| Repeat 100 complete resize cycles between two known widths. Revoke resize permission during a separate drag. | No drift, duplicate editors, orphan gesture indicators or business callbacks. Revocation aborts the gesture. A late release cannot reapply it. |

## FEAT-003 · Interactive reordering

[WEB-023 through WEB-027](sivas-web-requirements.md#feat-003--interactive-reordering)

| Exercise | Pass condition |
|---|---|
| Start with A B C D. From D’s body, move 4 CSS px, then reach 5 CSS px and drag D before B. Repeat from D’s right edge with resizing prohibited and by keyboard from the same starting layout. | The pointer gesture starts at 5 CSS px. The right edge acts as part of the body when resizing is prohibited. The indicator shows slot 2 and each path yields A D B C. After Save, DOM order, visible order, Tab and Shift+Tab agree. Reloading the export gives the same order. |
| Fix B at slot 2 and move C first. Try reordering B and targeting its occupied slot. | The result is C B A D. B cannot initiate a reorder or be displaced. An invalid attempt leaves the previous preview intact. |
| From A B C D, temporarily hide A through the application. Place D in logical slot 2 and show A again. | The visible sequence is D B C while A is hidden, then A D B C. No user visibility preference is generated. |
| Move the indicator across several positions, then cancel before dropping. | The prior sequence and preferences remain intact. The indicator disappears. |

## FEAT-004 · Movement between groups

[WEB-028 through WEB-032](sivas-web-requirements.md#feat-004--movement-between-groups)

| Exercise | Pass condition |
|---|---|
| Drag Quantity by its body with its 75% default from Details to Shipping, capped at 50%. Move it back without explicitly resizing. | The destination preview shows placement and 50%. The drop renders one complete field there. Returning restores 75%. The temporary cap never becomes a width override. |
| With resizing prohibited at the destination, repeat at 75% and then with a 45% default. Try disjoint width ranges. | Reject 75% and disjoint ranges without changing the preview. Accept 45% at its protected default. |
| Try a different section, a group that rejects arrivals, an excluded target and a permitted empty group. | Prohibited targets are distinguishable and cannot accept a drop. The empty group accepts the field at slot 1. Unauthorized groups are never exposed. |
| Allow movement but prohibit reordering. Move B to a group containing D E. | The destination resolves to D E B. The user cannot force a position. |
| Save a move, resume editing, trigger a validation failure on the moved field and correct it. | The label, help, editor and validation display travel together. The error appears once at the new location and clears on correction. Submission and callbacks work once. |

## FEAT-005 · Live configuration panel

[WEB-033 through WEB-039](sivas-web-requirements.md#feat-005--live-configuration-panel)

| Exercise | Pass condition |
|---|---|
| Hover over Quantity’s body and edge. Click the edge without dragging, change its width, click Carrier’s body and return to Quantity with less than 5 CSS px of pointer travel. | Hover outlines the field. Both the body and edge select the field and highlight its group. A click or movement below the threshold makes no layout change. Defaults and effective values match the current declaration and preview. Selection changes retain edits. |
| Set width, position and destination from the panel. Repeat the same operations through direct manipulation. | Each valid change updates the form and panel together. Equivalent operations produce the same resolved layout. A constrained destination shows the effective width. |
| Inspect a field with independent resize, reorder or movement restrictions. Attempt a prohibited or invalid value. | The panel explains disabled actions. No invalid change replaces the last valid preview. Other permitted actions still work. |
| Start with Combined. Reset the width of Quantity, then reset Quantity as a whole. | The first reset keeps Shipping and its position, showing the default limited to 50%. The second removes Quantity’s requests. Carrier and other independent requests survive. |

## FEAT-006 · Configuration generation

[WEB-040 through WEB-044](sivas-web-requirements.md#feat-006--configuration-generation)

| Exercise | Pass condition |
|---|---|
| From defaults, set Quantity to 40%. Inspect the live JSON, then return to 75%. | Only Quantity’s `widthPercent` deviation appears. Returning to the default removes the redundant entry. The original dataset remains unchanged. |
| Combine a resize, reorder and move. Edit a single property, export and apply the result to a fresh screen. | Each completed edit produces readable v1 JSON. Independent requests survive. Membership, one-based order and effective widths match the preview, including on a second export and replay. |
| In A B C reserve B at 2 and request C first. Separately round-trip an automatically sized field without a width override. | The first layout replays as C B A. The necessary reservation survives. The automatic field stays automatic. |
| Repeat and reverse edits, then use whole-layout Reset. | No redundant overrides or drift accumulate. Reset previews `{"version":1,"components":{}}`. Save accepts it. Cancel restores the session’s entry layout. |

## FEAT-007 · Reusable personalization mode

[WEB-045 through WEB-050](sivas-web-requirements.md#feat-007--reusable-personalization-mode) · [Integration requirements](sivas-web-requirements.md#integration-requirements)

| Exercise | Pass condition |
|---|---|
| Run the existing [clean-entry and exit cases](acceptance-criteria.md#personalization-mode-checks) through the reusable controls. Include unblurred input, rejected numbers, failed saves and incoming layouts. | All current safeguards still hold. Configuration starts only on a clean record. Business fields remain locked while the configurator is operable. |
| Make several edits. Save in one run and Cancel in another. | Save accepts all edits together. Cancel restores the entry preferences under current permissions. Neither path submits or changes the business record. Normal editing resumes after the layout is ready. |
| Start a gesture and attempt a competing gesture or panel edit. Remove the selection, revoke access or change the allowed range before release. | Only one action can change the preview. Stale input cannot override the latest rules, recreate unavailable content or affect a replacement record. |
| Use two independent screens. Inspect the host and repeat with the Radzen carrier. | Selection and preview stay local. The existing declarations suffice. The host supplies business policy without per-field gesture handlers, a second layout definition or a custom configuration panel. |

### Application integration

**WEB-051 through WEB-059 · [EXP-004 baseline](experiments/EXP-004-application-integration.md#verification-and-limits).** Repeat these checks through `SivasForm` in EXP-005. The earlier results cover the original contract and standard workflow. Run the full Core checks and exercise the [browser scenarios](verification-plan.md#implementation-sequence) against the migrated order form with native editors and the composed Radzen Carrier. The [EXP-003 results](experiments/EXP-003-live-configurator.md) establish the behavior to preserve.

| Exercise | Pass condition |
|---|---|
| WEB-051, WEB-055 · Run the migrated page without `Home.razor.js` or page interop. Try entry before blur, after retyping the original value and with an incomplete number. Try input or submit while the lock is being acquired. | The framework detects edits even when the model is unchanged. Input that arrives before locking cannot be lost. Once locked, no business change or submission gets through. No application script replaces the guard. |
| WEB-052, WEB-056, WEB-058, WEB-059 · Integrate a second form with its own record and validation. Inspect both pages and any application helpers. | Each field has one active declaration. Both forms use the same public configuration and business contracts. Neither supplies vendor event handling, personalization lifecycle methods, session flags, render retries or interop. |
| WEB-053, WEB-057 · Open two screens. Replace a record or dispose the first screen while work is pending, then deliver a late completion and reopen it. | The second session is unaffected. No old callback changes the replacement record, reopens preview or leaves a lock behind. Reopening creates one working session without duplicate handlers. |
| WEB-054, WEB-056, WEB-057 · Request personalization on a dirty form with the standard workflow. Try Keep editing, explicit Discard, failed validation, paused Save, failure and successful retry. | Keep editing preserves input. Discard restores application values. A pending or rejected save cannot start preview. After a successful save or discard, the framework resumes the original request once on the same record. Layout Save never saves business data. |
| WEB-054, WEB-055 · Queue external layouts during editing and preview. Try Reset, then Save or Cancel with rendering delayed. | The [safe-point policy](sivas-web-requirements.md#personalization-mode) holds. The framework applies the eligible update once and restores focus and editing only after presentation, without a page-driven refresh. |

**Overhead review.** Repeat the [paired comparison](verification-plan.md#implementation-overhead) and report the second form separately. Fewer than 20 additional lines of recurring integration per screen is a provisional research target. Missing it calls for a review of the remaining code and does not fail functional acceptance.

### SivasForm and dirty state

**[WEB-062 through WEB-066](sivas-web-requirements.md#sivasform-and-dirty-state) · [EXP-005 verification](experiments/EXP-005-sivas-form.md#stage-5--verification).** Record the request, business operation counts, current record, input, active layout and number of preview entries. Run the common cases with each workflow. Check actual keyboard focus and browser values alongside the model.

| Exercise | Pass condition |
|---|---|
| WEB-062 · Integrate the order and checklist with `SivasForm`. Inspect the pages and their helpers. | One form declaration supplies the built-in controls and one session per screen. The screen needs no separate configurator setup, nested form, page script or manual session or render coordination. Normal submit, validation and navigation still work. Start with `Initial`. Verify one `OnLayoutChanged` with the accepted JSON on layout Save and none during preview, Cancel or external replay. |
| WEB-063 · Request entry with changes. Try Keep editing, Discard, a paused Save, validation failure, rejection and confirmed Save. Repeat a decision rapidly. | One prompt appears. Keep editing preserves the draft without a business call. Discard explicitly restores values without submitting. Save runs once and waits for confirmation. Success on a clean record opens the requested layout once. Failure or cancellation allows correction without entering preview. |
| WEB-064 · Use the checklist’s own dialog. Pause the parent decision, stage a batch, reject it, cancel, then confirm in separate runs. Have the handler return without confirming in another run. | Only the application resolver runs, once per request. No built-in decision prompt or automatic business operation appears. Only a confirmed clean batch can resume the request. Rejection, cancellation and unconfirmed return keep editing available. |
| WEB-065 · Request entry on a dirty form with no resolution callbacks. Resolve through the form’s normal business controls. | The user sees why entry is blocked. No decision prompt, resolver, implicit save or discard runs. Input remains editable. Becoming clean does not open preview. A fresh request succeeds. |
| WEB-066 · Try clean entry and repeat with unblurred text, a partial number, a validation error, a retyped original value or a save in progress. Exercise Personalize, Reset, a preset and a shortcut. | Clean requests enter once without prompting or calling a resolver. No entry path changes the layout while unsafe, even with `IsDirty` reporting false. A partial number blocks business Save until corrected. An explicit business Discard may restore the record. A pending business operation cannot start a second one. |
| WEB-057, WEB-066 · Confirm while newer edits exist. Deliver duplicate or delayed decisions after Keep editing, reopening the same request, replacing A → B → A or disposing the form. | No stale decision affects a newer request, clears later input or opens preview. The current record remains usable. A valid retry succeeds exactly once. |
| WEB-054, WEB-066 · Deliver two external layouts while edits or a custom decision are pending. Repeat during preview. Save or cancel the layout. | Delivery never starts a resolver or business call. Only the latest eligible update applies once at the safe point. Layout Save and Cancel never submit or discard the record. |

### Personalizer UI

For WEB-062, use the built-in toolbar, keyboard and pointer selection, panel, resize, reorder and move controls. Repeat export, JSON replay and the [two-screen audit cases](experiments/EXP-004-application-integration.md#audit-regressions). Selection, prompts, labels, focus, locks and updates stay local through remounts. The same field declarations work on both editor paths. [Separate packaging](sivas-web-requirements.md#personalizer-ui) remains deferred.

### Personalizer API backlog

[WEB-061](sivas-web-requirements.md#personalizer-api-backlog) · When the API is scheduled, verify that the default UI and a replacement can read state and capabilities, issue equivalent commands and observe the same changes using public members alone. Neither may depend on engine internals. This check is outside the current acceptance gate.

## Deferred scope

[FEAT-008](sivas-web-requirements.md#deferred) has no delivery gate in this iteration. Application visibility and access changes remain part of the checks above.
