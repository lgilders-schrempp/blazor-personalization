# Layer 2 implementation plan · Live configurator

**Research · Proposed implementation · No configurator code or test results yet**

The [agreed requirements](sivas-web-requirements.md#live-configurator) cover the three properties supported by [v1](proposals/personalization-v1.md). Build the panel and prove that its edits survive export before adding gestures. The [acceptance criteria](live-configurator-acceptance.md) define the outcomes. The component split, APIs and checks below are proposals.

Extend the [EXP-003 order form](../../experiments/EXP-003/Components/Pages/Home.razor) in place. Keep its seven datasets as reproducible starting conditions. Use [the existing native and Radzen paths](verification-plan.md#implementation-sequence) and the [paired commits](verification-plan.md#implementation-overhead) for comparison. Record each stage’s evidence before proceeding.

## Ownership and data flow

| Owner | Proposed change |
|---|---|
| Core | Keep v1, the [resolver](../../src/Sivas.Personalization.Core/LayoutResolver.cs) and its conflict rules authoritative. Supply a small immutable operation for editing known requests and a way to inspect effective constraints. Keep UI state and pointer geometry in Blazor. |
| Blazor screen and session | Reuse [SivasScreen](../../src/Sivas.Personalization.Blazor/SivasScreen.razor.cs) and [PersonalizationSession](../../src/Sivas.Personalization.Blazor/PersonalizationSession.cs). Coordinate the entry preferences, current requests, resolved result, selected ID and at most one active gesture per screen. |
| Blazor configurator | Supply mode actions, selection highlights, handles, drop indicators and the property panel. Both panel and gestures use the same edit operations. |
| Application | Confirm and lock a clean record, handle business Save or Discard, enforce access and validation, and resume editing after presentation. Supply sample layouts and the experiment’s live JSON view. Keep the existing Radzen wrapper. |

### Component arrangement

- **Screen coordinator** owns the current declaration and resolved layout. A stable field ID identifies the selection through reordering or remounting.
- **Configurator** receives the session and current screen state. It renders a toolbar, a selection layer and a property panel. The panel reports width, position, group and reset requests to the coordinator.
- **Section outlets** continue to render one instance of each eligible field. The selection layer uses their existing field and group boundaries. Show controls only during configuration.

The current [host guard](../../experiments/EXP-003/Components/Pages/Home.razor.js) makes the business region inert. Put the configurator outside that region. First try a sibling overlay aligned with [rendered fields](../../src/Sivas.Personalization.Blazor/SectionOutlet.razor). Recompute bounds on relevant renders, scrolling and resizing. Provide keyboard access to selection and commands without focusing a business input. Keep the lock in place until the screen has presented the current layout.

### One path for edits

1. **Enter.** Use the existing clean-record check. Preserve the accepted preferences for Cancel. Start from the requested preferences, including still-relevant overrides that the current group temporarily constrains.
2. **Propose.** Identify the field and the action using the current declaration and preview. Capture the starting state for a gesture. A pointer preview can update local geometry without publishing a layout on every movement.
3. **Validate.** Check the screen, field and destination again on completion. Discard a stale operation after a relevant declaration, permission, record or session change. Resolve a candidate with Core. A rejected interactive action leaves the last valid preview intact. Continue to apply the existing partial-recovery rules when loading external documents.
4. **Publish.** Apply one accepted change to the working preferences. Refresh the form, selection, panel and JSON from the same revision. Preserve declaration-order caching and [notification ownership](mvp-design.md#screen-ownership). Selection alone must not trigger layout resolution.
5. **Exit.** Escape abandons the current gesture. Layout Cancel restores entry preferences under current rules. Save accepts the completed edits together. Honor [waiting external updates](open-questions.md#personalization-mode) and release the host only when presentation is complete.

## Build sequence

### 1. Reusable mode and selection

[FEAT-007](live-configurator-acceptance.md#feat-007--reusable-personalization-mode) and the selection part of [FEAT-005](live-configurator-acceptance.md#feat-005--live-configuration-panel) · WEB-033–034, WEB-045–050

- First prove the locked-form interaction boundary with Quantity and Carrier. Extract reusable entry, Save, Cancel and Reset controls from [Home](../../experiments/EXP-003/Components/Pages/Home.razor.cs). Retain the application callbacks for business edits and external delivery.
- Make the selected field and group visible with no change to field declarations. Clear unavailable selections. End any active interaction on disposal or loss of eligibility. Allow only one active operation.
- Keep the existing dataset selector as an experiment input. Use it to test selection across remounts before implementing editing.

**Exit check.** Select both fields by pointer and keyboard with the business area locked. Scroll, resize, switch dataset, revoke access and replace the record after exit. Verify the [existing mode checks](acceptance-criteria.md#personalization-mode-checks), independent screen state, no business callbacks and no additional field markup. Later stages repeat conflict and cancellation checks with real gestures.

### 2. Property panel and edit operations

[FEAT-005](live-configurator-acceptance.md#feat-005--live-configuration-panel) · WEB-035–039, WEB-040

- Start with a read-only selection model containing defaults, requested and effective values, allowed actions and reasons. Derive these from current declarations and Core rules. Show why a requested width differs from the effective width.
- Implement set and reset for width, then position, then group and whole-field reset. Reuse these operations in every later stage. Keep the source dataset immutable. Check how [screen equality](../../src/Sivas.Personalization.Blazor/SivasScreen.razor.cs) detects a changed request even when its original source JSON is unchanged.
- For placement, derive the intended sequence of eligible siblings, reserving fixed positions and counting temporarily hidden slots. Translate it to one-based requests and verify the resolved result. Change only affected placement requests. On a group change, drop an obsolete source position unless the user chooses a valid destination position.

**Exit check.** With the panel alone, reproduce a resize, a reorder, a permitted group change and both reset scopes. Exercise a veto, a stale selection, an empty group, a fixed slot and a second reorder after an earlier edit. Check that the selected field stays attached to its ID and invalid input cannot replace a valid result.

### 3. Generate, export and reapply preferences

[FEAT-006](live-configurator-acceptance.md#feat-006--configuration-generation) · WEB-040–044, WEB-022

- Use the existing [v1 writer and reader](../../src/Sivas.Personalization.Core/PersonalizationJson.cs). Keep the original source available separately from the generated JSON. Expose a live experiment view and an explicit export and reapply path. A file or text exchange is sufficient for the experiment.
- The writer iterates eligible declarations. Keep the full set of recognized requests in session memory so editing one field does not delete a temporarily unavailable field’s request. Use the authorized projection for export. Exercise [the compatibility cases](open-questions.md#live-configurator) before using this approach for storage.
- Compare a fresh resolution of the export with the preview. Check actual IDs, groups, order and effective widths against independent expectations. Preserve a request for a default slot when removing it would change sibling order.

**Exit check.** Pass the JSON cases, including Combined, Outdated, a temporary restriction, a necessary slot reservation and whole-layout reset. Repeat an edit and its inverse. Verify Cancel leaves the entry document intact and Save keeps the working configuration for the session.

### 4. Direct resizing

[FEAT-002](live-configurator-acceptance.md#feat-002--interactive-resizing) · WEB-014–022

- Add the right-edge handle and arrow controls. Measure the rendered wrapper against the current group. Start automatic sizing at its rendered width. Use percentage-point steps, bounded by the current permitted range.
- Keep pointer movement and live feedback in the browser. Reuse the panel’s width operation at completion. Restore the previous preview on Escape, lost capture or invalidation. Release pointer capture and remove listeners when the interaction ends.

**Exit check.** Compare drag, keyboard and panel outcomes, including the 25% and 50% boundaries, automatic reset, responsive wrapping, revocation and 100 resize cycles. Verify no per-move server call, stale handler or unrelated width change.

### 5. Direct reordering

[FEAT-003](live-configurator-acceptance.md#feat-003--interactive-reordering) · WEB-023–027

- Add a drag handle, live insertion indicator and keyboard movement. Map positions on wrapped rows to logical slots using the current resolved group. Reuse the panel’s placement operation.
- Keep indicator movement provisional. Publish the drop once. Discard invalid targets, stale replies and cancelled interactions.

**Exit check.** Compare pointer, keyboard and panel results for ordinary, fixed and hidden siblings. Save, export and reload. Check visual, DOM and forward and reverse keyboard order after exit.

### 6. Direct movement between groups

[FEAT-004](live-configurator-acceptance.md#feat-004--movement-between-groups) · WEB-028–032

- Extend the existing drag interaction to other groups in the section. Include empty targets. Derive allowed destinations, placement and effective width from the same constraints used by the panel.
- Show a provisional destination and width. Validate the move again at drop. Preserve independent width requests and use incoming placement when reordering is prohibited.

**Exit check.** Exercise valid, prohibited, incompatible, empty and removed destinations. Move a field out and back. Verify the complete field, its label, help, validation, binding and the saved layout on both editor paths.

## Completion and follow-up

Use the [Core runner and browser harness](../../README.md#run-the-core-checks) for the applicable checks at each stage. Before closing the iteration, run the complete baseline and new checks against the integrated build. Include a mixed session that resizes, reorders and moves fields, resets one property, exports, cancels and then reapplies the export. Repeat with Save. Record coverage and gaps against each feature, separately from [the earlier results](experiments/EXP-003-personalization-mode.md).

After functional verification, [review integration overhead](verification-plan.md#implementation-overhead) before expanding Layer 3. [FEAT-008](sivas-web-requirements.md#deferred), persistence and performance tuning remain deferred.
