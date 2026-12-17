# FEAT-001 · Apply a layout to a running form

**MVP 01 · Acceptance criteria · 16 December 2026**

A user can preview and reset layouts on an open form once business edits are settled. Use [personalization mode](sivas-web-requirements.md#personalization-mode) for layout changes in [EXP-003](verification-plan.md). The dataset selector supplies previews. Check normal business editing before entry and after exit.

**Evidence.** [Current browser results](experiments/EXP-003-personalization-mode.md) map the checks below to the clean-record workflow. [Earlier results](experiments/EXP-003-blazor.md#research-baseline) cover the previous mid-edit workflow.

The [live configurator acceptance criteria](live-configurator-acceptance.md) cover FEAT-002 through FEAT-007. The checks below remain the baseline for those features.

## Functional checks

| Requirement | Exercise | Observable result |
|---|---|---|
| WEB-001 | Inspect the declaration and follow the same field through a move. | Its identity, defaults and restrictions are traceable to one declaration. They stay attached to the field when its position changes. |
| WEB-002 | Open the form without preferences. | Each available field appears once with its intended parent, order, width and label. |
| WEB-003 | Check minimum, intermediate, maximum and invalid widths, including 50% in differently sized groups. Move a 75% field to a group capped at 50% and back. Repeat with resizing prohibited and with disjoint ranges. | Valid percentages track the available group width. Invalid input falls back to the original default. A compatible move gives 50% and returns to 75% without rewriting the dataset. Reject the move if it requires prohibited resizing or the ranges do not overlap. |
| WEB-004 | Move D to slot 2 in A B C D. Temporarily hide A while it remains declared, then show it. Inspect the DOM in preview and navigate by keyboard after saving. | The sequence changes from A D B C to D B C and back. The visual and DOM sequences agree. Tab and Shift+Tab follow that sequence among focusable controls. |
| WEB-005 | Preview a move to another permitted group, save and trigger a validation error there. Correct the field, settle the edit and move it back. | The label, editor, help and validation display belong to the same unit in both locations. Errors appear by the current editor only. |
| WEB-006 | Vary inherited permissions, destination acceptance and allowed IDs. Allow movement with reordering disabled. | An explicit veto wins. Unset ancestors allow an item to opt in. A valid move without reorder permission uses incoming placement. A rejected move drops its associated order and preserves valid independent sizing. |
| WEB-007 | On the same page, switch from a move to a dataset that changes only that field’s width. Repeat the check with a new default parent. | Both layouts apply without editing the page between switches. The width-only dataset omits placement. The field uses the requested width and the current default parent on each run. |
| WEB-008 | Switch and reapply datasets in preview, then rerender. Deliver an external layout during an edit and separately during preview. | The record stays open. Reapplication creates no extra editors. The external layout waits for a safe point and applies once without interrupting either workflow. |
| WEB-009 | Exercise [entry, preview and exit](#personalization-mode-checks) with both native and composed editors. | No pending edit crosses into preview. Business editing and submission are blocked until exit. The accepted layout or the previous layout is active as selected. |
| WEB-010 | Change availability, permissions and read-only state while preferences remain active. | The layout cannot reveal an unavailable field, enable a prohibited edit or bypass validation. A field made available again appears once. |
| WEB-011 | Exercise each invalid and outdated input in the [dataset plan](verification-plan.md#datasets). | Each available field appears once and constraints hold. Valid independent changes survive, skipped requests have diagnostics and the input stays unchanged. An unreadable or unsupported document yields defaults. A subsequent valid layout still applies. |
| WEB-012 | Start from a saved nondefault layout. Preview a different layout, reset and cancel. Repeat and save the reset. | Reset previews current default parents, order and widths. Cancel restores the entry layout. Save activates defaults with no layout overrides. The record and access rules are unchanged. |
| WEB-013 | Resize, reorder and move native Blazor and Radzen editors on the same form. | Both use the same preferences and constraint rules without vendor personalization features or page-specific rendering logic. |

## Personalization mode checks

Use the standard Save and Discard workflow for the prompt checks below. See the [SivasForm checks](live-configurator-acceptance.md#sivasform-and-dirty-state) for the other workflows. Use a known record and a nondefault starting layout. Track the active preferences, displayed layout, model, validation, business callbacks and submits separately from layout notifications. Exercise Save and Cancel first with no external updates. Then test the [provisional EXP-003 policy](open-questions.md#personalization-mode) by queuing two different datasets during preview. The latest one should take effect on exit.

| Exercise | Observable result |
|---|---|
| Request entry with a clean record. Repeat with changed model data, unblurred text, an incomplete number and a rejected integer such as `1.5` when the model still holds 7. Try both a button and a keyboard shortcut. | A clean record can enter. Every pending case requires resolution before the first layout change. Leaving the entry prompt keeps the user in business editing with the input available for correction. A shortcut or reset cannot bypass this check. |
| Choose business Save. Exercise a pending save, a validation failure, a failed save and a successful correction. Separately choose Discard. | Entry waits for success. Failure leaves editing and validation available. Successful Save previews the saved values. Discard previews the application's restored values without a submit. |
| In preview, switch datasets, move a field, reset twice and try typing, pasting, pressing Enter and invoking a business action. Revoke a field's access. | Each preview updates the layout live. Layout controls stay operable. Business values, edit callback counts and submit counts stay fixed. The revoked field disappears immediately. |
| Save the preview. In another run cancel after several changes. Edit and submit after each exit. | Save keeps the preview. Cancel restores the entry preferences subject to current restrictions. Normal binding, validation, tab order and submit behavior match the same form opened with that layout. No duplicate handlers or stale errors appear. |
| Attempt to replace the layout session or pass changed raw preferences into the same editable form. | The host receives an explicit developer error before the replacement can bypass the entry check. |
| Deliver one external layout during dirty editing, during a pending business save and during preview in separate runs. Then reach a safe point. | Until then, the edit or preview remains intact. The external update cannot force entry, save, discard or cancel. Once safe, the update uses current permissions and produces one applicable layout change. |

## Design checks

| Scenario | Expected result |
|---|---|
| A, fixed B, C, D. Request D first. Then try addressing the anonymous item from JSON. | D, B, A, C. JSON cannot target B’s internal identity. |
| A, B, C, fixed D. Move A and B out of the group. | C, D remain without gaps. D retains the latest possible slot. |
| Try a cross-section move and a group with `CanReceive=false`. | Both requests fail. Neither produces a duplicate editor. |
| Batch additions, removals and changed constraints. Switch datasets in preview. Exit and edit a value without changing layout rules. | One resolution per completed batch or switch. A switch reuses declarations. The edit triggers no layout resolution. Each attached section handler receives one local result per resolution. |
| Supply duplicate developer IDs or contradictory declaration bounds. Separately, load invalid preferences. | Each developer error fails explicitly in development. Invalid preferences produce recoverable diagnostics. |

## Audit cases

These checks exercise [Q-009 through Q-012](open-questions.md#design-audit). Keep the source dataset unchanged throughout.

| Case | Exercise | Expected result |
|---|---|---|
| Q-009 · Ownership | Use two sections. Only one declares `carrier`. Apply a valid change to it and reference an unknown ID. Trigger an unchanged rerender from a callback. | One resolution, one notification per attached section handler, one screen-level unknown-ID diagnostic. Only the owner applies the change. No callback loop. |
| Q-009 · Isolation | Request a known group in the other section. Separately, declare `carrier` in both sections. | The move fails once at the source. Duplicate IDs fail declaration validation before any ambiguous result is published. |
| Q-010 · Resize veto | Allow resizing in the source. Request 40% and a move to a 50% maximum with resizing prohibited. Try defaults of 75% and 45%. | At 75%, reject the move and retain 40% at source. At 45%, move at 45% and report the suppressed override. Lift the veto and reapply. Both move at 40%. |
| Q-010 · Automatic width | Move an automatically sized item without a width override to a group capped at 50%. Repeat with a declared guarantee of 25–45%. | Without evidence the width fits, reject the move with a diagnostic. With the guarantee, retain automatic sizing and move. |
| Q-011 · Resident | In A B C, set B’s `CanReorder` to false. Request slot 1 for C, then separately request slot 2 for C. | C B A for slot 1. A B C with a blocked-slot diagnostic for slot 2. |
| Q-011 · Arrival | Permit B to move to a group containing D and E. Request B first while its reorder veto holds. | The source becomes A C. The destination becomes D E B. Report the ignored order. |
| Q-012 · Temporary visibility | Hide an authorized field during preview, move its slot and show it again. | It appears once in its resolved position with current application values. No edit callbacks fire. Hidden fields cannot be edited. |
| Q-012 · Changed binding | Revoke access before cancelling a preview. Separately open another record after exit. | Cancel cannot restore revoked access. Reauthorized fields use current values. No previous record’s values or errors appear. |

## Research evaluation

| Area | Evidence for the decision |
|---|---|
| Functionality | Record the observed result for each requirement and identify any unsupported case. |
| Consistency and reliability | Repeat transitions, reverse them and recover from invalid input. Check record identity, entry decisions, validation and callback counts. Record keyboard access to layout controls and tab order after exit. |
| Implementation overhead | Review the [paired-page comparison](verification-plan.md#implementation-overhead) and check the [integration requirements](sivas-web-requirements.md#integration-requirements). |
| Maintainability | Compare the work to add, change and remove a personalizable field. Identify duplicated metadata or changes required outside the screen. |
| Architectural separation | Trace a layout request through the [stack](scope-and-architecture.md#three-layers). Identify any vendor dependencies in the core or Blazor engine and any layout resolution on the page. |

A functional pass requires the agreed behavior and integration constraints. Report failures and untested cases explicitly. Use the measured overhead and maintenance work to judge feasibility. No numerical overhead limit has been agreed. Performance evaluation follows functional feasibility.

## Native parity and research history

Assess native parity separately using the [reference checklist and its coverage rules](../reference/sivas-personalization-requirements.md#how-to-apply-this-specification). The demo checks alone cannot establish parity.

The original [AC-01 through AC-20](proposals/functional-specification.md#15-acceptance-criteria) and [NFR-01 through NFR-12](proposals/functional-specification.md#13-non-functional-requirements) document the earlier proposal. Use them as historical context.
