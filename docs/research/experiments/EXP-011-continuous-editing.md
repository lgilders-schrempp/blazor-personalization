# EXP-011 · Continuously editable screens

**18 December 2026** · [Plan](../proposals/EXP-011-continuous-editing.md) · [Run instructions](../../../README.md#run-exp-011) · [Acceptance](../live-configurator-acceptance.md#incoming-layout-readiness) · [Q-022](../open-questions.md#application-integration)

## Decision

**Prefer A where a successful business transition can retire the old editors.** The shipment stayed editable without switching to Review, adding Layer 3 JS or referencing the configurator. A needs no new browser module. The cost is that a clean, idle screen can keep its old layout for the entire session.

Offer C when users need control over that delay. Evaluate B only when applying automatically during idle periods has a clear benefit. B depends on reliable browser signals for every editor on the screen. A long edit can defer delivery under all three policies. No timeout forces an update.

| Policy | When the latest layout can appear | Trade-off |
|---|---|---|
| [EXP-010](EXP-010-layout-readiness.md) | The application presents Review | Strong separation, requires a different view |
| A · Business | Successful Save, Discard or navigation with a layout pending | Recreates the edit context and retires old panels. No automatic application while idle |
| B · Interaction | A clean record with no active field, composition or visible associated popup | Automatic while idle. Needs browser monitoring and a reliable end-of-interaction signal |
| C · Explicit | The user chooses Apply latest layout when the form is safe | Another action and a browser check. A rejected request must be repeated |

## Responsibilities and cost

[ContinuousForm](../../../experiments/EXP-011/Components/ContinuousForm.razor) supplies a per-form [Layer 4 policy](../../../experiments/EXP-011/Components/ContinuousForm.Delivery.cs) through the existing [reservation contract](../scope-and-architecture.md#incoming-layout-readiness). The application tracks the latest request for display and measurement. Layer 2 owns the queue, clean-record check, layout application and release. A newer revision can supersede an earlier one during acquisition. C authorizes one application of the latest available layout.

- **A** offers a reservation at an accepted business transition. An inert application surface bridges the two locks. It stays in place through presentation and browser unlock. A declined browser lock consumes that opportunity. Another business transition can retry.
- **B and C** load one [application module](../../../experiments/EXP-011/Components/ContinuousForm.razor.js) on demand. It checks focus, composition, disabled fields, expansion and visible panels linked through `aria-controls`. It makes the application surface inert in the same browser turn as the successful check. Only B watches for another idle opportunity. Neither policy closes a popup to force delivery.
- **Editor scope** includes the EXP-009 DatePicker and filterable DropDown plus a [trial TextBox](../../../experiments/EXP-011/Components/TrialText.razor). These are limited fixtures. The existing Layer 4 date rule and vendor runtime still load. The [dependency check](../../../checks/EXP-011/dependencies.cjs) verifies isolation and reports the combined three-policy implementation at 172 nonblank C# lines plus 78 JS lines (3,579 bytes, 1,282 gzip). The text fixture adds 16 Razor lines. These counts include instrumentation and exclude business code and shared libraries.

## Delivery timing

The [timing runner](../../../checks/EXP-011/timing.cjs) opened a fresh page for each of three rounds per condition. It sent a layout on an idle form or with unsaved text still focused, then allowed 600 ms without user action. The scripted user then saved where needed and chose Apply for C. The observation window represents time spent waiting for the user. It is not a timeout in the application.

| Policy | Initial state | Pending at 600 ms | Median from request | Median from final action |
|---|---|---:|---:|---:|
| EXP-010 | Idle | 3/3 | 709 ms | 59 ms |
| A | Idle | 3/3 | 717 ms | 60 ms |
| B | Idle | 0/3 | 38 ms | Automatic |
| C | Idle | 3/3 | 718 ms | 59 ms |
| EXP-010 | Typing | 3/3 | 720 ms | 61 ms |
| A | Typing | 3/3 | 723 ms | 59 ms |
| B | Typing | 3/3 | 758 ms | 91 ms |
| C | Typing | 3/3 | 857 ms | 60 ms |

The browser clock starts when the request fires. The last action is Save for A, EXP-010 and active B, or Apply for C. The end is the first sampled frame with the date in Dispatch at 40%, the reservation released and the form unlocked. Total time includes automation and the observation interval where applicable. The on-page counter instead runs on the server from receipt to reservation release.

Only B applied automatically while idle. All 12 typing observations remained pending and preserved the reference. These are small local samples on .NET SDK 10.0.400 and Chrome 158.0.8127.91. They show when delivery becomes possible. They cannot establish production latency or rank rendering performance.

## Verification

The [browser cases](../../../checks/EXP-011/browser.cjs) send incoming changes without blurring the active editor. They verify the draft, saved record, callback and Save counts, grant/release balance, field destination and width. They include incomplete dates, required references, active filters, composition events, paused work, failed navigation, supersession, two independent forms and teardown. Browser interception delays acquisition and release without test branches in the libraries.

During development, a replacement could stay pending when the previous record's callback finished after the replacement. The application now discards the obsolete result and rechecks the current form. `interaction-replace` and `interaction-replace-save` cover both paths. The two `interaction-dismiss` cases verify that automatic delivery clears a stale editing message.

### Full regression

All 66 Core checks passed without skips. The Release build completed with zero warnings and errors. The architecture, dependency, footprint, Radzen API and invalid-width compiler checks passed. The locally packed Core, Blazor and Radzen assemblies matched the verified binaries.

| Browser acceptance cases | Passed |
|---|---:|
| EXP-003, 004, 005 and 006 | 475 |
| EXP-007 baseline, variants, isolation and keyboard checks | 616 |
| EXP-008 and the architecture suite | 42 + 7 |
| EXP-009 and EXP-010 | 35 + 18 |
| EXP-011 | 54 |
| **Total** | **1,247** |

Count each case once per target. The 12 earlier diagnostic reproductions, 18 EXP-007 comparison runs and 24 timing observations are separate. The reusable projects remained unchanged from EXP-010.

### Limits

Keep the existing [WEB-073](../sivas-web-requirements.md#independent-adoption-and-thin-wrappers) calendar safeguard. The experiment covers incoming layout delivery. [EXP-009](EXP-009-external-popups.md#why-the-add-on-cannot-replace-the-exception) exposed a separate risk during business Save. An already open external panel can still dispatch a change before a long Save completes. A later safe layout transition cannot protect that earlier interval.

Browser evidence covers local Interactive Server, Chrome and in-memory shipments. The focus and visibility checks assume usable ARIA relationships. Panels without links, delayed remote lookups, real IME behavior, reconnection, persistence and production SIVAS workflows remain unverified. Next, test whether Layer 4 can protect business operations from detached editors throughout a delayed Save.
