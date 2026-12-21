# FEAT-001 · Apply a layout to a running form

**MVP 01 · Acceptance criteria · 16 December 2026**

A user can preview and reset layouts on an open form once business edits are settled. Use [personalization mode](sivas-web-requirements.md#personalization-mode) for layout changes in [EXP-003](verification-plan.md). The dataset selector supplies previews. Check normal business editing before entry and after exit.

**Evidence.** [Current browser results](experiments/EXP-003-personalization-mode.md) map the checks below to the clean-record workflow. [Earlier results](experiments/EXP-003-blazor.md#research-baseline) cover the previous mid-edit workflow.

The [live configurator acceptance criteria](live-configurator-acceptance.md) cover FEAT-002 through FEAT-007. The checks below remain the baseline for those features.

## Four-layer reference application

One Interactive Server application must demonstrate the MVP using the public libraries alone. Preserve the earlier hosts for isolated regression checks. The integration risk is losing a draft or applying the wrong preferences when switching screens or adapters.

- Edit a sales order, attempt to leave with invalid input, then correct and save or explicitly discard. The destination must open only after a successful decision. Returning must restore the saved record.
- Change a field in the configurator, cancel or accept the preview, and replay accepted JSON across native and Radzen inputs with the same keys. Keep business data out of the layout. Reject malformed imports without replacing a working layout.
- Personalize the receiving checklist independently. Keep its saved data and layout separate from the order.
- Deliver a layout to a shipment without the configurator. Keep the date picker protected during a business operation. Hold incoming changes while the record is dirty and apply them after Save or Discard.

Use local sample records and in-memory preferences. Production SIVAS data, durable storage, other editor types and deployment modes are outside this acceptance boundary.

### Audit regressions

Use the [reference application](../../checks/Reference/browser.cjs), [form contract fixture](../../checks/Reference/contracts.cjs) and [Core checks](../../checks/Sivas.Personalization.Core.Checks/). The [audit results](mvp-01-closeout.md#audit-follow-up) map each condition to a permanent check.

- Queue two shipment layouts while editing. Stay must preserve the draft. Save and Discard must retain the newest eligible layout across navigation. A browser-only edit must show a review status while a decision is open.
- Hold a Radzen binding, typed HTML event, context menu or date input event open. Ordinary and prompt Save must remain blocked. A changed edit revision requires a fresh decision.
- Respect flat and preset restrictions in standalone sections. Reject a 1% receiving input, then save and replay the 40% minimum before and after a group move without overlap at desktop and mobile widths. Hide groups and vendor controls without leaving headings or selectable targets. Restore their placement when shown.
- Drop browser replies during setup, declaration read, locking, confirmation and release. A retained form must offer a retry, preserve input and commit once. The popup guard must reclaim its own attachment and reject another owner. Reset must not replace a Save waiting for declarations.
- Compare shared inspection with individual inspection, including incoming and restricted fields. Keep the 400-field capability pass under 12 MiB. Verify collision-free order replay against current declarations and preserve the original import for changed declarations.

### Second audit

See the [second audit results](mvp-01-closeout.md#second-audit) for executable checks.

- Deliver two revisions before leaving a record with an application readiness policy. Check Stay, Save, Discard, refusal, retry and release. A veto must keep the old form mounted. A new revision identical to the layout at preview entry must still take precedence on exit.
- Fail a form or screen module and retry. Interrupt selection tools on import and after attachment. Keep Cancel available, recover keyboard movement and prove ordinary Save still works.
- Verify that two forms with identical layout keys isolate labels and commands without explicit prefixes. Restore keyboard focus after Keep editing or failed Save. Distinguish retained unbound text from retyping the original value.
- Reject 25% for Delivery date. Save 40%, switch adapters and measure both inputs at 320, 375, 390, 821 and 1440 CSS pixels. Preserve application-owned calendar restrictions on Save and Cancel. Drop switch replies in both directions and restore the last confirmed browser state.
- Compare automatic insertion with explicit placement and exported replay when a dormant slot becomes active. In Release, keep 400-field inspection under 12 MiB with zero, 20 and 400 moves. Keep a dense 400-field reversal edit under 12 MiB and check every sibling on replay. On a 20×20 form, verify all handle references and require less than 120,000 characters for the movement table and handle indices combined.

### Third audit

See the [third audit results](mvp-01-closeout.md#third-audit) and [transition policy](scope-and-architecture.md#form-transition-policy).

- Check both departure APIs with a refused incoming revision and a real unmount. Confirm the latest layout reaches exactly one departure callback after readiness and a fresh request. Refuse departure during preview while allowing in-place updates to the current declarations.
- Replace a clean record while keeping the same owner and preference scope mounted. Retain the latest revision through a readiness veto and apply it on the next safe signal. Refuse replacement during preview or while dirty.
- Mount another unprefixed form above an already active form with matching keys. Remove and remount it. Confirm all generated IDs remain unique, labels target local inputs and typing preserves the other draft.
- Activate an out-of-range order by adding a protected arrival. Never offer an insertion that swaps protected siblings. A rejected change must leave the panel, selected value and DOM parent in agreement. Verify every offered generated move by applying it and replaying its export.
- Measure warmed export and one-position reset separately in Release for groups of 400 and 1,000 fields, with explicit default and reverse orders. Keep each below the 12 MiB regression ceiling and verify all replayed items. This extends the local allocation checks without establishing a server latency guarantee.

### Form lifecycle responsibility

Use the [form workflow checks](live-configurator-acceptance.md#sivasform-and-dirty-state) for WEB-054 through WEB-058 and WEB-062 through WEB-066. Verify preview and departure on standard, custom and block-only screens. The highest risks are losing a draft, running an unintended business operation during editor startup and letting an obsolete request navigate or reopen preview.

Run the [editor readiness](live-configurator-acceptance.md#editor-readiness), [delivery](live-configurator-acceptance.md#incoming-layout-readiness) and [external popup](live-configurator-acceptance.md#business-operations-with-external-popups) checks as integration regressions. Use the reference screens to verify ordinary integration and the retained-form fixture for deterministic async holds and failures. Production navigation, persistence and editor-specific behavior beyond the supported adapters require application coverage.

**Verification after the third audit.** The original clean attachment checks reproduced unwanted dirty decisions and misleading blocked-edit feedback. All 42 [form contracts](../../checks/Reference/contracts.cjs) now pass. The 13 added cases cover delayed and failed startup, a real edit during setup, dirty departure and a pending binding across the three workflows. The [reference application](../../README.md#run-the-reference-application) passed all 13 cases in development and published builds without changes to its screens.

The Release regression covered 1,180 browser cases and 92 Core and adapter checks. This includes EXP-003 through EXP-006, EXP-008 through EXP-016, WEB-067 and the reference suites. Count each reference case once. Historical control reproductions, package checks and publish probes are separate. That lifecycle-only run excluded EXP-007 and AOT. The [combined verification](mvp-01-closeout.md#combined-verification) includes all six EXP-007 drivers.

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

## Architectural separation

[WEB-067](sivas-web-requirements.md#architectural-separation) · [WEB-069 through WEB-073](sivas-web-requirements.md#independent-adoption-and-thin-wrappers) · [WEB-074](sivas-web-requirements.md#application-input-rules) · [Dependency rules](scope-and-architecture.md#dependency-rules) · [Regression evidence](experiments/EXP-008-radzen-integration.md#web-069-through-web-074-results)

| Check | Expected result |
|---|---|
| WEB-069 · Reference only Core in a plain .NET consumer. Read preferences, resolve them against constraints, edit a width, serialize and replay. | The replay resolves to the same effective layout. No Blazor, vendor library, browser or JavaScript is needed. |
| WEB-069 · Use Blazor and Core alone to declare generic fields. Apply initial and incoming layouts, including one received during an edit. Add just the configurator and resize, reorder, move, cancel and save. | The form protects the draft and applies the waiting layout when safe. The same declarations support visual editing and export with no Layer 3 dependency. |
| EXP-018 · Run the [Core numeric checks](experiments/EXP-018-reflection-free-numbers.md) before and after trimming. | Equivalent numeric spellings agree. Widths and orders requiring rounding are rejected. Valid siblings and original JSON survive. The trimmed consumer passes with JSON reflection disabled and no warnings. Every EXP-017 publish accepts the 40% layout. |
| EXP-017 · Compare [published callback probes](experiments/EXP-017-trimming.md) under WEB-068. | Confirm code removal, event delivery, payload identity, pending holds, failures and explicit release. Record linker warnings and layout import separately from callback success. |
| WEB-068 · Verify [native and Radzen interchangeability](live-configurator-acceptance.md#native-and-radzen-interchangeability) with real exports. | Editor replacement preserves layout without a format conversion. The native adapters are independent of Radzen, PopupGuard and the configurator. Command names remain valid layout keys. Labels target their inputs and typed or untyped Blazor event callbacks retain the shared readiness guard. |
| WEB-067 and WEB-073 · Check [DatePicker delegation](live-configurator-acceptance.md#datepicker-delegation) with both optional libraries and each independently. | One owner protects each external calendar during a lock. Unsupported links retain the local fallback and vendor-specific code stays in the adapter. |
| WEB-067 · Verify [independent popup protection](live-configurator-acceptance.md#optional-popup-guard) across the four add-on combinations. | PopupGuard uses the existing business lock without a configurator or Layer 3 dependency. Input policy stays in the application. |
| WEB-067 · Inspect project references, transitive dependencies and static assets. For each Layer 3 integration, build a Blazor consumer with neither add-on, the configurator alone, the integration alone and both together. | Core remains UI-independent. Blazor requires neither add-on. Each add-on works without loading the other or an experiment. |
| WEB-072 · Trace an edit through entry, preview and exit on generic and integrated fields. Inspect the scripts loaded, event handlers and owners of the session and lock. | Layer 2 owns readiness, locking, focus, deferred delivery and transitions. Only the optional configurator handles its editing gestures. No vendor type, call or selector enters Core, Blazor or the configurator. |
| WEB-074 · Trace a field-specific parsing or validation rule from the application through the wrapper and form. Repeat with the rule in a shared application component. | The rule stays in Layer 4 in both cases. Layers 1–3 supply no business parser or validity decision. The guard respects reported errors and pending input. [EXP-008](live-configurator-acceptance.md#popup-editors) defines the acceptance and rejection cases. |
| Trace Personalize with an outstanding vendor callback. Inspect the configurator's managed code, JavaScript and CSS. | The adapter reports pending work to Blazor. Blazor prevents unsafe entry. The configurator uses public layout hooks and commands without vendor-specific branches, selectors or calls. |
| Pause a native or adapted change and try ordinary submit and Save from the entry prompt. Replace the draft before a native callback completes. | Neither Save runs until safe and explicitly retried. A previous draft cannot block the new one or overwrite it. |
| Use a standalone guarded session with a delayed attachment, async text and date callbacks, a browser veto and an open calendar. | The host receives no entry request while managed work is pending. The browser veto prevents entry and Save. Locking the inner business fieldset closes the popup. |
| Replace a native field with a vendor wrapper using the same stable ID, layout capabilities and constraints. Replay the saved layout with the configurator disabled, then enable it and edit the layout. | The same preferences resolve and round-trip without vendor metadata. The configurator implementation and assets remain unchanged. |

Run the [WEB-067 architecture checks](../../README.md#web-067-architecture-checks) alongside the [consumer checks](../../README.md#separation-checks). The [audit results](experiments/EXP-008-radzen-integration.md#web-067-audit) record the tested layout handoff, dependency graphs and browser outcomes. Evaluate each wrapper separately against the [editor integration checks](live-configurator-acceptance.md#editor-integration), including its API surface and any exceptions.

## Research evaluation

| Area | Evidence for the decision |
|---|---|
| Functionality | Record the observed result for each requirement and identify any unsupported case. |
| Consistency and reliability | Repeat transitions, reverse them and recover from invalid input. Check record identity, entry decisions, validation and callback counts. Record keyboard access to layout controls and tab order after exit. |
| Implementation overhead | Review the [paired-page comparison](verification-plan.md#implementation-overhead) and check the [integration requirements](sivas-web-requirements.md#integration-requirements). |
| Maintainability | Compare the work to add, change and remove a personalizable field. Identify duplicated metadata or changes required outside the screen. |
| Architectural separation | Record the [dependency and ownership checks](#architectural-separation), trace layout resolution to Core and identify any [wrapper exceptions](live-configurator-acceptance.md#editor-integration). |

A functional pass requires the agreed behavior and integration constraints. Report failures and untested cases explicitly. Use the measured overhead and maintenance work to judge feasibility. No numerical overhead limit has been agreed. Performance evaluation follows functional feasibility.

## Native parity and research history

Assess native parity separately using the [reference checklist and its coverage rules](../reference/sivas-personalization-requirements.md#how-to-apply-this-specification). The demo checks alone cannot establish parity.

The original [AC-01 through AC-20](proposals/functional-specification.md#15-acceptance-criteria) and [NFR-01 through NFR-12](proposals/functional-specification.md#13-non-functional-requirements) document the earlier proposal. Use them as historical context.
