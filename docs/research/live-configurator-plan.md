# Layer 2 implementation plan · Live configurator

**Research · Six stages implemented · [Stage results and limits](experiments/EXP-003-live-configurator.md)**

The [agreed requirements](sivas-web-requirements.md#live-configurator) cover the three properties supported by [v1](proposals/personalization-v1.md). Build the panel and prove that its edits survive export before adding gestures. The [acceptance criteria](live-configurator-acceptance.md) define the outcomes. The following sequence preserves the plan committed at `365d947`. The results record the implementation and checks.

Extend the [EXP-003 order form](../../experiments/EXP-003/Components/Pages/Home.razor) in place. Keep its seven datasets as reproducible starting conditions. Use [the existing native and Radzen paths](verification-plan.md#implementation-sequence) and the [paired commits](verification-plan.md#implementation-overhead) for comparison. Record each stage’s evidence before proceeding.

**First deliverable** · [Select a locked field by pointer and keyboard](#1a-prove-selection-over-the-locked-form). Only the Blazor library, the experiment host and its browser checks need to change in stage 1. Start Core editing work in stage 2.

## Ownership and data flow

| Owner | Proposed change |
|---|---|
| Core | Keep v1, the [resolver](../../src/Sivas.Personalization.Core/LayoutResolver.cs) and its conflict rules authoritative. Supply a small immutable operation for editing known requests and a way to inspect effective constraints. Keep UI state and pointer geometry in Blazor. |
| Blazor screen and session | Reuse [SivasScreen](../../src/Sivas.Personalization.Blazor/SivasScreen.razor.cs) and [PersonalizationSession](../../src/Sivas.Personalization.Blazor/PersonalizationSession.cs). Coordinate the entry preferences, current requests, resolved result, selected ID and at most one active gesture per screen. |
| Blazor configurator | Supply mode actions, selection highlights, field and edge hit areas, drop indicators and the property panel. Both panel and gestures use the same edit operations. |
| Application | Confirm and lock a clean record, handle business Save or Discard, enforce access and validation, and resume editing after presentation. Supply sample layouts and the experiment’s live JSON view. Keep the existing Radzen wrapper. |

### Component arrangement

Proposed component tree inside [Home](../../experiments/EXP-003/Components/Pages/Home.razor). All new components inherit its existing Interactive Server render mode.

```text
Home
├── Dataset selector and business prompts                         application
├── SivasConfigurator                                            Layer 2
│   ├── Mode toolbar
│   ├── Preview region
│   │   ├── ChildContent → fieldset → EditForm → SivasScreen      existing application markup
│   │   └── SelectionLayer → one button per visible named field
│   └── PropertyPanel                                            from stage 2
└── Experiment inspector and standalone section                   application
```

Wrap the existing form once. Keep the toolbar, overlay and panel **outside** the disabled fieldset and the `EditForm`. The [host guard](../../experiments/EXP-003/Components/Pages/Home.razor.js) makes the business region inert. Keep that protection intact. Leave each field, its binding and the existing [Radzen wrapper](../../experiments/EXP-003/Components/Vendor/SivasTextBox.razor) unchanged.

| Proposed unit | State and contract |
|---|---|
| `SivasConfigurator.razor` | Accept the existing session, host availability, form content and screen-level callbacks. Own a stable internal coordinator cascaded only into this configurator. Render the reusable controls alongside the form. |
| `SivasScreen.razor.cs` | Attach the current screen instance to the nearest coordinator. Supply an immutable view of the current declaration and resolved layout. Detach only the matching instance on disposal. A screen without a configurator keeps its current behavior. |
| `SelectionLayer.razor` and its collocated CSS and JS | Render keyed, focusable controls in resolved order. JS measures and positions them. The coordinator validates selection and stores the selected field ID. |
| `PropertyPanel.razor` | Receive one selected field’s defaults, requests, effective values and permitted operations. Emit edits and reset requests. Keep transient invalid input local to the panel. |
| `PersonalizationSession.cs` | Remain the single owner of accepted, preview and waiting preferences. A selection or pointer position never becomes a preference. |

The order form and isolated example in EXP-003 currently share `_layouts`. Scope selection by the mounted screen and edit session. Never use session identity alone, a document-wide field query or a global selection service.

### One path for edits

1. **Enter.** Use the existing clean-record check. Preserve the accepted preferences for Cancel. Start from the requested preferences, including still-relevant overrides that the current group temporarily constrains.
2. **Propose.** Identify the field and the action using the current declaration and preview. Capture the starting state for a gesture. A pointer preview can update local geometry without publishing a layout on every movement.
3. **Validate.** Check the screen, field and destination again on completion. Discard a stale operation after a relevant declaration, permission, record or session change. Resolve a candidate with Core. A rejected interactive action leaves the last valid preview intact. Continue to apply the existing partial-recovery rules when loading external documents.
4. **Publish.** Apply one accepted change to the working preferences. Refresh the form, selection, panel and JSON from the same revision. Preserve declaration-order caching and [notification ownership](mvp-design.md#screen-ownership). Selection alone must not trigger layout resolution.
5. **Exit.** Escape abandons the current gesture. Layout Cancel restores entry preferences under current rules. Save accepts the completed edits together. Honor [waiting external updates](open-questions.md#personalization-mode) and release the host only when presentation is complete.

## Build sequence

### 1. Reusable mode and selection

[FEAT-007](live-configurator-acceptance.md#feat-007--reusable-personalization-mode) and the selection part of [FEAT-005](live-configurator-acceptance.md#feat-005--live-configuration-panel) · WEB-033–034, WEB-045–050

#### 1A. Prove selection over the locked form

Build the smallest working path in [the Blazor library](../../src/Sivas.Personalization.Blazor/) and wire it to the existing Personalize button in EXP-003. Start with the existing mode commands. Leave Core, JSON and the page’s field declarations alone.

1. Add the configurator boundary and a screen-local coordinator. Attach the main `SivasScreen` instance. On preview entry provide the latest presented field list even if entry keeps the same document. Project visible, authorized, named items in resolved order with their owning group keys. Include restricted fields for inspection. Use the stable ID as the initial accessible name if no display name is available.
2. In [screen publication](../../src/Sivas.Personalization.Blazor/SivasScreen.razor.cs), update that projection after the section presentations are queued and before awaiting external callbacks. Notify the selection layer only when its input changes. Do not rely on `OnResolved` for this work. An editor can remount without a new resolution.
3. Render a sibling overlay inside the same positioned region. Use native `type="button"` controls keyed by ID with pressed state and a visible focus outline. Pointer activation, Enter and Space select the same field. Highlight its wrapper and group. Let Tab traverse the controls without focusing an editor.
4. After rendering, pass region and overlay element references to the JS module. Match the existing [outlet](../../src/Sivas.Personalization.Blazor/SectionOutlet.razor) wrappers by `data-item` inside that region. Read the actual group element for the highlight, including unnamed groups. Hide targets until positioned. Recalculate on resize, captured scroll and relevant business subtree changes. Batch reads and writes per animation frame and keep overlay mutations out of the observed subtree.

**First checkpoint.** In Default, select Quantity by pointer and Carrier by keyboard. Repeat with the Radzen carrier and after scrolling and wrapping. The form remains inert. Selection must leave business values, callbacks, submissions, preferences, resolution and order-read counts unchanged. Resolve [Q-015](open-questions.md#live-configurator) here before adding edit commands.

#### 1B. Coordinate entry and exit

Extract the toolbar and public mode operations only after 1A works. Route both the toolbar and host actions through the same transition. Keep the host’s existing dataset shortcuts as test inputs.

| Action | Transition and observable result |
|---|---|
| Enter or load a preset | Use the [existing guarded request](../../experiments/EXP-003/Components/Pages/Home.razor.cs) and `TryPreviewAsync`. Keep the request pending if the host offers business Save, Discard or Keep editing. Ignore competing requests while checking. Show selection controls only after entry succeeds. |
| Select or refresh | Keep selection local. Refresh the selection layer and panel without a parent render for each click. A valid selection follows its ID across a move or same-ID editor replacement. |
| Reset layout | Preview empty deviations through the same guarded path. Keep the entry snapshot available for Cancel. Preserve the experiment’s Default preset label. |
| Save or Cancel | Invalidate outstanding interactions, remove overlay controls and call `FinishPreview` once. Respect the latest deferred layout. The host waits for `WaitForPresentationAsync` and checks the current screen and preferences before unlocking. Restore keyboard access outside the removed overlay. |
| Incoming layout | Continue to use `ReceiveAsync` and the existing [safe-point policy](open-questions.md#personalization-mode). A waiting snapshot cannot initiate a gesture, settle business edits or interrupt a preview. |

Keep business validation, pending-save state, record replacement and the [browser guard](../../experiments/EXP-003/Components/Pages/Home.razor.js) in the host. A toolbar command goes up once. The new session state comes back down through parameters. Avoid a change callback on every screen publication, which would trigger another registration pass.

#### 1C. Reject stale actions and verify cleanup

- Track the attached screen, edit session and a preview generation. Invalidate prior work on exit, replacement and disposal. Reject actions while a newer presentation is pending. Recheck the target against current permissions and the latest presented snapshot before accepting it. Use [registry revisions](../../src/Sivas.Personalization.Blazor/Registration.cs) for pending reads only. An ordinary unchanged rerender must not restart selection.
- Clear a confirmed revoked or removed target during pruning, even when a browser order read is outstanding. If the DOM temporarily loses an editor, hide its button until remapping finishes. Retain the ID only while the current declaration still permits selection. Regranting access must not revive a cleared selection.
- On exit or detachment cancel scheduled frames, disconnect observers and remove listeners. Release JS references on disposal and tolerate circuit loss. A delayed reply from an old screen cannot affect its replacement.

**Stage 1 exit.** Pass the first checkpoint and the existing [clean-entry and exit checks](acceptance-criteria.md#personalization-mode-checks). Hold a marker read, revoke the selected field, release the read and regrant. Switch carrier implementation, replace a record and try two independent screens with the same IDs. Verify no stale highlight, duplicate buttons, callbacks or observer activity after exit. Repeat the conflict checks with real gestures in stages 4–6.

### 2. Property panel and edit operations

[FEAT-005](live-configurator-acceptance.md#feat-005--live-configuration-panel) · WEB-035–039, WEB-040

#### 2A. Establish a shared edit operation

Add an immutable edit operation in [Core](../../src/Sivas.Personalization.Core/) and a thin dispatcher on the attached Blazor screen. Reuse [LayoutRules](../../src/Sivas.Personalization.Core/LayoutRules.cs) and the resolver for eligibility, effective bounds, vetoes and reasons. Keep the existing JSON reader tolerant of invalid external input. Reject an invalid interactive request before replacing the current preview.

| Proposed operation | Behavior |
|---|---|
| Inspect a field | Return defaults, requested and effective values, permitted actions, bounds, target groups and restriction reasons for a visible authorized ID. A restricted field can still explain why a control is disabled. |
| Set or reset width | Change only `widthPercent`. Reset removes the request. The destination may still narrow the displayed width. Automatic sizing remains automatic until an explicit resize completes. |
| Set position or move | Take a one-based logical position or a destination with optional position. When the destination changes, clear the old group’s slot request unless a new position was supplied. Honor the existing rule for arrivals that cannot reorder. |
| Reset property or field | Remove the selected request, or the whole field entry. Drop an empty entry. Preserve independent settings and re-evaluate any position tied to a changed destination. |

Return the candidate preferences and resolved result, or a rejection explaining the constraint. Blazor checks the current preview and declaration before accepting a candidate. Publish one final result to the screen and its sections. Trial resolutions must never reach host callbacks. Keep the UI, JS and Radzen types out of Core.

#### 2B. Prove the panel path with width first

1. Bind the read-only selection model to `PropertyPanel`. Show the requested width separately when the effective width is constrained.
2. Connect width and width reset. Keep unaccepted text in the panel. Submit a complete value through the dispatcher. Refresh the screen and panel together on acceptance. Enter in a panel input cannot submit the business form.
3. Address the cache before adding more actions. [Personalization](../../src/Sivas.Personalization.Core/Personalization.cs) currently has an internal constructor. An immutable edit can retain the original `SourceJson` while changing `Components`. Extend the equivalence used by `SivasScreen.Displays` to compare actual requests as well as source and diagnostics, with a fast path for identical instances. Check a changed request with the same source, an equivalent reapplication and the existing empty-versus-invalid-null case.
4. Update the [host’s preset name and reapply paths](../../experiments/EXP-003/Components/Pages/Home.razor.cs). Use a safe custom-layout label when edited requests no longer match a preset. Reapply the current requests rather than reparsing the original source. Keep a preset load distinct from an edit.

#### 2C. Add position, group and reset commands

Plan a move against the resulting membership first. Use the existing [slot rules](mvp-design.md#fixed-residents) to reserve fixed residents and include temporarily hidden members in the sequence. Remove the selected item from the movable sequence and insert it at the intended legal slot, preserving relative order among unaffected siblings.

Start with the selected field’s request. Resolve it and compare the affected groups with the intended sequence. If earlier explicit slots conflict, adjust only displaced placement requests, then remove redundant requests where replay preserves the result. Reject an unrepresentable result without changing the prior preview. Leave unrelated widths, groups and sections untouched.

**Distinguishing case.** From A B C D put D second, then put C second. Expect A C D B. Setting C to 2 while leaving a competing D at 2 can produce a different order. Check the full sequence and absence of a new collision. Also retain a necessary default-slot reservation such as B at 2 when C moves first in A B C.

**Stage 2 exit.** Reproduce the resize, reorder, permitted move and both reset scopes using only the panel. Exercise a veto, stale selection, empty group, fixed slot and repeated edits. Check precise order and unchanged unrelated requests. Close [Q-016](open-questions.md#live-configurator) with the export replay in stage 3.

### 3. Generate, export and reapply preferences

[FEAT-006](live-configurator-acceptance.md#feat-006--configuration-generation) · WEB-040–044, WEB-022

1. **Separate source, working state and export.** Keep the original document unchanged for diagnostics. Keep the entry preferences separately for Cancel. Retain all recognized requests in the session, including temporarily unavailable ones. Generate the current authorized deviations with [PersonalizationJson.Write](../../src/Sivas.Personalization.Core/PersonalizationJson.cs). The exported projection must never become the backing store for the next field edit.
2. **Wire the experiment.** Refresh a read-only generated JSON view after a completed edit or a declaration change affecting export. Keep the source view distinct. Start with a text box for copying generated v1 and a separate explicit load action. Route reapplication through the existing reader and clean-entry checks. Never load a partially typed document automatically.
3. **Prove replay.** For the same declaration, compare a fresh resolution of the export against independently expected IDs, membership, order, effective widths and temporary visibility. Check the session separately by revoking and restoring an unrelated field. The authorized export must omit it while unavailable. Unknown source properties stay in the original document. Durable merging is outside this iteration.

**Stage 3 exit.** Pass the JSON cases, including Combined, Outdated, a temporary restriction, a necessary slot reservation and whole-layout reset. Repeat an edit and its inverse. Verify Cancel leaves the entry document intact and Save keeps the working configuration for the session. Record [Q-017](open-questions.md#live-configurator) evidence before introducing drag behavior.

### Shared gesture handling for stages 4–6

Keep gesture state local to the configurator. Extend the selection layer module for pointer handling and report completed actions through the same screen coordinator. At start capture the interaction ID, current screen and preview generation, field, starting value and applicable limits or destinations. Use the browser for pointer capture, hit testing and animation-frame feedback. Send one completed intent to the same dispatcher as the panel. Keep keyboard actions available through the same rules.

Only one gesture may be active. On Escape, pointer cancellation, lost capture, invalidation or exit, clear provisional geometry and indicators and invalidate the interaction ID. Reject a late completion or a second submission of the same ID. A stale cancellation must not roll back a newer accepted edit.

### 4. Direct resizing

[FEAT-002](live-configurator-acceptance.md#feat-002--interactive-resizing) · WEB-014–022

1. Connect the right edge and arrow keys to the panel’s width operation. Measure the wrapper and its current field container using the same boxes as the [width checks](../../checks/EXP-003/browser.cjs). Start automatic sizing at the rendered width. A click without movement leaves the width request unchanged.
2. Convert the change in width to percentage points of the current group. Apply one-point steps and clamp to the effective range, including fractional limits. Keep untouched decimal requests exact. Show the live value and allow natural reflow. Clear the temporary width when Blazor presents the accepted result or the gesture is cancelled.
3. Check both the 75% default in Details and the narrower Shipping group. Reset after a move and confirm a temporary 50% cap does not become an explicit override.

**Exit check.** Compare drag, keyboard and panel outcomes, including the 25% and 50% boundaries, automatic reset, responsive wrapping, revocation and 100 resize cycles. Verify no per-move server call, stale handler or unrelated width change.

### 5. Direct reordering

[FEAT-003](live-configurator-acceptance.md#feat-003--interactive-reordering) · WEB-023–027

1. Connect keyboard moves to the panel’s placement operation. Derive a map from visible insertion points to permitted logical slots, carrying fixed and hidden slots through the calculation.
2. Use that map for hit testing on wrapped rows. Show a provisional insertion line and leave the editor DOM in place until the drop resolves. Recalculate geometry after reflow. Cancel if the underlying placement options change.
3. Exercise a drop back into the starting slot, an occupied fixed position and the repeated reorder from [stage 2C](#2c-add-position-group-and-reset-commands). A no-op cannot add a request or a callback.

**Exit check.** Compare pointer, keyboard and panel results for ordinary, fixed and hidden siblings. Save, export and reload. Check visual, DOM and forward and reverse keyboard order after exit.

### 6. Direct movement between groups

[FEAT-004](live-configurator-acceptance.md#feat-004--movement-between-groups) · WEB-028–032

1. Extend the placement map to eligible groups within the section. Derive provisional membership, position and effective width with Core. Include a target area for an empty receiving group. Keep restricted destinations distinguishable and omit unauthorized ones.
2. On drop submit the destination and optional position together. Recheck permissions and bounds against the current declaration. Preserve independent width requests. Use incoming placement when reordering is prohibited.
3. Wait for the new outlet before restoring the selected highlight. Disable a target during a drag and exercise a delayed response after cancellation. Confirm the prior group still contains the original field exactly once.

**Exit check.** Exercise valid, prohibited, incompatible, empty and removed destinations. Move a field out and back. Verify the complete field, its label, help, validation, binding and the saved layout on both editor paths.

## Verification by stage

Extend the existing runners. These are planned cases. Record observed results separately.

| Stage | Where to check | Distinguishing evidence |
|---|---|---|
| 1A | New `checks/EXP-003/configurator.cjs` registered in [browser.cjs](../../checks/EXP-003/browser.cjs) | Both editor paths allow pointer and keyboard selection with the form locked. Compare the selected ID, focus, aligned target and unchanged business and resolution counters. |
| 1B–1C | [Mode](../../checks/EXP-003/mode.cjs), [order](../../checks/EXP-003/order.cjs) and registration fixtures | Reuse the held order reply and same-ID replacement probes. Verify stale event rejection, screen isolation, guard behavior, cleanup and exactly one set of notifications per changed layout. |
| 2 | New `EditChecks.cs` in the [Core runner](../../checks/Sivas.Personalization.Core.Checks/) plus panel checks | Assert literal sequences and requests for success, veto, reset and conflicting earlier edits. The panel and form show the same current revision. |
| 3 | Extend [JSON checks](../../checks/Sivas.Personalization.Core.Checks/JsonChecks.cs) and the configurator cases | Load generated JSON in a fresh session. Compare expected layout and exported properties. Check temporary revocation independently of the export. |
| 4–6 | Extend configurator cases on both editor paths | Compare each gesture with its panel equivalent. Include wrapped rows, a narrow viewport, cancellation, stale completion, source and destination vetoes and validation after exit. |

## Completion and follow-up

Use the [Core runner and browser harness](../../README.md#run-the-core-checks) for the applicable checks at each stage. Before closing the iteration, run the complete baseline and new checks against the integrated build. Include a mixed session that resizes, reorders and moves fields, resets one property, exports, cancels and then reapplies the export. Repeat with Save. Record coverage and gaps against each feature, separately from [the earlier results](experiments/EXP-003-personalization-mode.md).

After functional verification, [review integration overhead](verification-plan.md#implementation-overhead) before expanding Layer 3. [FEAT-008](sivas-web-requirements.md#deferred), persistence and performance tuning remain deferred.
