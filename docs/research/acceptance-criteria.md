# FEAT-001 · Apply a layout to a running form

**MVP 01 · Acceptance criteria · 16 December 2026**

A user editing a form can switch layouts and return to the default without losing work. Check the [Web requirements](sivas-web-requirements.md) in [EXP-003](verification-plan.md). The dataset selector is an experiment control.

## Functional checks

| Requirement | Exercise | Observable result |
|---|---|---|
| WEB-001 | Inspect the declaration and follow the same field through a move. | Its identity, defaults and restrictions are traceable to one declaration. They stay attached to the field when its position changes. |
| WEB-002 | Open the form without preferences. | Each available field appears once with its intended parent, order, width and label. |
| WEB-003 | Check minimum, intermediate, maximum and invalid widths, including 50% in differently sized groups. Move a 75% field to a group capped at 50% and back. Repeat with resizing prohibited and with disjoint ranges. | Valid percentages track the available group width. Invalid input falls back to the original default. A compatible move gives 50% and returns to 75% without rewriting the dataset. Reject the move if it requires prohibited resizing or the ranges do not overlap. |
| WEB-004 | Move D to slot 2 in A B C D. Temporarily hide A while it remains declared, then show it. Inspect the DOM and navigate by keyboard. | The sequence changes from A D B C to D B C and back. The visual and DOM sequences agree. Tab and Shift+Tab follow that sequence among focusable controls. |
| WEB-005 | Move a field with a validation error to another permitted container and back. | Its editor, label, help and error move together. No copy or stale message remains in the previous container. |
| WEB-006 | Vary inherited permissions, destination acceptance and allowed IDs. Allow movement with reordering disabled. | An explicit veto wins. Unset ancestors allow an item to opt in. A valid move without reorder permission uses incoming placement. A rejected move drops its associated order and preserves valid independent sizing. |
| WEB-007 | On the same page, switch from a move to a dataset that changes only that field’s width. Repeat the check with a new default parent. | Both layouts apply without editing the page between switches. The width-only dataset omits placement. The field uses the requested width and the current default parent on each run. |
| WEB-008 | Switch layouts during an edit, reapply the same dataset and trigger a normal rerender. | The form stays open. Reapplication produces the same layout without additional editors or lost input. |
| WEB-009 | Move a focused editor holding invalid, uncommitted input without first shifting focus to a selector. Move it back, correct it and submit. | The raw draft, error and focus follow the eligible editor. Invalid submission stays blocked. Caret and selection survive where supported. Corrected values and callback effects match the control. |
| WEB-010 | Change availability, permissions and read-only state while preferences remain active. | The layout cannot reveal an unavailable field, enable a prohibited edit or bypass validation. A field made available again appears once. |
| WEB-011 | Exercise each invalid and outdated input in the [dataset plan](verification-plan.md#datasets). | Each available field appears once and constraints hold. Valid independent changes survive, skipped requests have diagnostics and the input stays unchanged. An unreadable or unsupported document yields defaults. A subsequent valid layout still applies. |
| WEB-012 | Restore defaults with unsaved edits and an existing error. | Default widths, parents and order return. Edits and the error remain with their fields. |
| WEB-013 | Resize, reorder and move native Blazor and Radzen editors on the same form. | Both use the same preferences and constraint rules without vendor personalization features or page-specific rendering logic. |

## Design checks

| Scenario | Expected result |
|---|---|
| A, fixed B, C, D. Request D first. Then try addressing the anonymous item from JSON. | D, B, A, C. JSON cannot target B’s internal identity. |
| A, B, C, fixed D. Move A and B out of the group. | C, D remain without gaps. D retains the latest possible slot. |
| Try a cross-section move and a group with `CanReceive=false`. | Both requests fail. Neither produces a duplicate editor. |
| Batch additions, removals and changed constraints. Switch datasets. Edit a value without changing layout rules. | One resolution per completed batch or switch. A switch reuses declarations. The edit triggers no layout resolution. Each attached section handler receives one local result per resolution. |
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
| Q-012 · Hidden draft | Create invalid raw input distinct from the committed value. Hide the authorized field, change its group, focus another control, then show it. | It appears once in its new slot. Its raw text, last committed value and applicable error survive. Focus stays on the other control. No edit callbacks replay. Correct and submit once. |
| Q-012 · Changed binding | Repeat with revoked access and separately with a new record. | No unauthorized editor appears. No framework draft or validation state from the previous binding is applied when a field becomes eligible. The application supplies current state. |

## Research evaluation

| Area | Evidence for the decision |
|---|---|
| Functionality | Record the observed result for each requirement and identify any unsupported case. |
| Consistency and reliability | Repeat transitions, reverse them and recover from invalid input. Check identity, edits, validation and callback counts. Record focus and keyboard order in the browser. |
| Implementation overhead | Review the [paired-page comparison](verification-plan.md#implementation-overhead) and check the [integration requirements](sivas-web-requirements.md#integration-requirements). |
| Maintainability | Compare the work to add, change and remove a personalizable field. Identify duplicated metadata or changes required outside the screen. |
| Architectural separation | Trace a layout request through the [stack](scope-and-architecture.md#three-layers). Identify any vendor dependencies in the core or Blazor engine and any layout resolution on the page. |

A functional pass requires the agreed behavior and integration constraints. Report failures and untested cases explicitly. Use the measured overhead and maintenance work to judge feasibility. No numerical overhead limit has been agreed. Performance evaluation follows functional feasibility.

## Native parity and research history

Assess native parity separately using the [reference checklist and its coverage rules](../reference/sivas-personalization-requirements.md#how-to-apply-this-specification). The demo checks alone cannot establish parity.

The original [AC-01 through AC-20](proposals/functional-specification.md#15-acceptance-criteria) and [NFR-01 through NFR-12](proposals/functional-specification.md#13-non-functional-requirements) document the earlier proposal. Use them as historical context.
