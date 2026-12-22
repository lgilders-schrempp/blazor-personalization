# Live configurator acceptance criteria

**FEAT-002 through FEAT-007 · [Current lifecycle verification](application-readiness.md) · [Earlier migration](lifecycle-migration.md)**

A user can personalize an open form, inspect the result and reproduce it from JSON. These checks extend the [FEAT-001 criteria](acceptance-criteria.md). The [EXP-003 plan](live-configurator-plan.md) and [browser results](experiments/EXP-003-live-configurator.md#field-body-and-resize-edge) describe the earlier baseline. Recheck lifecycle behavior against the [application authority rule](sivas-web-requirements.md#personalization-mode).

Repeat the interaction checks with native Blazor and composed Radzen editors. Use known preferences and a stable starting record. For lifecycle checks vary application policy independently of actual input. Compare bound values, callbacks and submit counts before and after each interaction. Use the same declarations for export and replay.

## FEAT-002 · Interactive resizing

[WEB-014 through WEB-022](sivas-web-requirements.md#feat-002--interactive-resizing)

| Exercise | Pass condition |
|---|---|
| Inspect the form before and after entering personalization mode. Hover inside and just outside the rightmost 8 CSS px at the top, middle and bottom of an eligible field. Try Tracking with resizing prohibited and a field under a group veto. | The eligible strip blends into the field at rest. In personalization mode it shows a visible edge highlight and an `ew-resize` cursor on hover. Outside that strip the edge highlight and resize cursor are absent. A veto blocks both edge resizing and the panel action. |
| From Quantity’s right edge, move 4 CSS px, then reach 5 CSS px and drag from 75% to 40%. Use the resize arrow-key shortcut to reach 41% and return. Change the group’s rendered width. | The width preview starts at 5 CSS px, follows the pointer and shows a live percentage. Each key step changes one percentage point. At 40% the field occupies 40% of its current group at both sizes. |
| Begin at 50%. Hold the start reply, press Alt+Right then Alt+Left, and press Alt+Right during the end request. | The opposing keys publish no change. The last step reaches 51% with focus retained and Save exports 51%. Cancellation or a newer publication still invalidates queued steps. |
| Drag past a 25% minimum and a 50% destination maximum. Repeat using the keyboard. | The preview and accepted width stop at the respective boundary. No out-of-range request is produced. |
| At 99.5% with a 100% maximum press Right twice then Left. At 25.5% with a 25% minimum reverse the directions. Repeat near 100% with `99.99999999999999999999999999`. Use the resize shortcut and pause gesture start or completion. | Both the presented and exported widths match paced input at 99% and 26% respectively. Check the exact JSON number before JavaScript conversion. The extra outward key has no effect at the limit. |
| Start with an automatically sized field. Start and cancel a drag, then resize and reset its width. | The resize starts at the rendered width without a jump. Cancel preserves automatic sizing. A completed resize sets an explicit percentage. Reset removes the override and restores automatic sizing within current limits. |
| Enlarge a field until its neighbor wraps, then shrink it. | The other fields retain their configured widths and logical order throughout. |
| Complete one resize, start another and press Escape. Then test layout Cancel and Save in separate sessions. | Escape restores the width at gesture start and stays in the configurator. Cancel restores the entry preferences. Save keeps the completed change, which survives export and reapplication. |
| Repeat 100 complete resize cycles between two known widths. Revoke resize permission during a separate drag. | No drift, duplicate editors, orphan gesture indicators or business callbacks. Revocation aborts the gesture. A late release cannot reapply it. |

### Optional grid snapping

**Planned · [WEB-075](sivas-web-requirements.md#planned-sizing) · FEAT-002.** Test the configurator on the same form with snapping disabled and enabled.

| Exercise | Pass condition |
|---|---|
| Start with a saved 40%, a 40% minimum and a 50% maximum. Turn on a 12-column guide. Compare pointer and keyboard resizing. | Enabling snapping changes no width. Four columns are unavailable. Six give 50%. A fine adjustment or numeric entry can still select 40%. With snapping off, ordinary one-point steps remain. |
| Select a third of a group with no tighter minimum. Resize the container, replay the export, then disable snapping. | The displayed percentage matches the v1 value submitted to Core. Repeated replay is stable. No column count, pixel width or breakpoint is saved. |
| Move to a narrower group, revoke resizing, then try a snap. Cancel an active resize and cancel a preview separately. | Current permissions and effective limits always apply. No illegal point is offered. Cancellation restores the corresponding starting state. Unrelated requests retain their original precision. |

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
| Reset a moved field when returning home reactivates a sibling's saved order and another sibling has an unavailable destination. | A single Reset clears the entire selected request. The unrelated order and dormant destination survive in the working document. Export replays the effective order and repeating Reset leaves it unchanged. |

## FEAT-006 · Configuration generation

[WEB-040 through WEB-044](sivas-web-requirements.md#feat-006--configuration-generation)

| Exercise | Pass condition |
|---|---|
| From defaults, set Quantity to 40%. Inspect the live JSON, then return to 75%. | Only Quantity’s `widthPercent` deviation appears. Returning to the default removes the redundant entry. The original dataset remains unchanged. |
| Combine a resize, reorder and move. Edit a single property, export and apply the result to a fresh screen. | Each completed edit produces readable v1 JSON. Independent requests survive. Membership, one-based order and effective widths match the preview, including on a second export and replay. |
| [WEB-041](proposals/personalization-v1.md#exporting-widths) · Request 40% on a 45% default and move to a group that accepts the default but vetoes resizing. Replay the export after relaxing the veto. Repeat with an allowed 60% capped at 50% and with a rejected move. | The saved move omits the vetoed width. Regrant restores 40% only from the original request. The capped case keeps 60%. A rejected move keeps a valid independent width at home. See [ExportOnlyPermittedWidths](../../checks/Sivas.Personalization.Core.Checks/JsonChecks.cs). |
| In A B C reserve B at 2 and request C first. Separately round-trip an automatically sized field without a width override. | The first layout replays as C B A. The necessary reservation survives. The automatic field stays automatic. |
| Repeat and reverse edits, then use whole-layout Reset. | No redundant overrides or drift accumulate. Reset previews `{"version":1,"components":{}}`. Save accepts it. Cancel restores the session’s entry layout. |

## FEAT-007 · Reusable personalization mode

[WEB-045 through WEB-050](sivas-web-requirements.md#feat-007--reusable-personalization-mode) · [Integration requirements](sivas-web-requirements.md#integration-requirements)

| Exercise | Pass condition |
|---|---|
| Run the [entry and exit cases](acceptance-criteria.md#personalization-mode-checks) through the reusable controls. Include pending input, rejected numbers and incoming layouts. | The host finishes editing first and may allow unsaved data. Refusal leaves the form available. Preview blocks direct business interaction and submission while the configurator remains operable. |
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

**WEB-051 through WEB-059 · [EXP-004 baseline](experiments/EXP-004-application-integration.md#verification-and-limits).** Compare the [form variants](scope-and-architecture.md#form-markup) with native and Radzen editors. Test permissive and strict applications separately.

| Exercise | Pass condition |
|---|---|
| WEB-051, WEB-055 · Integrate layout consumption, then add a live editor. Delay entry, presentation and release. | No application interop for layout. Read-only state is active before the first await and remains active through release. The host covers the gap before browser isolation. Direct edits and form submission cannot bypass active preview. |
| WEB-052, WEB-056, WEB-058, WEB-059 · Integrate another screen with a different policy. Inspect both pages and helpers. | One declaration per field. No editor tracking, readiness registration, business reservation, manual render synchronization or adapter-specific policy. |
| WEB-053, WEB-057 · Open two screens. Replace or dispose one during acquisition and deliver a late reply. | The second session is unaffected. No old command or reply reaches the new owner. |
| WEB-054, WEB-056, WEB-057 · Refuse while an application decision or Save is pending. Complete, reject or cancel it. | Only a fresh request can enter. No business operation or preview resumes automatically. |
| WEB-054, WEB-055 · Delay presentation during Reset, Save and Cancel. Fail isolation, release and focus separately. | Reject concurrent layout work. Recover the accepted state with no repeated notification or replay. A missed focus target leaves ordinary controls usable. |

**Overhead review.** Repeat the [paired comparison](verification-plan.md#implementation-overhead) and report the second form separately. Measure layout integration separately from application code for readiness, pending callbacks and external panels. Include both in the total. Fewer than 20 additional lines of recurring integration per screen is a provisional research target. Missing it calls for a review of the remaining code and does not fail functional acceptance.

### Popup editors

**WEB-013, WEB-047, WEB-055 through WEB-059, [WEB-074](sivas-web-requirements.md#application-input-rules) · [EXP-008 results](experiments/EXP-008-radzen-integration.md#web-069-through-web-074-results).** Use a Radzen popup that renders outside the form. Compare each native and composed editor with its own baseline without personalization. Keep the application rules and control settings identical in each pair.

| Action | Expected result |
|---|---|
| Type, select, clear and correct the value. Try read-only and disabled states. | Each accepted change reaches the intended field once. Application validation still governs Save. |
| WEB-074 · Let Layer 4 accept the picker's normal interpretation of `2026-1`. Type it and leave the field. | If the picker normalizes the date, the wrapper forwards the same value and events as the original control. Personalization adds no format error or correction. The host chooses entry policy. |
| WEB-074 · Use a Layer 4 component that rejects the same text before normalization. Refuse entry, then allow it with the error still present. | The host owns the error and any preservation of raw text. Refusal leaves the editor intact. Granting permits a technically safe layout change without validating or committing the record. |
| Open a detached calendar or filtered list by pointer and keyboard. Request entry, including while it closes. | Layer 4 either refuses, closes the panel before entry or explicitly protects it until safe. An unsupported association cannot silently count as protected. |
| Repeat without the configurator. Change records and complete a delayed selection for the previous record. | The host handles panel lifetime and discards obsolete business results. The wrapper only forwards editor events. |

[EXP-009](experiments/EXP-009-external-popups.md#verification) measured protection inside the configurator. It is historical evidence. The revised contract places detached UI under Layer 4 control.

### Editor readiness

**WEB-047, WEB-055 through WEB-059, WEB-066 · [Application responsibility](scope-and-architecture.md#editor-readiness).** Compare identical editors under different application policies. Record where a request was refused.

| Action | Expected result |
|---|---|
| Delay a binding or lookup. Withhold permission, finish the operation and request entry again. Repeat with a harmless pending callback and permission. | The application can prevent a conflict. The harmless task adds no framework veto. No task completion triggers entry. |
| Start work before review. Complete it during preview, after exit and after changing records. Include overlapping requests finishing in reverse order. | Layer 4 enforces its wait, cancellation, deferral or stale-result policy. No old result overwrites a newer edit. A mode check only at dispatch cannot pass this case. |
| Compare `@bind-Value:after` with an application-controlled setter. Deliver a delayed event that the application must reject. | The host protects the assignment itself where necessary. An after-binding callback cannot undo the initial assignment by returning early. |
| Omit the layout IDs of text and date fields in two forms and click their labels. | Labels focus the correct inputs. DOM IDs are distinct and stable across preview. The fields remain fixed. |

### Editor integration

**FEAT-007 · [WEB-059](sivas-web-requirements.md#integration-requirements) · [WEB-068](sivas-web-requirements.md#editor-integration) · [WEB-070 through WEB-073](sivas-web-requirements.md#independent-adoption-and-thin-wrappers).** Apply the [readiness checks](#editor-readiness) to each integrated editor where applicable. Verify [independent adoption](acceptance-criteria.md#architectural-separation) separately.

| Action | Expected result |
|---|---|
| Place a custom control, label and validation message in `SivasLayoutItem` without a dedicated wrapper. | They resize and move together, respect preview isolation and retain their binding after preview. |
| WEB-070 · Compare a standard wrapper with the underlying control. Inspect the wrapper, its helpers, scripts and interop with the configurator off and on. | The wrapper registers one item and forwards parameters, bindings and event tasks directly. Personalization adds no component-specific script, lifecycle coordination, readiness flags or workflow. The control's own scripts may still load. |
| WEB-071 · Compare the public parameters of the wrapper and underlying component at the tested version. Compile a declaration combining component options, callbacks and layout settings such as `WidthPercent` and `CanMove`. | Names, types, defaults, binding pairs, events and templates are preserved, with any differences accounted for under WEB-073. All settings are directly accessible as typed parameters without a required nested options object or dictionary. |
| WEB-071 · Compare omitted and explicit parameters on the original control and wrapper. Exercise binding, validation, callbacks and supported templates. Compile a separate example with an incompatible value for a typed layout parameter. | Defaults and explicit settings have the same effect. Each accepted change reaches the model and callback once. The compiler rejects the incompatible value. |
| WEB-059, WEB-068 · Declare equivalent native Blazor and Radzen wrappers with ordinary `@bind-Value` and an asynchronous `@bind-Value:after`. | Each registers one layout item. Binding and validation work without an outer `SivasLayoutItem`, `RunEditorChangeAsync` or screen-managed readiness flags. |
| WEB-072 · Hold an ordinary forwarded task open, then fail it. Inspect native, vendor and arbitrary content paths. | The task and failure reach the normal recipient. No reflection, callback registry, readiness counters or subscriptions are introduced to protect layout operations. |
| Swap wrappers with the same stable ID and layout constraints. Replay a saved layout with the configurator disabled, then enable it. | The same preferences apply and remain editable under [WEB-067](acceptance-criteria.md#architectural-separation). The native wrapper works without Radzen. |
| WEB-073 · For each exception, reproduce the limitation with the standard integration. Review the affected version, rationale, adaptation and API differences. Run a focused regression with the adaptation and repeat it on upgrade. | The regression demonstrates the specific failure and its resolution. Vendor handling stays in Layer 3. No exception assigns business work or popup protection to the wrapper. Unexplained deviations or missing regression coverage fail acceptance. A vendor exception cannot introduce [Layer 4 input rules](scope-and-architecture.md#application-input-rules). |

### SivasForm and dirty state

**[WEB-062 through WEB-066](sivas-web-requirements.md#sivasform-and-dirty-state).** The [EXP-005 cases](experiments/EXP-005-sivas-form.md#stage-5--verification) used built-in decisions. Exercise these scenarios with application-owned choices. Capture business callback counts, validation requests, modifications, browser input, focus, layout notifications and active scope separately. Run the [live policy checks](../../checks/Reference/lifecycle.cjs) separately from the preserved [historical contracts](../../checks/Reference/contracts.cjs).

| Exercise | Pass condition |
|---|---|
| WEB-062 · Use the same fields for initial consumption, runtime delivery and live editing. Submit a valid order and then save a layout. | Ordinary submission reaches the application once. Layout Save sends one authorized layout notification and zero business submits. Cancel and delivery send no layout Save notification. No business acknowledgement or navigation API is needed. |
| WEB-063 · Have the application require clean entry. Try Keep editing, a rejected or slow Save, a successful Save and Discard. | Only the application offers choices and invokes its selected action. Failure leaves editing available. A successful decision can lead to a fresh host request. Layer 2 never resumes a previous request. |
| WEB-063 · In the [reference modal](acceptance-criteria.md#four-layer-reference-application), tab through actions and press Escape. Try pointer and keyboard access behind it. | Focus starts on Keep editing. Escape preserves the draft. Background fields, navigation and detached calendars cannot be used while deciding. Save and Discard require an explicit choice. |
| WEB-064 · Use a host-owned batch dialog. Replace the record or remove the editor while awaiting a decision. | The host dismisses or retires the obsolete choice. No second dialog or layout continuation appears. Later commands must target the current scope. |
| WEB-065 · Omit the restriction on a safe screen, then allow entry explicitly with a modified record and validation messages. | No implicit validation, prompt, Save, Discard or modification reset. No guarantee of transferring transient text across remounts. |
| WEB-065 · Refuse without prompting on a dirty and a clean record. Change permission without issuing a new request. | No preview, delayed business operation or navigation. Repeat via shortcuts, Reset, presets, imports and a custom editor. |
| WEB-066 · Allow entry with failed preview isolation, obsolete commands or competing layout work. | No mutation from the failed request. Report technical unavailability separately from application refusal. A fresh request can succeed once safe. |
| WEB-055, WEB-057 · Remove or replace an owner during acquisition, rendering and release. Interrupt a reply and recover. | Retire the obsolete state and commands. Never unlock another form, duplicate a layout Save or start a refused preview. |
| WEB-054, WEB-066 · Offer newer layouts during preview. Repeat for Save and Cancel. | Competing delivery is refused. Exit presents only the chosen local outcome. A later update requires an explicit host request. |

### Native and Radzen interchangeability

[EXP-016](experiments/EXP-016-native-adapters.md) · [Native library](../../src/Sivas.Personalization.Native/README.md) · [Thin editor wrappers](scope-and-architecture.md#thin-editor-wrappers)

| Check | Expected outcome |
|---|---|
| Run manual, native, Radzen and mixed declarations with and without the configurator. Inspect the native consumer graph and requests. | Each field registers once. Native hosts require no vendor package, PopupGuard or adapter script. Layout tools are optional. |
| Change text and date values. Pause callbacks and replace the record. | Binding and event behavior match the underlying control. The application rejects obsolete results without help from the adapter. |
| Use layout IDs matching Reset, Discard, Save and a generated escape candidate. Click each available label before and during a host prompt. Inspect the preview. | Each label targets its own input. No command fires from a label. Every generated input ID remains unique. |
| Pause native input, blur, keydown, mouse, paste, pointer, touch, drop and untyped attribute callbacks. Exercise a custom typed payload and failing callback. | Preserve arguments, completion and failures exactly as the underlying component does. No personalization callback tracking. |
| Overlap input and key events. Repeat a delayed date change on a replacement record. | The host determines which results remain relevant. No completion can replay Save or enter preview. |
| Submit an empty required Name, then correct it and save. Separately permit preview with the validation error. | Application validation governs submission. A layout change performs no validation or write and never treats the error itself as refusal. |
| Try pointer, keyboard and submit actions on protected controls during preview. | The direct actions cannot edit the record or submit the form. Test programmatic work separately under Layer 4. |
| Test explicit and fixed IDs, prefixed forms, disabled and read-only input, validation after relocation, native date options and custom parsing messages. | Labels, field expressions, attributes and errors stay associated. Correcting input updates the model once. Native parsing and application validation remain distinct. |
| Save a changed layout, pass the exact export to a different implementation and edit a second field. Replay that export on the original. | Both edits round-trip. No vendor data enters the document. Incoming delivery, cancellation and switching cause no local layout writes. |

### DatePicker delegation

[EXP-015](experiments/EXP-015-datepicker-delegation.md) · [Application and library boundaries](scope-and-architecture.md#delegating-an-external-panel)

The [EXP-015](experiments/EXP-015-datepicker-delegation.md) fallback was part of the earlier implementation. Run the new checks with and without the optional guard and configurator.

| Check | Expected outcome |
|---|---|
| Compare the wrapped DatePicker with the original. Try inline, lazy, disabled, read-only and keyboard modes. Inspect loaded scripts. | Normal component behavior is preserved. No additional adapter JavaScript, fallback negotiation or editor tracking for personalization. |
| Remove the trigger link or make the panel unidentifiable. Request entry, delivery and a business operation. | Layer 4 must close the panel, refuse or arrange other protection. A missing guard creates no adapter dependency. |

### Optional popup guard

[EXP-014 comparison](experiments/EXP-014-optional-popup-guard.md) · [Library usage](../../src/Sivas.Personalization.PopupGuard/README.md) · [Unified workflow cases](#unified-popup-protection)

| Check | Expected outcome |
|---|---|
| Build hosts with neither library, PopupGuard alone, Configurator alone and both. Inspect dependencies, static assets and requests. | Each add-on loads only in opted-in hosts. The guard depends only on the Blazor library. No adapter is required. |
| Explicitly protect linked date and list panels through the application. Omit the guard in a host that closes panels first. | Both policies work without editor-specific personalization scripts. Only Layer 4 decides whether search or date input is unfinished. |
| Delay or fail guard startup. Retry and try a second owner. | A host relying on protection withholds affected actions until confirmed. Retry restores one owner. Unrelated forms remain usable. |
| Lock with an existing hidden linked panel. Reveal it by style alone, then repeat in the same browser turn as unlock. | No Escape while hidden. Request dismissal once per opening and block activation through the last visible frame. Allow normal interaction again after hiding or an explicit reopening after unlock. |
| Request removal during an open popup, held operation or preview. Toggle either add-on at rest. | The application maintains its protection policy through dismissal or refuses the switch. Later activations have no stale owners. |

### Unified popup protection

[EXP-013 comparison](experiments/EXP-013-unified-popups.md) · [Editor readiness](scope-and-architecture.md#editor-readiness)

These are opt-in application scenarios. Layer 4 chooses whether to reuse one guard for business work, incoming delivery and live configuration. The default preview guarantee ends at the protected region.

| Check | Expected outcome |
|---|---|
| Run with and without the configurator. Switch tools while a panel is open and during an application operation. | Protection is independent of the tools. The host controls each change. |
| Select a calendar date or list item during acquisition, operation, release and dismissal. Attach a late panel or remove a form. | A protected panel cannot mutate the record. Dismissal and teardown leave no stale ownership. Other forms remain usable. |
| Unlock before an external panel finishes closing. Try a click with `aria-expanded` set to false, omitted and removed on Escape. Then hide the panel or explicitly reopen it. | The visible closing panel remains inert in all three cases. Protection ends on hide or a new explicit expansion. The reopened panel accepts a click. |
| Compare permissive delivery and a host that defers while typing, searching or saving. | The host chooses the safe point. Generic panel protection makes no input or delivery decision. |
| Save or cancel a preview with a newer revision held by the host. | Layout tools stay usable. The new revision requires a separate application decision and explicit request. |

### Business operations with external popups

[EXP-012 comparison](experiments/EXP-012-business-popups.md) · [Editor readiness](scope-and-architecture.md#editor-readiness)

These are Layer 4 integration checks. The host chooses how to protect business actions and may reuse generic protection independently of personalization.

| Check | Expected outcome |
|---|---|
| Keep a calendar or filtered list open. Submit by keyboard, standard submit and API. Inject a selection at acquisition, during work and just before unlock. | The application can refuse before starting or protect the full interval. A late selection cannot reach the locked editor. Visible selection, draft, callbacks and saved record agree. |
| Delay a panel until the lock is active. Reattach a real panel and select in the same browser turn. | Protection follows the owning form and covers the first event. Other forms and independent locks remain untouched. |
| Reject or cancel a delayed operation with unsaved edits. Reject Discard of an incomplete date. | No write occurs. Preserve the draft, raw input, filter and validation. A valid retry succeeds exactly once. |
| Navigate, replace the record, remove the form or receive a layout while work is outstanding. Fail and retry startup. | Old results never affect the replacement. No unsafe operation starts. Apply the layout at an eligible business boundary. The surviving controls remain usable. |

### Incoming layout readiness

[WEB-008 and WEB-060](sivas-web-requirements.md) · [EXP-010 comparison](experiments/EXP-010-layout-readiness.md) · [EXP-011 continuous editing](experiments/EXP-011-continuous-editing.md) · [Explicit delivery](scope-and-architecture.md#incoming-layout-readiness)

| Check | Expected outcome |
|---|---|
| Apply a layout with and without the configurator. Compare an integrated form and standalone session. | An accepted request completes after presentation. No preview permission callback, automatic business check, editor registration, prompt or layout Save. |
| Receive a new preference during a record operation, change the draft policy and rerender. Reopen the same screen. | The current form stays unchanged. Its next initialization reads the latest applicable preference. No permission toggle, unlock or completion initiates a layout change. |
| Initiate **Apply now**, then replace the stored preference during acquisition and again during release. | Only the chosen snapshot is submitted. The next initialization reads the latest preference even when it reuses an earlier document instance. |
| Send revisions 1, 2 and a late 1 to an application that defers while editing. Finish a paused Save. | The host retains the relevant revision for this scope. Completion alone applies nothing. Explicitly delivering 2 applies it once. |
| Attempt delivery and a structural change during preview. Save or cancel, wait, then issue a fresh request. | Competing requests report refusal. No deferred mutation on exit. Only the fresh request changes the layout. |
| Leave unsaved data and a validation error. Compare a host that permits delivery with one that waits until editing finishes. | The host decides whether to call. The renderer never infers eligibility. Only the application can promise to preserve transient text. |
| In a strict application, try editing or starting a business operation during delivery and presentation. Repeat with an open detached popup. | The host covers the entire interval, including any external panel. No preview guard is needed for delivery. |
| Replace the record or preference scope, navigate away or dispose during presentation. Deliver a late reply. | No obsolete operation changes the replacement, resumes navigation or carries a queued revision into another scope. |
| Fail presentation and retry recovery. Retire a failed screen while another operation waits. | Report the failure separately from a busy refusal. Only live operations retain Retry. No duplicate layout publication, business callback or spontaneous delivery. |

### Personalizer UI

[EXP-006 plan](proposals/EXP-006-optional-configurator.md) · FEAT-007

| Case | Expected result |
|---|---|
| WEB-060 · Cold-start two forms without add-ons. Make the preview script unavailable. | No add-on assembly or assets. No request for preview isolation. Browser IDs and labels are independent. Initial preferences, editing, explicit runtime delivery and submission work on both forms. |
| WEB-060, WEB-062 · Mount two copies with different opt-ins | Only the enabled instance offers editing. Toggle controls at rest without remounting business fields. Remove the editor during acquisition or preview. Retire obsolete requests and release locks. No delivery starts automatically. |
| WEB-061 · Drive a minimal replacement through the public contract | Observe the resolved layout and capabilities, request entry, edit, reset, cancel and save. Respect the same layout lock, stale action checks and authorized JSON callback. Neither UI uses privileged access. |
| WEB-062 · Run the opted-in EXP-005 cases | Preserve toolbar, keyboard and pointer selection, panel, resize, reorder, moves, export, replay, host policies and isolation across remounts on both editor paths. |

### EXP-006 audit regressions

| Risk | Required observation |
|---|---|
| A late command acts on a later preview | Capture Save, Cancel and Reset during preview A. End A, start B on the same form and issue each old command. B stays active with its own width and no writes. Fresh commands work. |
| A withdrawal callback saves local changes | Try a synchronous Save from a view subscriber during removal, replacement and disposal. No layout is accepted or published. A different editor can start cleanly. |
| An incoming layout interrupts application work | Remove the editor while Layer 4 holds a newer revision. The entry layout returns. The new revision applies only on a fresh delivery, without a layout write. |
| A host decision outlives the editor | Remove the editor while the application dialog is open. The host handles its dialog. No expired command or application completion can revive the old preview. |
| The UI relies on incidental markup | Discover targets by the [DOM contract](scope-and-architecture.md#layout-dom-contract) within one form. Select a field and resize it by keyboard without relying on presentation classes. |
| Controls mislead or lose focus | Disable Reset during conflicting layout work. With two compact editors, keep IDs unique, reach preview actions by Tab, restore focus on both exits and retain rejection feedback when a target disappears. |

## Deferred scope

[FEAT-008](sivas-web-requirements.md#deferred) has no delivery gate in this iteration. Application visibility and access changes remain part of the checks above.
