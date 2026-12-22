# Requirements and acceptance

MVP 01 delivers FEAT-001 through FEAT-007. The requirements apply to the current form lifecycle and all shipping consumers. For run commands and recorded coverage, see the [verification guide](verification.md). For contract details and examples, see the [architecture](architecture.md), [integration guide](integration.md) and [JSON v1 specification](personalization-v1.md). See [open review findings](project-state.md#open-review-findings) for known gaps between these criteria and the implementation.

## Declarative component layout

**FEAT-001 · Applying a layout to a running form**

| ID | Requirement and acceptance |
|---|---|
| WEB-001 | Declare each field once. A personalizable field has a stable ID unique within the screen and optional defaults and restrictions. After a move, identity and settings still trace to that declaration. An unnamed field stays fixed and usable. JSON cannot address its internal identity. |
| WEB-002 | With no preferences, render each available field once with its declared parent, order, width and label. |
| WEB-003 | Width is a percentage of the resolved group's available width. Automatic sizing remains available as an application default. A 50% field takes half the space in differently sized groups. Apply the effective inherited bounds and destination width rules below. |
| WEB-004 | Request a one-based slot within the destination. Resolve placement before filtering temporarily hidden fields. From A B C D, put D in slot 2, then hide and show A. Expect A D B C, D B C, then A D B C. Visual and DOM order agree. Tab and Shift+Tab follow that order among focusable controls. |
| WEB-005 | Move a field only between eligible groups in its original section. Its label, editor, help and validation display move together. After a move, a validation error appears only at the new location and clears on correction. |
| WEB-006 | The application restricts resize, reorder and move independently. An explicit inherited veto wins. Unset ancestors allow a field to opt in. Fixed residents keep their slots where possible. If movement is permitted and reorder is vetoed, the field uses the default incoming position. |
| WEB-007 | Apply different JSON v1 preferences to the same markup. Persist deviations from current application defaults. A width-only preference follows the field's default parent after a developer changes that parent. |
| WEB-008 | Store the latest applicable external preference per scope for the next initialization. Rerenders and replacement of only the edit context leave the mounted layout alone. A fresh explicit request can update an open form without resetting the record or publishing layout Save. Layer 2 reports the result and discards refused requests. See [explicit delivery](#explicit-delivery). |
| WEB-009 | Layer 4 establishes and maintains readiness. Layer 2 exposes personalization state, protects direct business interaction and submission during preview and accepts or cancels layout changes only. See [personalization mode](#personalization-mode). |
| WEB-010 | Application visibility, access, read-only and validation rules remain in force. Revoke a visible field immediately even during preview. Cancel cannot restore access. A reauthorized field renders once with current values. |
| WEB-011 | Keep the form usable with missing references, competing positions or invalid dimensions. Preserve the source dataset, apply independent compatible changes and report skips once at the owning scope. An unreadable or unsupported document uses defaults, and a later valid layout still applies. Duplicate developer IDs and contradictory declaration bounds fail explicitly in development. |
| WEB-012 | Reset previews current default parents, order and widths. From a nondefault starting layout, edit, Reset and Cancel to restore entry preferences subject to current restrictions. Repeat with Save to accept defaults with no overrides. The record and application rules stay intact. |
| WEB-013 | Resize, reorder and move native Blazor and Radzen fields with the same declarations, preference format and constraint rules. Vendor personalization and page-specific rendering logic are unnecessary. |

Check these resolution cases against the same declarations used for export and replay.

| Scenario | Expected result |
|---|---|
| Move a field from 75% to a group capped at 50%, then back. Try disjoint width ranges and a destination resize veto. | A compatible move caps at 50% and returns to 75% without rewriting the request. Disjoint ranges reject the move. A destination resize veto also rejects a move that would require resizing the protected default. |
| Request 40% and a move to a group capped at 50% that vetoes resizing. Use defaults of 75% and 45%. | At 75%, the move fails and 40% applies at home. At 45%, the move succeeds at 45% and reports a suppressed override. After lifting the veto, replay the original request and both move at 40%. |
| Move an automatic-width field into a group capped at 50%. Repeat with a declared guarantee of 25–45%. | Reject the first move with a diagnostic. Accept the second while preserving automatic sizing. |
| Reserve B at slot 2 in A B C D and move D first. In a separate run, fix D and move A and B out of the group. | Expect D B A C in the first case and C D in the second. Fixed items preserve relative order when the group contracts. An explicit order targeting B's fixed slot is blocked. |
| In two sections, let one own Carrier. Include an unknown field, try a cross-section move and try a destination with `CanReceive=false`. Batch declaration changes and trigger an unchanged rerender from a handler. | Only the owner applies the change. Unknown field diagnostics belong to the screen. A rejected move is reported once at the source without a duplicate editor. Each completed batch or dataset switch resolves once and each attached section handler receives one local result. An unchanged rerender or an ordinary value edit causes no new resolution. |
| Hide an authorized field and change placement through preferences while it stays declared. Show it or reopen the form on a different record. | The logical slot remains available to the resolver. Hidden fields cannot be edited in the configurator. The visible editor uses the current record's values and validation and fires no edit callback because of its placement. |
| Try an invalid width, two requests for the same slot, a blocked slot and a slot beyond group size. | Earlier declarations win equal slot requests independently of JSON key order. Valid siblings still apply. The selected field appears once and constraints hold. |
| Reuse the same dataset after removing a field or group, adding a field or tightening a constraint. | Stale or now-prohibited requests produce diagnostics. A still-valid independent change on the affected field applies. Compare the original input before and after each run. |

[Core checks](../checks/Sivas.Personalization.Core.Checks/) · [Registration and dataset checks](../checks/Configurator/browser.cjs) · [Form lifecycle checks](../checks/Reference/lifecycle.cjs)

## Interactive resizing

**FEAT-002**

| ID | Requirement and acceptance |
|---|---|
| WEB-014 | Reserve the full-height rightmost 8 CSS px of an eligible field for resize in preview. At rest the strip blends into the field. Hover at its top, middle and bottom for a visible edge highlight and `ew-resize` cursor. Just outside the strip or under a resize veto, neither appears. |
| WEB-015 | Resize horizontally by pointer or arrow-key shortcut. Press the edge and move 4 CSS px, then 5 CSS px. Only at 5 CSS px does resize begin. |
| WEB-016 | Preview the changing width and display its percentage during the gesture. |
| WEB-017 | Measure against the current group. The default fine adjustment is one percentage point and remains available with planned snapping. Process repeated keys in order while a step is pending. Clamp each step before the next and preserve untouched v1 precision. |
| WEB-018 | Enforce effective minimum, maximum and inherited resize permission throughout a gesture or panel edit, including destination limits. Revoke permission mid-gesture and confirm a late release cannot reapply the edit. |
| WEB-019 | Default to natural wrapping. Enlarge a field until its neighbor wraps, then shrink it. The neighbors retain their configured widths and logical order. |
| WEB-020 | Reset width independently to the application default, subject to current limits. An automatic field begins a drag at its rendered width without a jump. Cancelling leaves it automatic, finishing sets a percentage and resetting restores automatic sizing. |
| WEB-021 | Include width in live preview, Save, Cancel and whole-layout Reset. Escape during a gesture restores its starting width and retains prior preview edits. Layout Cancel restores the entry preferences. |
| WEB-022 | Export a changed width as a v1 deviation. Keep independent placement and other requests intact. |

Drag Quantity from 75% to 40%, then adjust to 41% and back with the keyboard. Repeat after changing the group's rendered width, past a 25% minimum and against a destination capped at 50%. Rapid and paced key sequences must agree. From 50%, pause the start reply and press Alt+Right then Alt+Left. Those steps cancel. An additional Alt+Right during completion reaches 51%, keeps focus and exports 51%. At 99.5% with a 100% maximum, two increases followed by a decrease reach 99%. At 25.5% with a 25% minimum, the reverse sequence reaches 26%. Repeat near 100% with `99.99999999999999999999999999` and inspect the exact JSON number before JavaScript conversion. Run 100 resize cycles between known widths to check for drift, duplicate editors, orphan indicators and business callbacks.

In the receiving checklist, refuse 1% for Inspector, accept 40% and replay it before and after a group move. At 1280 and 390 CSS px, keep the input at least 90 CSS px wide, inside its slot and free of overlap. For Delivery date, refuse 25%, accept 40% and replay with both adapters at 320, 375, 390, 821 and 1440 CSS px. Keep the date input inside its slot with room for its text and at least 70 CSS px of usable width. Verify calendar restrictions persist through Save and Cancel.

[Resize checks](../checks/Configurator/resize.cjs) · [Gesture checks](../checks/Configurator/gestures.cjs) · [Reference geometry checks](../checks/Reference/browser.cjs)

## Interactive reordering

**FEAT-003**

| ID | Requirement and acceptance |
|---|---|
| WEB-023 | An eligible reorder or move begins at 5 CSS px of pointer travel from the press on the field body. When resize is available the body excludes the resize strip. With resizing vetoed the right edge also starts reorder. |
| WEB-024 | Support pointer and keyboard reordering in the group. Move D before B in A B C D. Both inputs produce A D B C and replay keeps that order. |
| WEB-025 | Show a live insertion indicator at the intended slot. Moving the indicator and cancelling leaves the previous sequence and working preferences intact and clears the indicator. |
| WEB-026 | Honor inherited constraints, fixed residents and temporarily hidden slots. Fix B and move C first in A B C D to get C B A D. B cannot move or be displaced. Temporarily hiding A leaves its slot reserved. |
| WEB-027 | After Save, visual order, DOM order, Tab and Shift+Tab agree among available controls. |

[Reorder checks](../checks/Configurator/reorder.cjs)

## Movement between groups

**FEAT-004**

| ID | Requirement and acceptance |
|---|---|
| WEB-028 | Drag a field to a permitted group in its original section. An eligible empty group accepts it at slot 1. |
| WEB-029 | Distinguish eligible and prohibited targets visually. A rejected or excluded destination cannot accept a drop. Unauthorized groups and their content stay unavailable. |
| WEB-030 | Preview resulting placement and effective width before drop. Move Quantity from Details at 75% to Shipping with a 50% cap, then back. Preview and drop show 50% in Shipping and 75% on return. |
| WEB-031 | Respect the field's movement and allowed destination rules, group acceptance, reorder vetoes, protected arrivals and width compatibility. If B may move to D E but cannot reorder, it arrives as D E B. With A and B protected from reorder, move A to a group containing C with dormant order 3. Refuse B's arrival when it would reverse A and B. Explain the refusal, restore a delayed selection to B's effective group and leave legal moves available. |
| WEB-032 | Move label, editor, help and validation as one unit. After Save, correction, normal submission and callbacks work once at the new location. |

[Move checks](../checks/Configurator/move.cjs)

## Live configuration panel

**FEAT-005**

| ID | Requirement and acceptance |
|---|---|
| WEB-033 | A click anywhere in an eligible field's hitbox selects it, including on the resize edge. A click or travel below 5 CSS px changes no layout property. |
| WEB-034 | Hover outlines the field. Selection highlights both the field and its current group. |
| WEB-035 | Show the selected field's application defaults and current effective configuration. Prefer labels and group titles to technical keys. |
| WEB-036 | Offer precise controls for percentage width, one-based position and destination group. A constrained destination shows the effective width. |
| WEB-037 | Disable prohibited settings and explain the restrictions. Every offered insertion must succeed against the current declarations and preferences. Verify by applying and replaying each choice, including unavailable destinations and dormant sibling orders. A refused edit leaves the last valid preview and selected destination in agreement. |
| WEB-038 | Direct and panel edits stay synchronized in both directions. Change selection and return to see prior edits retained. Equivalent edits from either path give the same resolution. |
| WEB-039 | Reset one property or all requests on the selected field. In the Combined layout, resetting Quantity's width leaves its Shipping placement and order and shows the default capped at 50%. Resetting Quantity as a whole clears its requests, repairs the group it left and preserves Carrier and unrelated requests. If the move home reactivates a sibling's saved order, keep that order and a different sibling's dormant destination in the working document. Export replays the effective order. Repeating Reset has no further effect. |

[Selection checks](../checks/Configurator/configurator.cjs) · [Panel checks](../checks/Configurator/panel.cjs) · [Core edit checks](../checks/Sivas.Personalization.Core.Checks/EditChecks.cs)

## Configuration generation

**FEAT-006**

| ID | Requirement and acceptance |
|---|---|
| WEB-040 | Maintain editable preferences throughout a personalization session. From defaults, set Quantity to 40%, then back to 75%. The width deviation appears, then disappears. |
| WEB-041 | Export authorized JSON v1 that replays the layout on current declarations. Keep permitted capped width requests, omit vetoed widths, and omit losing, blocked and out-of-range orders. A rejected move drops destination and dependent order but preserves a valid independent width. |
| WEB-042 | Show generated JSON live in the demonstration as completed edits change the layout. |
| WEB-043 | Editing one property keeps unrelated working requests. Preserve the original input separately from the authorized export, including when a later declaration could make a previously suppressed request valid. |
| WEB-044 | Export and reapply the same document without format conversion. Combine width, order and group changes, then export, apply to a fresh screen, export again and replay. Effective widths, placement and order match the preview. |

For export, replay a 40% request on a 45% default moved to a group that accepts the default but vetoes resizing. The saved move omits the width. After permission returns, only the original document restores 40%. Preserve an allowed 60% request temporarily capped at 50%. If a move is rejected, retain only the valid independent width and any other independent requests. With B fixed in A B C, export C first and replay C B A. An automatic field without an override stays automatic. Repeat and reverse edits to check for redundant overrides or drift. A whole-layout Reset previews `{"version":1,"components":{}}`. Save accepts that document and Cancel restores the entry preferences.

JSON widths are greater than zero and at most 100. They must be exactly representable with a 96-bit coefficient and decimal scale 0–28. Accept equivalent numeric spellings, including `1e-28`, and reject a value requiring rounding such as `1e-29`. Orders must be whole numbers from 1 through `2147483647`. A value of `2147483648` produces `InvalidProperty`. An encodable order past the group size produces `OrderOutOfRange`. Count the root as depth 1. Depth 64 is permitted and depth 65 yields `InvalidDocument` and defaults, including when the extra nesting is in an unknown property.

[JSON v1](personalization-v1.md) · [Core JSON checks](../checks/Sivas.Personalization.Core.Checks/JsonChecks.cs) · [Browser export checks](../checks/Configurator/export.cjs) · [Mixed edits](../checks/Configurator/mixed.cjs)

## Personalization mode

**FEAT-007**

| ID | Requirement and acceptance |
|---|---|
| WEB-045 | Blazor owns preview and exposes state per screen. The editor owns selection and gestures. Default and replacement editors share form isolation. With two mounted forms, state, selection, commands and isolation stay with the owner. |
| WEB-046 | The default editor offers Personalize, Save layout, Cancel and Reset. Save accepts the session's edits together and Cancel returns to entry preferences under current rules. Disable Reset during conflicting work, including a Save awaiting fresh declarations, and refuse a Reset already in transit. |
| WEB-047 | Check current permission and enforce interaction isolation on every entry path. Cover toolbar, keyboard shortcut, Reset outside preview, presets, imports and replacement editors. A layout command never submits, validates, saves or discards the business record, starts navigation or replays its callbacks. |
| WEB-048 | Serialize conflicting actions. Interrupt acquisition, completion and cancellation of a gesture and recover without applying the gesture twice or losing earlier preview edits. |
| WEB-049 | Check current declarations and permissions when processing a gesture or command. A removed selection, revoked access, changed bound or late reply cannot mutate the latest preview with obsolete rules. |
| WEB-050 | Use existing declarations for the configurator across native and Radzen editors without extra per-field markup or gesture handlers. |

Before entry, exercise pending text, a partial number, a validation error and a rejected integer such as `1.5` when the bound value is 7. The host chooses how to settle, preserve or abandon transient input. A move can remount an editor, so the host must settle any text it needs before permitting the move. Preview blocks direct typing, pasting, clicking business buttons and pressing Enter to submit while preserving layout controls. Programmatic changes, dispatched callbacks and detached panels remain application concerns. On exit, the accepted or restored layout is presented before isolation releases. A fresh edit, Tab, normal validation and submission then work once.

### Application integration

| ID | Requirement and acceptance |
|---|---|
| WEB-051 | Declaring, rendering, applying and visually editing layouts requires no application-specific JavaScript or interop. Applications choose their own readiness and external UI mechanisms. |
| WEB-052 | Configure components, IDs, defaults and restrictions through the public Blazor API. Inspect a second screen for duplicate layout declarations, switches and per-field handlers. The original declarations suffice. |
| WEB-053 | Layer 2 creates, maintains and disposes each screen's session and resources. Replace or dispose one of two screens during acquisition. Late replies cannot affect the new owner or the second screen. |
| WEB-054 | Layer 2 owns and serializes preview, layout Save, Cancel, Reset, explicit delivery and presentation within the mounted scope. Navigation is an application action independent of layout requests. |
| WEB-055 | Expose live personalization state from accepted entry before the first await through release. Obtain direct interaction and submit isolation before mutating preview. Attempt focus restoration, report technical failures and keep the form usable with a missing focus target. Retire Retry when its last waiting operation ends. |
| WEB-056 | Layer 4 owns readiness before and during the change, authorization, input and draft policy, callbacks, external panels, revision selection, record lifetime, business locks and operations, navigation and persistence. It chooses when work resumes. |
| WEB-057 | Reject stale commands and retire obsolete layout state, commands and completions. No old command can affect a replacement or start an operation, navigation or retry of refused work. |
| WEB-058 | Ordinary and custom screens use the same public layout contract with no manual render synchronization, per-field gesture or callback registration, business reservations or direct session management. Hosts may share policy. |
| WEB-059 | Native Blazor, Radzen and arbitrary content use the same layout mechanism. Standard Layer 3 adapters forward bindings and events directly. They require no editor attachment signal, callback tracking or popup protection. |

Delay or fail preview acquisition, presentation and release separately. Before browser isolation, the host prevents conflicting actions and can use the cancellable `sivas-before-layout` event for a final browser veto. A pre-isolation error leaves no unprotected preview change. Recovery finishes accepted work with no duplicate publication. Failed release remains recoverable even after the failed screen is replaced. A retired read no longer offers Retry. Replace the record or remove the tools while acquisition is paused, then focus a business field. Resuming the old request leaves the input, focus and permission callbacks alone. Hold a declaration refresh during layout Save. A snapshot edit from the publication callback reports unavailable and is refused, while the accepted Save publishes exactly once. Test explicit Cancel during the wait in a separate run.

Run delayed lookups and binding with strict and permissive policies. The host can allow a harmless outstanding task. It can wait, cancel, defer or ignore a conflicting business result. Complete callbacks during preview, after exit and after replacement, including overlapping requests finishing in reverse order. A result must be current when committed, regardless of preview state. A callback finishing on its own cannot trigger preview or delivery. Test an application-controlled setter as well as `@bind-Value:after` where assignment must be protected.

### SivasForm and dirty state

| ID | Requirement and acceptance |
|---|---|
| WEB-062 | `SivasForm` supplies one session, rendering and isolation alongside ordinary Blazor binding, validation and submission. Initial layout consumption and enabling tools are independent. Ordinary valid submit reaches the host once. Each accepted layout Save publishes authorized JSON once via `OnLayoutChanged` with zero business submissions. Cancel and explicit delivery publish no layout Save. The host persists accepted preferences and handles storage errors. |
| WEB-063 | A host requiring clean entry can offer Save, Discard and Keep editing. Exercise a slow or failed Save, a successful Save and explicit Discard. Only the chosen application action runs, failure leaves editing available and a later preview requires a fresh request. |
| WEB-064 | Hosts can use a custom dialog, batch decision or workflow. Replacing the record or removing the tools while it awaits a decision retires obsolete work. Layer 2 checks the synchronous `CanPersonalize` predicate when entering. A later decision requires a fresh command for the current scope. |
| WEB-065 | A host may refuse a clean record without a dialog or allow a modified record with validation errors. Omitting the predicate imposes no clean-record check. Refusal ends that request, leaves editing available and does not replay after permission changes. |
| WEB-066 | Require a current scope, exclusive layout work and working preview isolation. Distinguish application refusal, technical failure and busy or obsolete work. The framework consults neither editor attachment, validation, binding tasks, arbitrary callbacks nor detached popups to infer readiness. Recovery may finish an accepted operation. A refused operation needs a fresh request. |

In the reference order modal, focus starts on Keep editing, Tab stays in the dialog and Escape keeps the draft. Save and Discard require explicit choices. Background fields, navigation and detached calendars are inaccessible during the decision. A failed Save keeps the same record editable. A partial native date needs specific, correctable feedback. On the modified receiving checklist, use Save layout and Cancel in separate runs. Preserve the bound model and modified state without a business prompt, validation or write. The checklist and order keep independent layouts and records. Reject malformed imports without replacing a working layout.

[Reference lifecycle checks](../checks/Reference/lifecycle.cjs) · [Reference workflow checks](../checks/Reference/browser.cjs)

### Explicit delivery

Layer 4 controls external preference selection and readiness. Supply `Initial` once per mounted scope and keep its key stable as revisions arrive. For **Apply now**, capture the document before acquiring the application's lock, then call `TryApplyLayoutAsync` when safe. Hold any application protection through presentation. Successful delivery means the chosen layout is presented under current restrictions. Inspect individual override diagnostics separately. A busy, previewing, unmounted or replaced target refuses the request. Use a fresh request after refusal. A refused `TryUpdateStructureAsync` skips its action, and the host owns changes already made if the target is replaced mid-operation.

| Exercise | Pass condition |
|---|---|
| Apply explicitly with and without tools to integrated and standalone screens. Permit a dirty record with a validation error. | The host chooses eligibility. An accepted call completes after presentation. No preview permission callback, automatic business lock, prompt, validation or layout Save occurs. |
| Receive Dispatch on Shipment without tools. Continue editing and try Save, Discard and Keep editing. Repeat with Standard on a clean record. | The mounted form retains its layout. Reopening consumes the latest applicable preference. Receiving alone requires no browser lock. Access revocations still take effect immediately. |
| Deliver revisions 1, 2 and a late 1 to a host that defers while editing. Finish paused business Save. | The host retains revision 2 for that scope. Completion applies nothing. An explicit request can later present 2 once. |
| Start Apply now on Standard. Receive Dispatch during acquisition and Standard again during release. Repeat with another preference during unlock and during failed business validation. | Send only the originally chosen snapshot. Keep the latest stored preference for the next initialization, even if it reuses an earlier document instance. Changing draft permission applies nothing. |
| Attempt delivery or controlled structure change during preview. Save or Cancel and wait. Replace or dispose the target during presentation and return a late reply. | Competing work is refused and neither exit replays it. Only a fresh request against the live target changes layout. Late replies cannot mutate a new scope, resume navigation or carry a preference across scopes. |
| Try a business edit, operation or detached panel selection during explicit delivery on a strict screen. Fail presentation and retry. | Layer 4 covers the full interval. Recovery retains Retry only for live waiting operations. No duplicate layout publication, business callback or spontaneous delivery occurs. |

[Integration guide](integration.md) · [Reference workflow checks](../checks/Reference/browser.cjs)

### Personalizer UI

| ID | Requirement and acceptance |
|---|---|
| WEB-060 | Build and run without the default configurator or its assets. Cold-start two unprefixed forms with the preview module unavailable. Initial preferences, explicit delivery, browser IDs, labels, binding and submission still work. With tools enabled on only one form, only it offers preview. Toggle tooling at rest without remounting business fields. Removing tools during entry or preview cancels preview and retires commands. |
| WEB-061 | Default and alternate editors use the same public commands, layout and capabilities. Scope commands and DOM IDs to the owner, keep controls keyboard-accessible and attempt focus restoration on exit. Enforce current permission, edit availability and authorized export. Retire commands on exit, replacement and disposal before notifying subscribers. |

Drive a replacement editor through entry, edits, Reset, Cancel and Save. Capture Save, Cancel and Reset in preview A, open preview B and issue A's commands. B stays active with its own preferences and no publication. Try a synchronous Save from a view subscriber during tool withdrawal, replacement and disposal. The obsolete editor publishes nothing. Remove the editor during a host decision and with a newer preference held by the host. The host retires the decision, and the newer preference waits for a new initialization or explicit application. Locate the controls through the public DOM contract and test keyboard resizing, accessible names for labeled fields, groups and content, unique IDs across two compact editors, tab reachability, retained rejection feedback and focus restoration on both exits.

[Form lifecycle checks](../checks/Reference/lifecycle.cjs) · [Architecture](architecture.md)

## Architectural separation

| ID | Requirement and acceptance |
|---|---|
| WEB-067 | Follow the layer responsibilities in managed code, browser code, assets and saved layouts. The configurator and Layer 3 integrations adopt Layer 2 independently and use its public contracts. Replacing an adapter for existing capabilities requires no configurator changes. Core, Blazor and the configurator contain no vendor-specific types, selectors or calls. |
| WEB-069 | A plain .NET consumer can parse, resolve, inspect, edit and replay preferences using Core alone. Individual and bulk inspection, edit results and diagnostics agree with fresh resolution when declarations or preferences changed, a group was revoked or removed, or a stale, copied or manually constructed result was supplied. A previously valid no-op is rechecked. An original result matching both immutable inputs remains reusable. Core with Blazor supports generic rendering and explicit delivery. Adding only the configurator enables visual editing and export. |
| WEB-072 | Layer 2 owns rendering, layout state and technical recovery. Live configuration adds preview isolation and gestures. Only Layer 4 coordinates business callbacks and decides application readiness. The host may adopt PopupGuard independently to keep linked panels protected through dismissal, including panels that become visible during a lock or as it releases. |

Check the resolved project paths, transitive assemblies, Release DLLs, static assets and browser requests of the six isolated shipping consumers and the standalone configurator host. Project names alone cannot distinguish shipping code from the historical fixtures. Exercise Blazor alone, the configurator alone with Blazor, and each adapter with and without the configurator. Parse equivalent numbers and replay a 40% layout on trimmed numeric consumers with JSON reflection disabled. Assess native callback forwarding against the underlying component via the published probes. Use the [verification guide](verification.md) for the recorded coverage and remaining trim diagnostics.

[Dependency checks](../checks/WEB-067/dependencies.cjs) · [Browser consumers](../checks/WEB-067/browser.cjs) · [Core edit checks](../checks/Sivas.Personalization.Core.Checks/EditChecks.cs)

### Editor integration

| ID | Requirement and acceptance |
|---|---|
| WEB-068 | Use `SivasLayoutItem` for arbitrary content, or a thin wrapper for supported native Blazor and Radzen controls. A custom label, editor and validation message move as one item. The wrapper registers one item and preserves binding, validation, event completion and failures without an outer item or readiness registration. |
| WEB-070 | A standard wrapper registers one item and forwards parameters and callbacks, including ordinary `@bind-Value` and async `@bind-Value:after`. Inspect with tools on and off for direct task propagation and absence of additional personalization scripts, reflection-based event forwarding, lifecycle coordination or workflow logic. The control's own scripts may still load. |
| WEB-071 | Expose underlying parameters, events and templates alongside layout settings as a flat, strongly typed API. Compare omitted and explicit options, defaults, binding pairs, names and types at the tested version. A declaration using callbacks, templates, `WidthPercent` and `CanMove` compiles directly. The compiler rejects an incompatible typed layout value. |
| WEB-073 | Document any unavoidable wrapper difference with the affected version, rationale, API difference and regression. Demonstrate the original limitation and repeat the targeted check on upgrade. Keep adaptations in Layer 3. Readiness, business event suppression, popup policy and business input rules remain outside the wrapper. |

Run arbitrary, native, Radzen and mixed declarations. For text and date fields, use explicit IDs, anonymous fixed fields, duplicate keys in different forms and keys matching Reset, Discard, Save and a generated escape candidate. Labels target their own controls without firing commands. Generated IDs stay unique even when adding another unprefixed form above an active one, removing it and mounting it again. Match disabled and read-only states, field expressions, date options, parsing errors, custom messages and validation after relocation. Test typed and untyped event forwarding with input, blur, key, mouse, paste, pointer, touch and drop events. Preserve the underlying arguments, payload identity, completion and exceptions. Complete overlapping callbacks after replacement and verify the host discards obsolete results. Export a changed layout, replay it under the other adapter, edit another field and replay on the original. Both edits survive and the document has no vendor metadata.

Compare the wrapped Radzen DatePicker with the original in inline, lazy, disabled, read-only and keyboard modes. The wrapper adds no popup fallback, adaptation script or editor tracking. If the panel is unidentifiable, Layer 4 closes it, refuses the operation or provides effective protection.

[Native checks](../checks/Sivas.Personalization.Native.Checks/) · [Radzen checks](../checks/Sivas.Personalization.Radzen.Checks/) · [Architecture](architecture.md)

### Optional popup guard

The application can close detached date and list panels, refuse the action, or opt into PopupGuard with compatible trigger and panel relationships. Verify with neither add-on, the configurator only, PopupGuard only and both. The guard depends on Blazor and works without Layer 3. Only applications that opt in use its protection.

| Exercise | Pass condition |
|---|---|
| Open an external calendar or filtered list by pointer and keyboard. Start preview, explicit delivery or business work. Change the trigger link or role. | The host closes, protects or refuses before proceeding. An unsupported association cannot count as protected. In the reference guarded form preview, record Save and Apply now wait for protection, while preference receipt, navigation to other forms and the checklist remain available. |
| Delay or fail protection startup, lose the lock or unlock reply and retry. Interrupt both automatic unlock attempts and use Retry unlock. Try a second guard owner and fail focus restoration. | The host withholds affected actions until confirmed. Retry recovers one owner and leaves the form usable with at most one business write and no automatic navigation. Other forms and their locks remain independent. |
| Reveal a hidden linked panel by style alone under a lock, or reveal it in the same browser turn as release. Select during acquisition, operation, release and dismissal, including keyboard submission, normal submit and an API start. | Hidden panels receive no Escape. Dismiss once per opening and prevent activation from the first visible event through dismissal. Browser selection, draft, callbacks and committed record agree. |
| Release before the panel finishes closing, with `aria-expanded` false, omitted or removed on Escape. Let it hide by CSS animation, or explicitly reopen it after release. | A visible closing panel stays inert. Protection ends on hide or a new explicit expansion, which accepts normal interaction. |
| Pause preview acquisition and select or clear a date. Separately reject a delayed operation or a Discard of an incomplete date. | The order keeps the new date and the reference host refuses preview after the browser veto. Rejected record operations make no write and retain draft, raw input, filter and validation. A valid retry succeeds once. |
| Remove the guard or form while a panel is open or an operation is pending. Toggle tools at rest and during preview. Navigate or replace the record and complete an old callback. | The host preserves protection through dismissal or refuses the switch. Teardown leaves no stale panel ownership. Obsolete application results cannot affect the replacement. |

[PopupGuard usage](../src/Sivas.Personalization.PopupGuard/README.md) · [Reference workflow checks](../checks/Reference/browser.cjs)

### Application input rules

| ID | Requirement and acceptance |
|---|---|
| WEB-074 | Layer 4 decides completeness, normalization, parsing and validation even when a shared application component implements the rule. Layers 1–3 preserve those decisions. Layer 3 forwards values and reported state. Layer 2 does not inspect business input to authorize layout changes. A wrapper exception cannot add application input rules. |

Type `2026-1` into a Radzen date control under the same settings as the original component. If the underlying control normalizes the date, the wrapper forwards the same value and events. Repeat with a Layer 4 control that rejects the text before normalization. The application owns the error and raw-text policy. Test refusal, then allow technically safe preview with the error present. Preview itself performs no parsing, validation, error correction or record commit.

## Planned sizing

Both requirements are agreed future Layer 2 work. WEB-003 and JSON v1 continue to express width relative to the resolved group. Grid coordinates, spans and breakpoints stay out of preference JSON. Layer 4 chooses the grid divisions, breakpoint and suitable limits. The configurator converts each selected snap point once to a deterministic v1 percentage and shows the value it will apply. The renderer preserves editor identity and width limits while stacking. The tools distinguish stored width from rendered size. Layer 3 needs no grid-specific adaptation.

| ID | Planned requirement and acceptance |
|---|---|
| WEB-075 | **FEAT-002 · Optional grid snapping.** Let the application enable a configurable alignment grid in the configurator. Offer permitted pointer and keyboard snap points for the current group plus precise percentage input and fine steps. Default to off. Obey WEB-017 and WEB-018, and never round an untouched request or alter a neighbor's width. |
| WEB-076 | **FEAT-001 · Responsive form layout.** Let the application opt into stacking at a container breakpoint with or without tools. Preserve visual, logical and tab order, visibility, restrictions, values, messages and focus. Reflow changes no preference and widening restores current resolved widths. |

- For WEB-075, turn on a 12-column guide for a saved 40% width with a 40–50% range. Enabling changes no width. Four columns are unavailable, six give 50%, and fine adjustment or numeric entry can still select 40%. With a wider permitted range, request a third of the group, resize the container and replay the v1 percentage repeatedly. Replay is stable. Move to a narrower group, revoke permissions and verify no illegal point appears. Cancel a gesture and cancel preview separately to restore their respective starting states.
- For WEB-076, resize just the containing panel across the breakpoint with a 40% field, an automatic field and a capped field. Repeat disabled and without tools. Stacking happens only where configured and widening restores the widths, including automatic sizing. Keep a field focused with a value and a validation error. Check order, reverse tab order and continued exclusion of hidden and unauthorized content. Resize during preview and repeat with a newly delivered layout. Reflow alone triggers no layout Save, JSON change or business callback. On widening, the latest permitted preferences and geometry govern.

## Deferred

**FEAT-008 · User-controlled visibility.** Application hiding, authorization, read-only rules and reserved slots still apply. Revisit user hide and restore when preference format and eligibility for required and restricted fields enter scope.

Vertical or multi-field resizing, alignment to neighboring edges, undo/redo history, touch-specific refinements, persistent preference storage, user management, shared or named layouts, dynamic creation of fields or containers, data-grid personalization and performance optimization are outside MVP 01. The four-layer reference uses local records and in-memory preferences. Production SIVAS workflows, broader editor coverage and other deployment modes need their own acceptance.

## Relationship to SIVAS Standard

| Native check | Web scope |
|---|---|
| FM-03 and FC-09 | Respect conditional availability and access rules when fields move under WEB-010. |
| FM-02 | FEAT-007 keeps preview and acceptance in the layout session. The host owns business edits. |
| FM-05, DX-01 and DX-03 | FEAT-002 through FEAT-005 extend dataset checks to direct sizing and placement within the existing hierarchy. The panel provides an alternative to dragging. |
| DX-02 | The available-fields candidate is deferred as FEAT-008. |

The earlier ratings assessed narrower movement and sizing choices. Their estimates do not cover the full live configurator. Assess native parity independently against the native inventory's coverage rules. [Native inventory](reference/sivas-personalization-requirements.md) · [Web requirement ratings](reference/sivas-web-requirement-ratings.md)
