# FEAT-001 · Apply a layout to a running form

**Lifecycle contract · [Implementation and verification](application-readiness.md)**

Verify [personalization mode](sivas-web-requirements.md#personalization-mode) with both permissive and strict applications. Distinguish the host's readiness policy, Layer 2 preview isolation and the forwarding behavior of Layer 3.

**Earlier evidence.** [EXP-003](experiments/EXP-003-personalization-mode.md), [draft preservation](experiments/EXP-003-blazor.md#research-baseline) and the [previous migration](lifecycle-migration.md) exercised different guarantees. The [form tests](../../checks/Reference/lifecycle.cjs) and [reference checks](../../checks/Reference/browser.cjs) exercise the current contract.

The [live configurator acceptance criteria](live-configurator-acceptance.md) cover FEAT-002 through FEAT-007. The checks below remain the baseline for those features.

## Four-layer reference application

One Interactive Server application must demonstrate the revised contract through public libraries. Keep the earlier hosts for isolated regression checks. Exercise the same declarations under different Layer 4 policies. Include a screen that is safe while dirty and one that must finish editing before entry.

- Have the order host require a clean record. Attempt to leave with invalid input, then correct and save or explicitly discard. The application owns the decision, failure recovery and destination. Returning restores the saved record.
- Change a field in the configurator, cancel or accept the preview, and replay accepted JSON across native and Radzen inputs with the same keys. Keep business data out of the layout. Reject malformed imports without replacing a working layout.
- Let the receiving checklist enter with a modified record. Save and cancel layout changes in separate runs. Preserve the bound model and its modified state without a business prompt, validation or write. Keep its saved data and layout separate from the order.
- Receive Dispatch on Shipment without a configurator. Keep the current layout through editing, Save, Discard and Keep editing. Reopen the form to load Dispatch. Check that receiving Standard on a clean record also waits for reopening. Test **Apply now** separately with both draft policies.

For the [reference workflow](application-readiness.md#full-stack-audit), also check these transitions.

- During the modal decision, try to focus or click a background field, another document and a detached calendar. Tab stays in the dialog. Escape keeps the draft. A failed Save leaves the same record editable. A partial native date needs specific guidance and must be correctable.
- Pause preview acquisition and select or clear a date. The new value stays on the order and preview is refused. Remove the calendar link or change its role. Refuse preview, record Save and **Apply now** until protection is available. Storing an external layout requires no browser lock.
- Lose a reply after locking, then after unlocking. Fail focus restoration. Interrupt both automatic unlock attempts and use Retry unlock. Require an editable form, at most one business write and no automatic navigation.
- During **Apply now** for Standard, receive Dispatch before acquisition completes and Standard before unlock completes. Require one explicit call for the original snapshot. A different preference arriving during unlock must survive for the next opening. Repeat during record Save and failed validation. Changing draft permission never applies a layout.
- Fail popup protection during startup. The guarded form waits for recovery. Navigation and the checklist remain available. Native order fields require no guard.

Use local sample records and in-memory preferences. Production SIVAS data, durable storage, other editor types and deployment modes are outside this acceptance boundary.

**Historical audit fixtures.** The next four audit sections record MVP 01 regression coverage. Their prompt, business locking, continuation and departure expectations describe the previous API. Retain the evidence and recheck applicable safeguards under [the new contract](#form-lifecycle-responsibility).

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

See the [third audit results](mvp-01-closeout.md#third-audit) for the original transition policy.

- Check both departure APIs with a refused incoming revision and a real unmount. Confirm the latest layout reaches exactly one departure callback after readiness and a fresh request. Refuse departure during preview while allowing in-place updates to the current declarations.
- Replace a clean record while keeping the same owner and preference scope mounted. Retain the latest revision through a readiness veto and apply it on the next safe signal. Refuse replacement during preview or while dirty.
- Mount another unprefixed form above an already active form with matching keys. Remove and remount it. Confirm all generated IDs remain unique, labels target local inputs and typing preserves the other draft.
- Activate an out-of-range order by adding a protected arrival. Never offer an insertion that swaps protected siblings. A rejected change must leave the panel, selected value and DOM parent in agreement. Verify every offered generated move by applying it and replaying its export.
- Measure warmed export and one-position reset separately in Release for groups of 400 and 1,000 fields, with explicit default and reverse orders. Keep each below the 12 MiB regression ceiling and verify all replayed items. This extends the local allocation checks without establishing a server latency guarantee.

### Fourth audit

The fourth audit retained the public API and covered the following failure paths.

- Fail browser focus on entry and exit. Confirm subsequent editing, navigation and layout actions work. Delay the initial form module and explain refused requests without starting a decision or replaying navigation.
- Interrupt gesture start, completion and cancellation. Recover without applying a command twice or losing prior preview edits. Exercise rapid keyboard resizing and verify names for labeled fields, groups and arbitrary content.
- Dismiss a linked popup using only CSS animation. Keep it protected while visible and release it after dismissal.
- Include unavailable destinations in generated placement checks. Apply and replay every offered move. Verify that 400 fields spread across many sections stay within the inspection budget without exposing unavailable groups.

### Form lifecycle responsibility

For WEB-008, WEB-009, WEB-054 through WEB-059 and WEB-062 through WEB-066, compare the [policy cases](live-configurator-acceptance.md#sivasform-and-dirty-state). Record permission checks, observable personalization state, effective browser isolation, application work, submitted values and layout publications separately.

| Risk | Required observation |
|---|---|
| Permission is inferred or bypassed | Allow a dirty record, refuse a clean one, then omit the restriction on a safe screen. Repeat via toolbar, shortcut, Reset outside preview, preset, import and replacement UI. A refusal changes nothing and needs a fresh action. |
| Entry leaves a gap | Delay the browser response. State becomes active before the first await, isolation precedes the first mutation and state stays active through presentation and release. Layer 4 prevents conflicting work before the guard takes effect. Verify another form stays independent. |
| A business action runs implicitly | Monitor validation, Save, Discard, navigation and replacement during preview, delivery, recovery and teardown. No layout operation starts or replays them. Ordinary submission still works outside preview. |
| An asynchronous result crosses a boundary | Start a lookup before entry. Complete it during preview, after exit and after record replacement. Verify the host waits, invalidates the result or explicitly defers it and rechecks relevance. A stale result cannot mutate the order even when personalization is already inactive. |
| Layer 2 silently monitors business tasks | Hold a harmless callback open while the host permits entry. Preview and explicit delivery in separate runs can proceed. Repeat with conflicting work and host refusal. Completion alone never starts a layout change. |
| A preview request outlives its target | Pause before the browser acquires isolation. Replace the record or remove the tools, then focus a business field. Resuming the old request dispatches no permission event, leaves focus and input intact and creates no preview. |
| A replacement editor issues a command during Save | Hold a declaration refresh, start Save and attempt a snapshot edit in the first publication callback. The snapshot reports that editing is unavailable and rejects the write. Save publishes exactly the requested layout once. An explicit Cancel during the wait still discards it. |
| Layout protection fails | Fail isolation before preview, then fail presentation or release separately. No unprotected preview change, hidden active state, duplicate Save or automatic retry of refused entry. Recovery restores a usable form. A focus failure alone cannot prevent exit. |
| A failed read belongs to an old screen | Replace it while Retry is visible. The healthy replacement is usable without Retry. Repeat with a failed form release outstanding. Retry must finish that release without another layout Save. |
| Ownership changes | Race replacement, disposal, tool removal and late replies against acquisition and presentation. No obsolete command affects the next owner. Refused delivery never blocks or resumes navigation. |

Repeat [editor readiness](live-configurator-acceptance.md#editor-readiness), [explicit delivery](live-configurator-acceptance.md#incoming-layout-readiness) and [external panel](live-configurator-acceptance.md#popup-editors) checks in the browser. Record any unsafe application behavior against the owning layer.

**Previous contract only.** After the third audit all 42 [form contracts](../../checks/Reference/contracts.cjs) passed. The 13 added cases covered delayed and failed startup, a real edit during setup, dirty departure and a pending binding across three workflows. The [reference application](../../samples/Sivas.Personalization.Reference/) passed 13 cases in development and published builds.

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
| WEB-008 | Store two external revisions while editing. Rerender, replace only the edit context, then reopen. Attempt explicit application during preview and again when safe. | Only a new form reads the latest `Initial`. No duplicate editors. A busy request is refused without replay. A fresh request updates the mounted layout without a layout Save or record reset. |
| WEB-009 | Exercise [entry, preview and exit](#personalization-mode-checks) with both native and composed editors. | The host can permit a dirty record or refuse a clean one. Direct business interaction and submission are blocked during preview. Save and Cancel affect only layout. |
| WEB-010 | Change availability, permissions and read-only state while preferences remain active. | The layout cannot reveal an unavailable field, enable a prohibited edit or bypass validation. A field made available again appears once. |
| WEB-011 | Exercise each invalid and outdated input in the [dataset plan](verification-plan.md#datasets). | Each available field appears once and constraints hold. Valid independent changes survive, skipped requests have diagnostics and the input stays unchanged. An unreadable or unsupported document yields defaults. A subsequent valid layout still applies. |
| WEB-012 | Start from a saved nondefault layout. Preview a different layout, reset and cancel. Repeat and save the reset. | Reset previews current default parents, order and widths. Cancel restores the entry layout. Save activates defaults with no layout overrides. The record and access rules are unchanged. |
| WEB-013 | Resize, reorder and move native Blazor and Radzen editors on the same form. | Both use the same preferences and constraint rules without vendor personalization features or page-specific rendering logic. |

## Personalization mode checks

Use a known record and nondefault layout. Compare browser input, bound model, modification flags, validation, submissions, callbacks and layout notifications separately. Repeat [policy checks](live-configurator-acceptance.md#sivasform-and-dirty-state) through default and replacement tools.

Include a focused editor with pending text before the host prepares for entry. Test the application's chosen preservation or discard policy before moving it. [EXP-019](experiments/EXP-019-editor-identity.md#focused-input) explains why a layout operation cannot promise to preserve a focused edit. Verify a fresh edit and Tab after exit.

| Exercise | Observable result |
|---|---|
| Start with unsaved model data, unblurred text, a partial number, a validation error or a rejected integer such as `1.5` when the bound value is 7. | Layer 4 settles, preserves or abandons transient input according to its policy. Layer 2 performs no business input check, forced binding or validation. A remounted editor may lose transient text. |
| Require clean entry. Refuse, then try Keep editing, a failed Save, a successful Save or explicit Discard in the application. | Refusal leaves the existing layout available. Only the host chooses an operation. Completion alone never opens preview. A fresh authorized request can enter. |
| In preview, switch datasets, move a field, reset twice and try typing, pasting, clicking a business button and pressing Enter inside the form. Revoke a field's access. | Layout controls stay operable. These direct interactions cause zero edits, business submissions or validation requests. The revoked field disappears immediately. |
| Save the preview. In another run cancel after several changes. Edit and submit after each exit. | Save keeps the preview. Cancel restores the entry preferences subject to current restrictions. Normal binding, validation, tab order and submit behavior match the same form opened with that layout. No duplicate handlers or stale errors appear. |
| Attempt to replace the layout session or pass changed raw preferences into the same editable form. | The host receives an explicit developer error before the replacement can bypass the entry check. |
| Apply a layout while dirty at a safe point. Repeat with a pending business operation, then during preview. | The host schedules around its own operation. Layer 2 rejects competing layout work without ending preview or retaining the request. Recheck restrictions on a fresh delivery. |

### Responsive form layout

**Planned · [WEB-076](sivas-web-requirements.md#planned-sizing) · FEAT-001.** Run with and without the configurator. Resize only the containing panel while keeping the window unchanged.

| Exercise | Pass condition |
|---|---|
| Use a 40% field, an automatic field and a field limited to 50%. Cross the configured breakpoint in both directions. Repeat with the option disabled. | Stacking occurs only when configured. Controls remain usable within their declared limits. Widening restores the resolved widths, including automatic sizing. Default wrapping is unchanged when disabled. |
| Keep a field focused with a value and a validation message. Include a hidden field and an unauthorized group. Resize repeatedly. | The same editor retains focus, value and message. Reading order, Tab and Shift+Tab follow the visible resolved order. No hidden or revoked content appears. |
| Narrow during preview, inspect the layout JSON, widen and repeat with a newly delivered preference. | Reflow alone leaves JSON and accepted preferences unchanged and triggers no business callback or layout Save. Widening shows the latest permitted layout. Editing controls follow the current geometry. |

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
| WEB-069 · Supply an older resolution after changing the declaration or preferences. Revoke a group, remove it and try a previously valid no-op. Also pass a manually created or copied result. | Individual and bulk inspection, edit outcome and diagnostics agree with fresh resolution. No stale group, exception or permission survives. A matching original result can be reused. See [Core checks](../../checks/Sivas.Personalization.Core.Checks/EditChecks.cs). |
| WEB-069 · Use Core and Blazor alone. Render generic fields, accept an initial layout and explicitly apply a new one while dirty. Add only the configurator and edit, cancel and save. | No preview interception, editor tracking or vendor dependency is needed for consumption. The same declarations support visual editing and export. |
| EXP-018 · Run the [Core numeric checks](experiments/EXP-018-reflection-free-numbers.md) before and after trimming. | Equivalent numeric spellings agree. Widths and orders requiring rounding are rejected. Valid siblings and original JSON survive. The trimmed consumer passes with JSON reflection disabled and no warnings. Every EXP-017 publish accepts the 40% layout. |
| WEB-068 · Repeat the relevant [EXP-017 published callback probes](experiments/EXP-017-trimming.md) with direct forwarding. | Preserve event delivery, payload identity, task completion and failures. No reflection or pending task registration for personalization. The old readiness holds are historical observations. |
| WEB-068 · Verify [native and Radzen interchangeability](live-configurator-acceptance.md#native-and-radzen-interchangeability) with real exports. | Editor replacement preserves layout without a format conversion. The native adapters are independent of Radzen, PopupGuard and the configurator. Command names remain valid layout keys. Labels target their inputs. Typed and untyped Blazor callbacks preserve the underlying event behavior. The application determines which results remain relevant. |
| WEB-067 and WEB-068 · Run [NativeOnly](../../checks/WEB-067/NativeOnly/) and [NativeConfigured](../../checks/WEB-067/NativeConfigured/). Move text and date fields across groups and exchange real layout JSON with Radzen. | Both shipping wrappers work without Radzen or PopupGuard in the host. Check fixed and explicit IDs, labels, parsing errors, validation and successful and failed asynchronous callbacks after relocation. |
| WEB-067 and WEB-073 · Check [DatePicker behavior](live-configurator-acceptance.md#datepicker-delegation) with both optional libraries and each independently. | The adapter adds no protection script or fallback. The host can close the calendar, refuse entry or opt into separate protection. |
| WEB-067 · Verify [independent popup protection](live-configurator-acceptance.md#optional-popup-guard) across the four add-on combinations. | When selected, PopupGuard protects linked panels under host control without a configurator or Layer 3 dependency. Input policy stays in the application. |
| WEB-067 · Inspect resolved project paths, compiled DLLs, transitive dependencies and static assets. Compare each library against its shipping source and Release output. Matching names alone cannot distinguish the historical fixtures. For each Layer 3 integration, build a Blazor consumer with neither add-on, the configurator alone, the integration alone and both together. | Core remains UI-independent. Blazor requires neither add-on. Each add-on works without loading the other or an experiment. |
| WEB-072 · Trace preview, explicit delivery and ordinary business operations. Inspect scripts, event handlers and ownership. | Layer 2 coordinates layout work and preview isolation. Layer 4 owns business locks and callbacks. Only the configurator handles gestures. No vendor type, call or selector enters Core, Blazor or the configurator. |
| WEB-074 · Put a validation rule in the application, then in a shared application component. Permit layout changes despite its error and repeat with refusal. | The rule stays in Layer 4. Layers 1–3 supply no business parser or validity decision. The same error can coexist with either policy. See [popup editor checks](live-configurator-acceptance.md#popup-editors). |
| Trace Personalize with an outstanding vendor callback. Inspect the configurator's managed code, JavaScript and CSS. | The application decides whether the callback conflicts. No adapter reports pending work. The configurator uses public layout hooks and commands without vendor branches, selectors or calls. |
| Pause a forwarded change and replace the record before completion. | Layer 4 rejects obsolete results. The wrapper preserves the original task outcome. No old layout command affects the replacement. |
| Run a standalone session and an integrated form with delayed callbacks, a failed preview guard and competing layout delivery. | Both enforce exclusive layout operations. Each live editor has effective preview isolation. Neither queues refused requests or decides when a business callback is safe. |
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
