# Live configurator acceptance criteria

**FEAT-002 through FEAT-007 · Agreed behavior · [EXP-003 results](experiments/EXP-003-live-configurator.md)**

A user can personalize the running order form, inspect the result, and reproduce it from JSON. These checks extend the [FEAT-001 baseline](acceptance-criteria.md). The [implementation plan](live-configurator-plan.md) gives the build order. The experiment records evidence for both editor paths by stage.

Run the shared workflow with native Blazor editors and again with the composed Radzen Carrier. Exercise the actual Carrier as well as Quantity. Start each independent case with a clean record and known preferences unless stated otherwise. Compare business values, callbacks and submit counts before and after each interaction. Use the same declarations for export and replay.

## FEAT-002 · Interactive resizing

[WEB-014 through WEB-022](sivas-web-requirements.md#feat-002--interactive-resizing)

| Exercise | Pass condition |
|---|---|
| Inspect the form before and after entering personalization mode. Try Tracking with resizing prohibited and a field under a group veto. | Handles appear on the right edge of eligible fields only during configuration. A veto blocks both the handle and the panel action. |
| Drag Quantity from 75% to 40%. Use the arrow keys to reach 41% and return. Change the group’s rendered width. | The field follows the pointer with a live percentage. Each key step changes one percentage point. At 40% the field occupies 40% of its current group at both sizes. |
| Drag past a 25% minimum and a 50% destination maximum. Repeat using the keyboard. | The preview and accepted width stop at the respective boundary. No out-of-range request is produced. |
| Start with an automatically sized field. Start and cancel a drag, then resize and reset its width. | The handle starts at the rendered width without a jump. Cancel preserves automatic sizing. A completed resize sets an explicit percentage. Reset removes the override and restores automatic sizing within current limits. |
| Enlarge a field until its neighbor wraps, then shrink it. | The other fields retain their configured widths and logical order throughout. |
| Complete one resize, start another and press Escape. Then test layout Cancel and Save in separate sessions. | Escape restores the width at gesture start and stays in the configurator. Cancel restores the entry preferences. Save keeps the completed change, which survives export and reapplication. |
| Repeat 100 complete resize cycles between two known widths. Revoke resize permission during a separate drag. | No drift, duplicate editors, orphan handles or business callbacks. Revocation aborts the gesture. A late release cannot reapply it. |

## FEAT-003 · Interactive reordering

[WEB-023 through WEB-027](sivas-web-requirements.md#feat-003--interactive-reordering)

| Exercise | Pass condition |
|---|---|
| Start with A B C D. Drag D before B. Repeat by keyboard from the same starting layout. | The indicator shows slot 2. Both paths yield A D B C. After Save, DOM order, visible order, Tab and Shift+Tab agree. Reloading the export gives the same order. |
| Fix B at slot 2 and move C first. Try reordering B and targeting its occupied slot. | The result is C B A D. B cannot initiate a reorder or be displaced. An invalid attempt leaves the previous preview intact. |
| From A B C D, temporarily hide A through the application. Place D in logical slot 2 and show A again. | The visible sequence is D B C while A is hidden, then A D B C. No user visibility preference is generated. |
| Move the indicator across several positions, then cancel before dropping. | The prior sequence and preferences remain intact. The indicator disappears. |

## FEAT-004 · Movement between groups

[WEB-028 through WEB-032](sivas-web-requirements.md#feat-004--movement-between-groups)

| Exercise | Pass condition |
|---|---|
| Move Quantity with its 75% default from Details to Shipping, capped at 50%. Move it back without explicitly resizing. | The destination preview shows placement and 50%. The drop renders one complete field there. Returning restores 75%. The temporary cap never becomes a width override. |
| With resizing prohibited at the destination, repeat at 75% and then with a 45% default. Try disjoint width ranges. | Reject 75% and disjoint ranges without changing the preview. Accept 45% at its protected default. |
| Try a different section, a group that rejects arrivals, an excluded target and a permitted empty group. | Prohibited targets are distinguishable and cannot accept a drop. The empty group accepts the field at slot 1. Unauthorized groups are never exposed. |
| Allow movement but prohibit reordering. Move B to a group containing D E. | The destination resolves to D E B. The user cannot force a position. |
| Save a move, resume editing, trigger a validation failure on the moved field and correct it. | The label, help, editor and validation display travel together. The error appears once at the new location and clears on correction. Submission and callbacks work once. |

## FEAT-005 · Live configuration panel

[WEB-033 through WEB-039](sivas-web-requirements.md#feat-005--live-configuration-panel)

| Exercise | Pass condition |
|---|---|
| Select Quantity, change its width, select Carrier and return. | The selected field and its group are highlighted. Defaults and effective values match the current declaration and preview. Selection changes retain edits. |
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

[WEB-045 through WEB-050](sivas-web-requirements.md#feat-007--reusable-personalization-mode)

| Exercise | Pass condition |
|---|---|
| Run the existing [clean-entry and exit cases](acceptance-criteria.md#personalization-mode-checks) through the reusable controls. Include unblurred input, rejected numbers, failed saves and incoming layouts. | All current safeguards still hold. Configuration starts only on a clean record. Business fields remain locked while the configurator is operable. |
| Make several edits. Save in one run and Cancel in another. | Save accepts all edits together. Cancel restores the entry preferences under current permissions. Neither path submits or changes the business record. Normal editing resumes after the layout is ready. |
| Start a gesture and attempt a competing gesture or panel edit. Remove the selection, revoke access or change the allowed range before release. | Only one action can change the preview. Stale input cannot override the latest rules, recreate unavailable content or affect a replacement record. |
| Use two independent screens. Inspect the host and repeat with the Radzen carrier. | Selection and preview stay local. The existing declarations suffice. The host supplies business policy without per-field gesture handlers, a second layout definition or a custom configuration panel. |

**Deferred.** [FEAT-008](sivas-web-requirements.md#deferred) has no delivery gate in this iteration. Application visibility and access changes remain part of the checks above.
