# EXP-003 · Live configurator results

**Closed 17 December 2026 · Research baseline for FEAT-001 through FEAT-007 up to WEB-050.** The [next experiment](../proposals/EXP-004-application-integration.md) addresses the integration work left in the page.

Research on top of the [clean-entry baseline](EXP-003-personalization-mode.md). See the [build sequence](../live-configurator-plan.md) and [acceptance criteria](../live-configurator-acceptance.md). Browser checks use Chrome on the local Interactive Server experiment with native editors and the composed Radzen Carrier.

## Integrated verification

### Field body and resize edge

[The two new pointer checks](../../../checks/EXP-003/gestures.cjs) failed with the separate grips and passed on both editor paths after the change. The Release build completed with zero warnings and errors. Running `node checks/EXP-003/browser.cjs` against EXP-003 passed 112 checks in Chrome 158, including 10 registration cases, 51 native cases and 51 Radzen cases.

| Requirement | Evidence |
|---|---|
| Select by clicking the field or its right edge. | `FieldHitbox` verified the hover outline, the 8 px edge highlight at three heights and selection after 4 px of movement without a server gesture. At 5 px, body and edge drags each started one gesture. |
| Move from the body and resize from the right edge. | `ReorderPointer`, `MoveRoundTrip` and `ResizePointer` checked placement, live widths and keyboard resizing. In a separate Chrome check, dragging the resize-restricted Carrier from its right edge to Details saved position 2 without a width override. |
| Cancel safely and preserve keyboard interaction. | `PendingPress` verified Escape and a change to the layout rules before the drag threshold. `CaptureLoss`, `LateDrop`, `LockedSelection` and `ReorderKeyboardReplay` covered active cancellation, stale replies, focus and keyboard order. |

### Audit baseline

At `12b89c4`, the post-audit Release builds completed with zero warnings and errors. The [Core runner](../../../checks/Sivas.Personalization.Core.Checks/) passed all 63 checks with none skipped. The [browser matrix](../../../checks/EXP-003/browser.cjs) passed all 108 checks in Chrome 158, including 10 registration cases, 49 native editor cases and 49 with the composed Radzen Carrier. The initial implementation at `fe2f200` passed 60 Core and 97 browser checks.

### Audit regressions

Each finding was reproduced against the initial implementation. The [Core checks](../../../checks/Sivas.Personalization.Core.Checks/EditChecks.cs), [configurator checks](../../../checks/EXP-003/configurator-audit.cjs) and [registration fixture](../../../checks/EXP-003/audit.cjs) cover the corrections.

| Requirement | Evidence |
|---|---|
| Withdraw revoked fields and empty groups while declaration order is pending. Suspend targets and export until the current layout is known. | `PendingAccessPruning` checks the panel, drag targets, JSON and download through revocation and regrant. `RemountRestoresExport` restores the same export without another resolution. |
| Reset a moved field without leaving invalid positions in the group it left. | `FieldResetRepairsDeparture`, `FieldResetPreservesNecessaryOrders` and `ResetFieldRepairsOrigin` check sibling positions, diagnostics and exported requests. |
| A refused destination keeps its saved request. Explain why local ordering is unavailable until the destination is reset or replaced. | `RefusedMoveBlocksLocalReordering` and `StaleDestinationReorder` check the editor, panel and drag handle. Resetting the destination preserves width and restores reordering. |
| Permit a return to the field’s own unnamed group only. | `UnnamedDestinations` drags across two unnamed groups and a named destination. An unrelated unnamed target leaves the layout and JSON unchanged. |
| Reject percentages that would round during conversion. | `ExactPanelWidth` checks that an inexact value just above 50% changes neither layout nor export. Extra trailing zeros and 49.875% are accepted. |

### Initial integration

The first combined run found that stale overlay rectangles could expand a 390 px viewport to 1,074 px before the next animation frame. Containing the overlay kept the page at 390 px before and after alignment in five repeated resizes. The selection check now verifies accessibility after waiting for the intentionally hidden controls to be positioned.

