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
| Protect A and B from reordering. Move A to a group containing C, whose position 3 is dormant. Try moving B there. | Disable the target when the resulting insertion would reverse A and B. Explain the refusal. A delayed selection must revert to B's effective group, while other legal moves remain available. |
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

### EXP-007 projected placement comparison

For the [comparison](experiments/EXP-007-interaction-libraries.md#projected-insertion-targets), apply FEAT-002 through FEAT-007 unchanged to every driver. The following additional checks apply to the experiment.

| Exercise | Pass condition |
|---|---|
| Move the source in both directions past hidden and fixed slots. Compare the three projected drivers. | The published choices match. A release between frames after Carrier yields slot 3 after Tracking. A drop on the heading shows the same result and submits no explicit slot. |
| Deny a protected arrival, cover a permitted group with a prohibited section or disable the vendor collision result. | No insertion or edit leaks through. Each vendor detector must actually run. |
| Lose the setup acknowledgement, retry, then move. Withdraw one of two editors during interaction. | Retry reuses the connection and issues a single edit. The other form remains independent. |
| Move and save with 20 × 20 fields and one group of 400. | Exactly one boundary per logical slot in each distinct slot list. All projected drivers receive identical tables. Report payload and latency separately. |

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

### Popup editors

**WEB-013, WEB-047, WEB-055 through WEB-059, [WEB-074](sivas-web-requirements.md#application-input-rules) · [EXP-008 results](experiments/EXP-008-radzen-integration.md#web-069-through-web-074-results).** Use a Radzen popup that renders outside the form. Compare each native and composed editor with its own baseline without personalization. Keep the application rules and control settings identical in each pair.

| Action | Expected result |
|---|---|
| Type, select, clear and correct the value. Try read-only and disabled states. | Each accepted change reaches the intended field once. Application validation still governs Save. |
| WEB-074 · Let Layer 4 accept the picker's normal interpretation of `2026-1`. Type it and leave the field. | If the picker normalizes the date, the wrapper forwards the same value and events as the original control. Personalization adds no format error or correction. Ordinary dirty-state checks still apply. |
| WEB-074 · Use a Layer 4 component that requires a complete date. Have it reject the same text before normalization. Try Personalize, Keep editing and Save. | The application owns the error. The guard preserves the rejected edit and prevents preview. Keep editing restores usable focus. The invalid record cannot be committed. No framework parser or wrapper change is needed. |
| Correct the rejected value or explicitly discard the draft. Separately, request entry with an outstanding change callback. | Correction follows the application’s rules. Discard requires application confirmation. Pending work still blocks Save and clean entry regardless of the parsing policy. |
| Enter with a popup open, including without a pointer. Move, resize, reset and save or cancel. | The popup cannot change the record during lock acquisition or preview. Layout actions cause no business callbacks or submits. The label, input and validation stay together through replay. Keyboard editing resumes. |
| Change records, withdraw the configurator or remove a form while work is pending. | Stale results cannot act on the replacement. Queued updates wait for readiness. Each form keeps independent interaction and popup ownership, even with identical local field IDs. |

[EXP-009](experiments/EXP-009-external-popups.md#verification) also compares the same open popup with the configurator attached and absent. Trigger an ordinary Save and a layout delivery while it is open. At lock acquisition a selection must reach neither the draft nor the displayed value. Recheck with the add-on attached after opening. A failure on the independent path rules out replacing the existing safeguard.

### Editor readiness

**WEB-001, WEB-047, WEB-055 through WEB-059, WEB-066 · [EXP-008 audit regressions](experiments/EXP-008-radzen-integration.md#audit-regressions).**

| Action | Expected result |
|---|---|
| Select a calendar day immediately before an in-flight Save obtains the browser lock. Delay the callback. | Save cannot reach the application while the change is pending. The draft keeps the selection and an explicit retry saves once. |
| Delay attachment during Save, entry, departure, incoming layout or Discard. Complete or fail the connection. | Save, entry and departure are blocked. On a clean form, neither the prompt nor the resolver runs. Failure stays visible and protected. An eligible queued layout can apply when the editor settles. Preview and departure require fresh requests. Explicit Discard waits for the replacement before continuing. |
| Hold the text binding and vendor change event separately. Replace the record while a binding is delayed. | Both callbacks protect the record. Late work cannot release a newer change or forward a stale event. |
| Omit the layout IDs of text and date fields in two forms and click their labels. | Labels focus the correct inputs. DOM IDs are distinct and stable across preview. The fields remain fixed. |

### Editor integration

**FEAT-007 · [WEB-059](sivas-web-requirements.md#integration-requirements) · [WEB-068](sivas-web-requirements.md#editor-integration) · [WEB-070 through WEB-073](sivas-web-requirements.md#independent-adoption-and-thin-wrappers).** Apply the [readiness checks](#editor-readiness) to each integrated editor where applicable. Verify [independent adoption](acceptance-criteria.md#architectural-separation) separately.

| Action | Expected result |
|---|---|
| Place a custom control, label and validation message in `SivasLayoutItem` without a dedicated wrapper. | They resize and move together, respect the business lock and retain their binding after preview. |
| WEB-070 · Compare a standard wrapper with the underlying control. Inspect the wrapper, its helpers, scripts and interop with the configurator off and on. | The wrapper registers one item and uses shared parameter, binding and event handling. Personalization adds no component-specific script, lifecycle coordination, readiness flags or workflow. The control's own scripts may still load. |
| WEB-071 · Compare the public parameters of the wrapper and underlying component at the tested version. Compile a declaration combining component options, callbacks and layout settings such as `WidthPercent` and `CanMove`. | Names, types, defaults, binding pairs, events and templates are preserved, with any differences accounted for under WEB-073. All settings are directly accessible as typed parameters without a required nested options object or dictionary. |
| WEB-071 · Compare omitted and explicit parameters on the original control and wrapper. Exercise binding, validation, callbacks and supported templates. Compile a separate example with an incompatible value for a typed layout parameter. | Defaults and explicit settings have the same effect. Each accepted change reaches the model and callback once. The compiler rejects the incompatible value. |
| WEB-059, WEB-068 · Declare equivalent native Blazor and Radzen wrappers with ordinary `@bind-Value` and an asynchronous `@bind-Value:after`. | Each registers one layout item. Binding and validation work without an outer `SivasLayoutItem`, `RunEditorChangeAsync` or screen-managed readiness flags. |
| WEB-072 · Pause the callback on each wrapper. Try ordinary Save and Save from the Personalize prompt. Complete the callback and retry. | Neither Save reaches the application during the pause. Preview stays closed. Completion alone performs no Save. An explicit retry saves once. |
| Swap wrappers with the same stable ID and layout constraints. Replay a saved layout with the configurator disabled, then enable it. | The same preferences apply and remain editable under [WEB-067](acceptance-criteria.md#architectural-separation). The native wrapper works without Radzen. |
| WEB-073 · For each exception, reproduce the limitation with the standard integration. Review the affected version, rationale, adaptation and API differences. Run a focused regression with the adaptation and repeat it on upgrade. | The regression demonstrates the specific failure and its resolution. Vendor handling stays in Layer 3, Layer 2 retains the guard, and the screen needs no workaround. Unexplained deviations or missing regression coverage fail acceptance. A vendor exception cannot introduce [Layer 4 input rules](scope-and-architecture.md#application-input-rules). |

### SivasForm and dirty state

**[WEB-062 through WEB-066](sivas-web-requirements.md#sivasform-and-dirty-state) · [EXP-005 verification](experiments/EXP-005-sivas-form.md#stage-5--verification).** Record the request, business operation counts, current record, input, active layout and number of preview entries. Run the common cases with each workflow. Check actual keyboard focus and browser values alongside the model.

| Exercise | Pass condition |
|---|---|
| WEB-062 · Integrate the order and checklist with `SivasForm`. Inspect the pages and their helpers. | One form declaration with the default add-on supplies the controls and one session per screen. The screen needs no separate configurator setup, nested form, page script or manual session or render coordination. Normal submit, validation and navigation still work. Start with `Initial`. Verify one `OnLayoutChanged` with the accepted JSON on layout Save and none during preview, Cancel or external replay. |
| WEB-063 · Request entry with changes. Try Keep editing, Discard, a paused Save, validation failure, rejection and confirmed Save. Repeat a decision rapidly. | One prompt appears. Keep editing preserves the draft without a business call. Discard explicitly restores values without submitting. Save runs once and waits for confirmation. Success on a clean record opens the requested layout once. Failure or cancellation allows correction without entering preview. |
| WEB-064 · Use the checklist’s own dialog. Pause the parent decision, stage a batch, reject it, cancel, then confirm in separate runs. Have the handler return without confirming in another run. | Only the application resolver runs, once per request. No built-in decision prompt or automatic business operation appears. Only a confirmed clean batch can resume the request. Rejection, cancellation and unconfirmed return keep editing available. |
| WEB-065 · Request preview and departure on a dirty form with no resolution callbacks. Resolve through independent guarded submit, Save or Discard. | The user sees why the request is blocked. Input remains editable and independent business actions work. No prompt, resolver, implicit business operation or continuation runs. A fresh eligible request succeeds. |
| WEB-066 · Try clean entry and repeat with unblurred text, a partial number, a validation error, a retyped original value or a save in progress. Exercise Personalize, Reset, a preset and a shortcut. | Clean requests enter once without prompting or calling a resolver. No entry path changes the layout while unsafe, even with `IsDirty` reporting false. A partial number blocks business Save until corrected. An explicit business Discard may restore the record. A pending business operation cannot start a second one. |
| WEB-057, WEB-066 · Repeat dirty preview and departure in all modes with browser-only edits, rejected input and pending change callbacks on a dirty form. | The standard and custom modes offer one decision. Block-only preserves editing with an explanation. A pending change blocks Save and cannot authorize continuation. |
| WEB-055, WEB-066 · In all modes try preview and both departure entry points on a clean form while attachment is pending or startup has failed. Then settle or recover the editor. | The form explains unavailability on preview and requested departure. The try-departure API refuses. No prompt, resolver, operation or departure callback runs. Readiness alone does not reopen preview or navigate. A fresh safe request succeeds once. |
| WEB-057, WEB-066 · Confirm while newer edits exist. Deliver duplicate or delayed decisions after Keep editing, reopening the same request, replacing A → B → A or disposing the form. | No stale decision affects a newer request, clears later input, opens preview or invokes navigation. A withdrawn custom resolver receives cancellation while waiting. The current record remains usable. A valid retry succeeds exactly once. |
| WEB-054, WEB-066 · Deliver two external layouts while edits or a custom decision are pending. Repeat during preview. Save or cancel the layout. | Delivery never starts a resolver or business call. Only the latest eligible update applies once at the safe point. Layout Save and Cancel never submit or discard the record. |

### Native and Radzen interchangeability

[EXP-016](experiments/EXP-016-native-adapters.md) · [Native library](../../src/Sivas.Personalization.Native/README.md) · [Thin editor wrappers](scope-and-architecture.md#thin-editor-wrappers)

| Check | Expected outcome |
|---|---|
| Run manual, native, Radzen and mixed declarations with and without the configurator. Inspect the native consumer graph and requests. | Each field registers once. Native hosts require no vendor package, PopupGuard or adapter script. Layout tools are optional. |
| Change text and date values, hold callbacks and try Save and personalization. Exercise overlapping changes and replace the record. | Pending changes block both Save paths. Completing one change or finishing an old draft cannot release another. Completion never replays Save. |
| Use layout IDs matching Reset, Discard, Save and a generated escape candidate. Click each available label before and during a dirty prompt. Inspect the preview. | Each label targets its own input. No command fires from a label. Every generated input ID remains unique. |
| Pause native input, blur, keydown, mouse, paste, pointer, touch, drop and untyped attribute callbacks. Exercise a custom typed payload and a failing callback. | Arguments survive forwarding. Both Save routes stay blocked until completion. A failed task releases readiness and propagates the failure. |
| Hold input and key events together. Repeat a paused date change on a replacement record. | Releasing the oldest operation leaves the next one pending. An explicit retry succeeds only after the current operation finishes. |
| Submit empty required Name on the options page, correct it and save. Repeat Save from the entry prompt. | Invalid input does not count as a save. Valid saves clear modification state and allow preview with the saved value. |
| Attempt a changed value and submit during preview. | Preview prevents business activation. |
| Test explicit and fixed IDs, prefixed forms, disabled and read-only input, validation after relocation, native date options and custom parsing messages. | Labels, field expressions, attributes and errors stay associated. Correcting input updates the model once. Native parsing and application validation remain distinct. |
| Save a changed layout, pass the exact export to a different implementation and edit a second field. Replay that export on the original. | Both edits round-trip. No vendor data enters the document. Incoming delivery, cancellation and switching cause no local layout writes. |

### DatePicker delegation

[EXP-015](experiments/EXP-015-datepicker-delegation.md) · [Application and library boundaries](scope-and-architecture.md#delegating-an-external-panel)

| Check | Expected outcome |
|---|---|
| Use the shipped DatePicker with each combination of PopupGuard and Configurator. Trace activation and writes to the actual calendar. | A supported, locked panel has one owner. The active guard intercepts the event. Without the guard the adapter intercepts it. No application callback selects the owner. |
| Remove the trigger link, open without a button, change the panel role or fail the attachment. | An identifiable but unsupported panel stays local. A failed attachment keeps the input disabled and blocks Save. |
| Toggle while open, locked or closing and again when idle. Lock one form beside an independently protected form. | Unsafe changes are refused. A successful handoff keeps the editor instance and draft. Later activations are protected by the expected owner. |
| Repeat business, incoming and live workflow tests. Exercise disabled, read-only, pending, inline, calendar-only, keyboard and lazy rendering. | Values, callbacks, validation, focus, reopening and teardown remain consistent. No vendor code moves into the generic guard. |

### Optional popup guard

[EXP-014 comparison](experiments/EXP-014-optional-popup-guard.md) · [Library usage](../../src/Sivas.Personalization.PopupGuard/README.md) · [Unified workflow cases](#unified-popup-protection)

| Check | Expected outcome |
|---|---|
| Build four hosts with neither library, PopupGuard alone, Configurator alone and both. Inspect dependencies, static assets and requests. | Each add-on loads only in opted-in hosts. The guard package depends only on the Blazor library. Existing consumers require no changes. |
| Repeat the unified cases with thin date and list editors. Omit the shipment date and search scripts and try both popup types. | The guard protects linked panels in all three workflows without examining input. Only the opted-in application policy decides whether a search or date is unfinished. |
| Delay startup, fail the import or connection and retry. Try a second or nested owner. | Forms remain unavailable until connected. Retry restores the form, and only one owner can protect it. |
| Request removal during an open popup, held operation or preview. Toggle each add-on independently at rest. | Unsafe changes are rejected. A safe switch preserves the editor instance and draft. Later locks remain protected after reactivation. |

### Unified popup protection

[EXP-013 comparison](experiments/EXP-013-unified-popups.md) · [Editor readiness](scope-and-architecture.md#editor-readiness)

| Check | Expected outcome |
|---|---|
| Run standalone and with the standard configurator. Add and remove the configurator while a panel is open, during a business operation and in live preview. | One application guard per form survives the changes. A second owner is refused. No configurator assets appear in the standalone host. |
| Select a calendar date or list item during acquisition, operation, release and dismissal. Attach a late panel or remove the form. | No stale event reaches a live locked or closing panel. Editors recover, other forms remain independent and teardown releases the guard. |
| Compare direct delivery with an explicit business boundary. Queue updates while typing, searching, saving, or editing the layout. | Active input, validation and visible selections remain consistent. Direct delivery follows the existing form checks. An opted-in business policy may defer further. Repeated updates cannot leave a permanent lock. |
| Save or cancel a preview with an incoming layout queued. Resolve a dirty record to enter the configurator. | Tools remain usable. Only explicit layout Save writes the local preview. Business operations and delivery do not write a layout. |

### Business operations with external popups

[EXP-012 comparison](experiments/EXP-012-business-popups.md) · [Editor readiness](scope-and-architecture.md#editor-readiness)

| Check | Expected outcome |
|---|---|
| Keep a calendar or filtered list open. Submit by keyboard, standard submit and API. Inject a selection at acquisition, during work and just before unlock. | The application can refuse before starting or protect the full interval. A late selection cannot reach the locked editor. Visible selection, draft, callbacks and saved record agree. |
| Delay a panel until the lock is active. Reattach a real panel and select in the same browser turn. | Protection follows the owning form and covers the first event. Other forms and independent locks remain untouched. |
| Reject or cancel a delayed operation with unsaved edits. Reject Discard of an incomplete date. | No write occurs. Preserve the draft, raw input, filter and validation. A valid retry succeeds exactly once. |
| Navigate, replace the record, remove the form or receive a layout while work is outstanding. Fail and retry startup. | Old results never affect the replacement. No unsafe operation starts. Apply the layout at an eligible business boundary. The surviving controls remain usable. |

### Incoming layout readiness

[WEB-008 and WEB-060](sivas-web-requirements.md) · [EXP-010 comparison](experiments/EXP-010-layout-readiness.md) · [EXP-011 continuous editing](experiments/EXP-011-continuous-editing.md) · [Optional contract](scope-and-architecture.md#incoming-layout-readiness)

| Check | Expected outcome |
|---|---|
| Try leaving a record through either [departure method](scope-and-architecture.md#form-transition-policy) while a queued layout is vetoed or preview remains active. | Keep the original form mounted. Never invoke the callback on refusal. A fresh eligible request captures the latest accepted layout once. |
| Replace a clean record without changing the owner or preference scope through `TryRebindRecordAsync`. | Keep a refused revision queued until the next eligible delivery. Refuse replacement during preview or with unsaved edits. |
| Receive multiple revisions with an external calendar or filterable list open. Change the value, fail validation, correct and save. | Editing and errors are preserved. Save is available independently. Only the latest eligible revision applies once the application reports a safe point. |
| Save while keeping the application in editing mode. | Save can succeed without releasing the queued layout. Explicit Discard or a later successful transition to Review can make it eligible. |
| Configure only delivery readiness, with no dirty resolution callbacks. Queue two revisions while editing, request departure, then report readiness. | The dirty draft still blocks departure and delivery. A readiness signal starts no prompt or business operation. Once the draft is safe and the reservation granted, only the newest eligible revision applies. Departure takes a fresh request. |
| Start editing during browser acquisition and again during presentation or unlock. | The application preserves the reservation through both intervals. A later Edit request succeeds. |
| Veto the browser lock, retry, replace a record and remove a form during acquisition. | No stale update reaches the replacement while unsafe. Every grant is released exactly once. Other forms remain independent. Retry after an eligible signal or explicit action when a veto exists only in the browser. |
| Keep the form editable and queue a layout during typing, filtering, validation and a paused Save. | Preserve drafts, errors and callback counts. A successful Save, Discard or navigation can allow delivery without a Review screen. Refused operations leave the layout pending. |
| Compare automatic and explicit delivery while idle, during an open popup and when interaction resumes during acquisition. | Automatic delivery waits for a clean, inactive form. Explicit delivery requires a fresh action after refusal. Both keep the form protected through release and editable afterward. |
| Compare elapsed time before and after the last required action. | Report pending observations separately. Elapsed time alone cannot authorize delivery. |

### Personalizer UI

[EXP-006 plan](proposals/EXP-006-optional-configurator.md) · FEAT-007

| Case | Expected result |
|---|---|
| WEB-060 · Build and run the standalone consumer without the add-on | No add-on assembly or static assets. Initial preferences apply. Normal editing and submission work. Dirty or buffered input defers external delivery without a prompt or layout write. |
| WEB-060, WEB-062 · Mount two copies of a form with different opt-ins | Only the enabled instance offers editing. Enabling or removing controls preserves the draft and element identity. Remove the editor during a prompt, lock acquisition, business confirmation and preview. No obsolete request enters preview or writes a layout. A confirmed business save stands. The latest waiting layout applies and the record unlocks. |
| WEB-061 · Drive a minimal replacement through the public contract | Observe the resolved layout and capabilities, request entry, edit, reset, cancel and save. Respect the same business guard, stale action checks and authorized JSON callback. Neither UI uses privileged access. |
| WEB-062 · Run the opted-in EXP-005 cases | Preserve toolbar, keyboard and pointer selection, panel, resize, reorder, moves, export, replay, dirty workflows and isolation across remounts on both editor paths. |

### EXP-006 audit regressions

| Risk | Required observation |
|---|---|
| A late command acts on a later preview | Capture Save, Cancel and Reset during preview A. End A, start B on the same form and issue each old command. B stays active with its own width and no writes. Fresh commands work. |
| A withdrawal callback saves local changes | Try a synchronous Save from a view subscriber during removal, replacement and disposal. No layout is accepted or published. A different editor can start cleanly. |
| An incoming layout interrupts application work | Remove the editor with a layout waiting and a managed edit, save or validation veto. The entry layout returns. The newest delivery waits for readiness, then applies without a layout write. |
| A custom decision outlives the editor | Remove the editor while the application dialog is open. The dialog closes, the draft survives and one fresh decision can complete. |
| The UI relies on incidental markup | Discover targets by the [DOM contract](scope-and-architecture.md#layout-dom-contract) within one form. Select a field and resize it by keyboard without relying on presentation classes. |
| Controls mislead or lose focus | Disable Reset while a decision is pending. With two compact editors, keep IDs unique, reach preview actions by Tab, restore focus on both exits and retain rejection feedback when a target disappears. |

## Deferred scope

[FEAT-008](sivas-web-requirements.md#deferred) has no delivery gate in this iteration. Application visibility and access changes remain part of the checks above.
