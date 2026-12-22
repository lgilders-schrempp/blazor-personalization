# Project state

**MVP 01 is closed across all four layers.** The annotated tag `mvp-01` at `de49429` is the regression baseline. See the [verification record](verification.md#frozen-mvp-01-results) for the frozen results and limits. [Requirements](requirements.md) define intended behavior. The [open findings](#open-review-findings) describe known gaps and risks.

## MVP 02 roadmap

**Phase 1 is underway.** Layers 1–3 have been reviewed. The current priority is reducing maintenance effort. The Layer 4 review, inspection of the Angebote/Aufträge clickdummy and agreement on the MVP 02 scope remain ahead. No framework implementation has been approved.

1. **Review and refine.** Review the code in all [four layers](architecture.md#four-layers) in detail. Identify unnecessary complexity, technical debt and gaps between the implementation and the [Web requirements](requirements.md). Inspect the Angebote/Aufträge clickdummy for realistic workflows and component needs. Propose changes to requirements and layer responsibilities where the findings warrant them.
2. **Expand the framework.** Implement the selected features in their respective layers and verify them in the reference application. Candidates include card reordering, positioning and alignment, additional Layer 3 Radzen components, configurator enhancements and possible Layer 2 support for organizing cards into tabs. The [planned Layer 2 requirements for grid snapping and responsive stacking](requirements.md#planned-sizing) are also candidates for MVP 02.
3. **Validate in the clickdummy.** Integrate the expanded framework into Angebote/Aufträge using Layer 3 components throughout. Exercise the configurator in the workflows identified during review. Record integration effort and gaps, then use the findings to refine the framework and its requirements.

The first [regression migration](verification.md#configurator) moved EXP-003 onto shipping libraries and separated the active solution from historical projects. For subsequent suites, identify the supported behavior and preserve distinguishing assertions before retiring a comparison. The [frozen results](verification.md#frozen-mvp-01-results) remain the historical baseline.

## Open review findings

The 22 December 2026 reviews recommend keeping the [four layers](architecture.md#four-layers), both independent add-ons and thin editor wrappers. All 17 findings remain open. The evidence column distinguishes observed behavior from source risks. The [original reviews](#historical-records) contain the reproductions, code locations and proposed regression checks.

| Layer and finding | Severity | Evidence | Recommended change |
|---|---|---|---|
| L1 F01 | Medium | Core probe. Setting or clearing a width can unexpectedly activate or cancel a dormant move. The UI offers an edit Core then refuses. | Report set and reset eligibility separately. Compare individual inspection, bulk inspection and execution while retaining the group-change guard. |
| L1 F02 | Low | Core probe. The displayed lower bound includes 0%, which is invalid. 0.5% is valid. | Express the open bound and decide how the 1% gesture floor interacts with smaller maxima before snapping. |
| L1 F03 | Medium | Stress measurement. Resetting position 500 of 1,000 fields allocated 16.22 MiB with conflicting requests versus 0.93 MiB with original slots. Both replayed correctly. | Avoid producing unused diagnostics in slot trials. Add a separate conflict check alongside the [allocation checks](verification.md#core-and-adapters). |
| L1 F04 | Medium | Maintenance risk. Position projection and reservation repair duplicate eligibility decisions. | Share eligibility logic and separate projection from repair behind the existing public API. Verify every advertised move and its replay. |
| L1 F05 | Low | API review. Edit refusals expose English strings only. | Add stable reason codes alongside messages, coordinated with F01 and F04. |
| L2 F01 | **High** | Browser reproduction. Saving after pointer release while the Begin reply is delayed can drop a visible resize from 100% to 90%. | Coordinate Save with released gestures. Check delayed Begin and End separately, one callback, exact JSON and no late edit after Cancel. |
| L2 F02 | Medium | Browser fixture. An interrupted keyed reorder notification can leave observation disconnected and order stale. | Keep invalidation pending through a matching read. Restore observation and test another move without remounting. |
| L2 F03 | Medium | Browser fixture. Transferring application ownership of `inert` can skip Escape or unlock a visible popup before dismissal. | Track dismissal independently. Test prior and mid-lock ownership, dismissal and explicit reopening before expanding detached controls. |
| L2 F04 | Medium | Source inspection. Removing an explicit form prefix can duplicate DOM IDs. | Enforce prefix stability or reallocate on transition. Verify input, toolbar and label targets across two forms. |
| L2 F05 | Medium | Source risk. Failed browser cleanup can skip interop disposal. | Guarantee reference disposal and align timeout, script error and disconnect handling across preview, screen, overlay and popup. |
| L2 F06 | Low | Browser reproduction. Right then Left at 7.0000000000000000000000000001% exports different widths for buffered and paced input. | Define precise step arithmetic and compare exported numbers before snapping. |
| L2 F07 | Medium | Browser reproduction. A pending refresh can leave the old highlight and wrong caption in a fixed-height area. | Queue one trailing refresh. Verify both without scrolling or resizing. |
| L2 F08 | Low | Conditional risk. Gesture metadata relies on reflection. | If reflection-disabled deployment enters scope, use explicit serialization and exercise preview and movement in a published consumer. |
| L3 F01 | Medium | Component probes. Omitting `Value` on rerender can overwrite edits in Native text and date and Radzen text. | Forward parameters supplied on this render. Compare omission, removal, explicit null, defaults, binding and callback counts before and after moves. |
| L3 F02 | Medium | Render frames. A non-inline Radzen date input loses its label with both `ShowInput` and `ShowButton` false. | Match vendor input visibility. Check label focus for all combinations, inline mode and relocation. |
| L3 F03 | Low | Render frames. Radzen text can lose `Class` or replace an explicit `ID`. | Use case-insensitive HTML keys. Check both dictionary comparers, labels, callback identity and the unmodified caller dictionary. |
| L3 F04 | Low | API inspection. Public defaults for `ShowTimeOkButton` and `YearRange` and text `Value` nullability differ from Radzen 13.6.1. | Align stable defaults and annotations. Verify effective dynamic and localized defaults in a host and document exceptions. |

## Decisions before expansion

- **Cards and tabs.** Decide what persists before extending the hierarchy. Keep persisted placement in Core and visual alignment, snapping gestures and navigation in Blazor. Separate ordering from presentation and callback delivery in `SivasScreen`. Separate measurement, gestures and recovery in `SelectionLayer`. Preserve the [configurator contract](architecture.md#configurator-contract).
- **Adapters.** Compare rendering, binding, callbacks and templates with underlying controls on upgrades. Evaluate the benefit and build cost of generating typed declarations while keeping control behavior handwritten. Retain the form-based validation scope unless the clickdummy shows a need for bound editors outside an `EditContext`.
- **Sizing and rendering.** Q-018 and Q-019 became [WEB-075 and WEB-076](requirements.md#planned-sizing). Keep natural wrapping and JSON v1 until then. EXP-019 retained the nested renderer. EXP-007 closed Q-028 in favor of the existing configurator because both alternatives added integration code and startup cost. Reconsider for nearby alignment or cross-tab movement.
- **Open questions.** Check asynchronous registration (Q-002), initial render and interaction overhead and budgets (Q-004), compatibility across screen and vendor changes (Q-005), and keyboard, focus and reading order across devices (Q-006). Migration and permanent cleanup can wait for persistence. Compare role inheritance and reset precedence (Q-020), undo history against Reset and Cancel (Q-021), pending input and popup handling for production editors and remote lookups (Q-022), and a larger replacement UI (Q-027).
- **Deferred scope.** See [FEAT-008 and the exclusions](requirements.md#deferred). The [Web assessment](reference/sivas-web-requirement-ratings.md) remains provisional. Revisit switching defaults, publication rights and whole-view ownership when needed. For GR-01, start with Radzen's own flat-column reordering and manual resizing with per-column restrictions. Defer best-fit, grouped columns and absolute position locking.

## Historical records

Use Git from the repository root without changing the working tree. The tag holds the original research, including closed questions, audit measurements and historical instructions. Commit `112dc7a` adds the roadmap and the three full reviews. Substitute 2 or 3 for 1 to read the other layers.

```powershell
git ls-tree -r --name-only mvp-01 -- docs
git show mvp-01:docs/research/application-readiness.md
git show 112dc7a:docs/research/mvp-02-layer-1-review.md
```

| Subject | Location under `mvp-01:docs/research/` |
|---|---|
| Final shipping audit, earlier workflow and migration | `application-readiness.md`, `mvp-01-closeout.md`, `lifecycle-migration.md`. The [historical fixture](../experiments/Mvp01/) preserves the older form behavior. |
| Original designs, plans, assessment and decisions | `mvp-design.md`, `mvp-design-audit.md`, `open-questions.md`, `proposals/`, `sivas-web-requirement-ratings-v1.md` and the implementation and verification plans |
| Results and comparisons | `experiments/` contains EXP-001–019. EXP-003 at `b2c3c65` preserves the earlier mid-edit baseline that informed WEB-009 and WEB-012. For reproductions see [historical checks](verification.md#historical-checks). |
| [Archived attribute demo](../archive/attribute-demo/README.md) | `demo/`, `known-limitations.md` and EXP-001–002. Retrofitting arbitrary forms is outside the framework's scope. |