**Coverage limits** · These results apply to the EXP-003 order form using Interactive Server, Chrome, mouse and keyboard. Other browser engines, physical touch devices, screen readers and production-scale performance remain unverified. Persistence, user-controlled visibility and further vendor-specific components remain outside this iteration.

## Stage 1 · Mode and selection

**1A** · Both paths passed `LockedSelection`. The first run exposed a race between Enter and the page's key handler. Filtering unrelated keys before triggering a render let pointer, Tab, Shift+Tab, Enter and Space target the sibling overlay while the fieldset remained inert. Alignment held after wrapping and scrolling at 390 × 430. Values, counters, source preferences and declaration reads were unchanged.

**1B–1C** · 30 checks passed across the mode, selection, held-order, rapid regrant and two-screen cases. A revoked selection disappeared before the held marker reply. Same-ID Carrier replacement retained selection. Exit restored Personalize focus, removed the overlay and left the other fixture's selection intact. Dirty, invalid and unblurred inputs, pending business saves and deferred layouts retained their baseline behavior.

## Stage 2 · Shared edits and panel

52 Core checks passed, including nine [edit cases](../../../checks/Sivas.Personalization.Core.Checks/EditChecks.cs). `PanelWidth` passed twice and `EmptyDocumentTransition` passed. Changing a request with identical source bytes republished once. Invalid input, reapplying the current preferences and selection alone caused no extra publication.

`PanelPlacement` and `PanelResetAndRestrictions` passed on both paths after tightening collision repair for unavailable requests. D second, then C second produced A C D B without an order conflict. A 60% request was capped at 50% in Shipping and restored in an empty receiving group. Tracking kept slot 2. Property and field resets preserved independent settings. Revoking a field discarded its uncommitted panel value. A width reset that would force a change of group is rejected.

## Stage 3 · Generated preferences

57 Core checks passed, including five [edit and export checks](../../../checks/Sivas.Personalization.Core.Checks/JsonChecks.cs). Filtering after slot allocation initially lost a necessary reservation in `ExplicitSlotSurvivesExport`. Export now uses authorized placements **before** collision resolution. It drops rejected moves together with their slot and preserves valid source widths even if a destination constrains them.

`ExportProjection` and `ExportReplay` passed on both paths. Outdated exported only the surviving 50% Quantity width. Revocation excluded Quantity while an unrelated edit retained its requests for regrant. Download, two fresh imports, temporary hiding, clean entry, inverse edits, whole-layout Reset, Cancel and Save reproduced the expected orders and widths. The working preferences and original source remain separate from this projection.

## Stage 4 · Direct resizing

Seven [resize](../../../checks/EXP-003/resize.cjs) and [gesture](../../../checks/EXP-003/gestures.cjs) cases passed on both paths. Each editor completed 100 pointer round trips between 40% and 60% with the original Quantity editor, exact geometry and one notification per release. The interop probe observed only Begin during 15 movement steps. Duplicate completion was rejected. The initial limits test exposed a lost opposite arrow immediately after pressing against a boundary. Handling the no-op locally fixed both paths.

The checks covered wrapping, responsive widths, 25% and 50% constraints, fractional 25.5–60.25% limits, automatic sizing, keyboard steps, Escape, pointer cancellation, lost capture, permission changes and competing input. Carrier resize survived Save and import. A field without a declared minimum uses a one-point interactive floor, bounded by its maximum. Panel input retains the v1 positive percentage range.

## Stage 5 · Direct reordering

60 Core checks passed after adding three regressions for superseded requests and a changed winner behind the same conflict warning. Rechecking effective slots in the affected groups removed newly redundant requests while preserving unrelated imports and necessary reservations.

All three [reorder cases](../../../checks/EXP-003/reorder.cjs) and panel placement passed on both editor paths with that fix. Pointer and keyboard produced A C D B after consecutive insertions at 2. A fixed B kept slot 2. Hiding A preserved its logical slot. Wrapped rows, Escape, dropping back, restriction changes, fresh import, visual order and both directions of focus traversal passed. The shared gesture changes also passed the resize pointer check.

## Stage 6 · Moving between groups

The [move checks](../../../checks/EXP-003/move.cjs), updated fixed-slot check, [late completion](../../../checks/EXP-003/gestures.cjs) and [mixed session](../../../checks/EXP-003/mixed.cjs) passed on both paths. Shipping previewed 50% for a 75% default. Returning restored 75% with no width request. A resize veto rejected 75% and accepted a 45% default. Checks covered incompatible ranges, excluded and cross-section targets, an empty group, automatic incoming order, removal and revocation during a drag.

Quantity and Carrier moved as complete fields. After Save, validation, correction, callbacks and submission worked at the new location. An intercepted drop delivered after Escape and a later panel edit could not replace that edit. Mixing width, order and group changes with a property reset reproduced the exported layout after both Cancel and Save.

## Integration observations

The host wraps the existing form once with [SivasConfigurator](../../../src/Sivas.Personalization.Configurator/SivasConfigurator.razor) and places [SivasConfiguratorToolbar](../../../src/Sivas.Personalization.Configurator/SivasConfiguratorToolbar.razor) by its order actions. All seven existing field declarations and the Radzen wrapper remain unchanged. The host still owns business checks, dataset shortcuts, the lock and the experiment inspector. The framework supplies the panel, overlay, permission checks and gesture handling.

At `fe2f200`, the [page](../../../experiments/EXP-003/Components/Pages/Home.razor) and [code-behind](../../../experiments/EXP-003/Components/Pages/Home.razor.cs) together differed by +57/−19 lines from the dataset-driven form at `8c30d16` and +342/−79 from the plain form at `550eb66` using `git diff -w --numstat`. After the audit, the corresponding changes were +58/−20 and +342/−79. This includes the JSON inspector and optional restriction fixtures.

**Integration baseline · 16 December 2026.** The field hitbox revision had the same raw page totals. Classifying the plain-to-live diff gave an estimated 69 additional recurring lines. Declarations and defaults accounted for +37/−46 and session coordination, toolbar, save, discard, external delivery and presentation for +91/−13. This excludes the JSON inspector, test controls, diagnostics, moved markup and blank lines. Both pages already used the same 48-line `Home.razor.js` guard.

The [new integration checks](../live-configurator-acceptance.md#application-integration) require fresh evidence. The [new per-screen measure](../verification-plan.md#implementation-overhead) excludes declarations and counts additions separately from removals. The earlier net estimate cannot establish whether the provisional target is met.

## Closeout

The closing comparison used the plain form at `550eb66`, the dataset form at `8c30d16` and the tested field hitbox revision after `12b89c4`, each with native editors and with the composed Radzen Carrier. The hitbox revision was still in the working tree at evaluation.

- At 1440 × 940 and 390 × 940, all 12 captures matched the plain editor order and rounded form-relative bounds for all seven fields. No page overflow was observed. Toolbar height and the form’s offset on the page were excluded.
- All six combinations rejected an invalid quantity, accepted a correction and submitted once. A failed save preserved the record and draft. A paused retry kept the form locked and advanced one record on success. On the personalized forms, entry waited for business Save and Cancel preserved the saved value.
- On both live paths, dragging a resize-restricted Quantity by its right edge reordered it without a width override. Tracking stayed fixed and keyboard order followed the saved layout.

EXP-003 established the interaction baseline on one Interactive Server form in Chrome. It leaves reuse across screens, other editor types, physical touch, reconnect behavior, durable storage and performance unverified. Keep its page, guard and checks as comparison material. The [migration proposal](../proposals/EXP-004-application-integration.md#where-the-page-work-went) breaks down the remaining workflow cost.
