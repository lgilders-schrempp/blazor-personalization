# EXP-008 · Radzen integration and application testing

**18 December 2026** · [Plan](../proposals/EXP-008-radzen-integration.md) · [Run instructions](../../../README.md#run-exp-008) · [Acceptance](../live-configurator-acceptance.md#popup-editors) · [Q-022](../open-questions.md#application-integration)

## Finding

The experiment demonstrated a need to protect a calendar outside the locked form. It also exposed a difference between the picker’s parser and the order’s date policy. [WEB-074](#web-074-reassessment) separates those responsibilities. See the [current implementation and checks](#web-069-through-web-074-results). The [audit regressions](#audit-regressions) showed why the browser marker also needs a [form-local managed readiness check](../scope-and-architecture.md#editor-readiness) during a lock request. Core, JSON v1 and the optional configurator API stayed unchanged.

## WEB-074 reassessment

**Original finding.** The date adapter checked completeness and calendar validity, set a custom error and rewrote input on same-day selection. [WEB-074](../sivas-web-requirements.md#application-input-rules) assigns these input decisions to Layer 4, including when a reusable application component implements them. Protecting the external popup and reporting pending work remain separate integration concerns.

The [control runner](../../../checks/EXP-008/control.cjs) observed that Radzen normalized `2026-1` on blur. That behavior alone does not fail personalization acceptance. The [popup checks](../../../checks/EXP-008/popup.cjs) demonstrate the original strict date policy. They do not prove that the wrapper preserves different application policies. The [revised acceptance criteria](../live-configurator-acceptance.md#popup-editors) require both cases. Results below describe the implementation originally tested.

## Before adaptation

The [control runner](../../../checks/EXP-008/control.cjs) reproduces both observations on `/control` with Radzen.Blazor 13.6.1.

| Action | Observation |
|---|---|
| Open the calendar and activate Personalize with a DOM click, bypassing outside mouse-down dismissal. | The popup moved under `document.body`. The form became inert while the calendar stayed visible. Choosing 23 December changed the draft from 21 to 23 December 2026 during preview. One callback fired and no order was saved. Ordinary mouse dismissal masked this path. |
| Type `2026-1` and tab away. | The picker replaced the text and bound `2026-01-01`. The application could no longer distinguish the partial entry from an intentional date. |

These observations concern this configuration and its interaction with the clean-record rule. The diagnostic route deliberately retains both behaviors.

## Integration cost and ownership

- The [order](../../../experiments/EXP-008/Components/DeliveryOrder.razor) reuses the EXP-005 order model and original Radzen Carrier control. It makes Delivery date movable for the experiment. The [application](../../../experiments/EXP-008/Components/DeliveryOrder.razor.cs) keeps a nullable draft date, validates it and the nested order, and copies the date into the saved order only on success. A regression caught a missed quantity range check when validating only the draft root.
- [SivasDatePicker](../../../src/Sivas.Personalization.Radzen/SivasDatePicker.razor) replaces the layout wrapper, label, editor and validation message with one declaration. The native and Radzen paths use the same binding, `DateChanged` callback, dirty check and business operations. The application adds no personalization lifecycle methods.
- [DateInput](../../../experiments/Mvp01/Sivas.Personalization.Radzen/DateInput.razor) waits for browser attachment before enabling input. It reports pending callbacks or attachment failure to the form. The [browser adapter](../../../experiments/Mvp01/Sivas.Personalization.Radzen/DateInput.razor.js) identifies its own popup through `aria-controls`, makes it inert and closes it when the form locks, and releases it on removal.
- The original adapter enforced a complete, possible `yyyy-MM-dd` date before Radzen parses typed text. Clearing produces a nullable value for application validation. Explicitly choosing the bound day corrects invalid text without a second change. Escape preserves the text.

## Application evidence

| Check | Result |
|---|---|
| [Paired native and Radzen workflows](../../../checks/EXP-008/integration.cjs) | Each accepted edit reached the field once. Disabled and read-only state held. Empty dates and invalid quantities prevented Save. Keep editing retained changes. Confirmed business Save allowed entry. |
| Layout round trip | Moving Delivery date to Shipping at 40% exported only `{"version":1,"components":{"deliveryDate":{"container":"shipping","widthPercent":40}}}`. Preview produced zero date callbacks, business submits or record saves. Reset, Cancel, incoming layout and replay retained label and validation ownership. |
| [Popup interaction](../../../checks/EXP-008/popup.cjs) | The calendar was protected even while the browser lock awaited the server render. Keyboard dismissal restored input focus. The picker reopened after moving groups. Partial and impossible dates blocked Save. Correction or explicit Discard allowed recovery. An incompatible attachment left the picker disabled with an explanation. |
| Delayed work and two forms | A held callback prevented premature Save. Record replacement ignored its late completion. Withdrawing the configurator retained the draft and deferred delivery. Locking one form left the other calendar usable. Removing a form or replacing a record removed its old popup. |

## Initial regression results

The Release solution built with zero warnings and zero errors. All **66 Core checks** passed. Standalone consumer, comparison-host and [adapter dependency checks](../../../checks/EXP-008/dependencies.cjs) passed. The adapter has no configurator dependency. Core, Blazor and the configurator have no Radzen dependency.

| Browser coverage | Passed after fixes |
|---|---:|
| EXP-003, EXP-004, EXP-005, EXP-006 | 116 + 145 + 202 + 12 = 475 |
| EXP-007 baseline, A, B and shared isolation and keyboard checks | 606 + 10 = 616 |
| EXP-008 paired application checks | 12 |
| EXP-008 popup checks | 14 |
| **Total** | **1,117** |

Five earlier executions failed on first run. [UnnamedDestinations](../../../checks/EXP-003/audit.cjs) on EXP-004, EXP-005 and variant A began dragging before positioning. [ResizeLimits](../../../checks/EXP-003/resize.cjs) on both variant B paths measured a hidden handle. Waiting for visible controls preserved the assertions. All 18 affected executions passed across the six hosts. The new same-day correction check also needed to wait for keyboard focus before sending Escape.

Totals include repeated compatibility scenarios. They exclude reruns, two successful diagnostic reproductions and the separate [EXP-007 comparison](../../../checks/EXP-007/compare.cjs), which completed all three rounds.

## Standalone Radzen library

The follow-up consolidated [SivasTextBox](../../../src/Sivas.Personalization.Radzen/SivasTextBox.razor) and [SivasDatePicker](../../../src/Sivas.Personalization.Radzen/SivasDatePicker.razor) in [one optional Razor class library](../../../src/Sivas.Personalization.Radzen/README.md). EXP-003, 004, 005, 007 and 008 now consume that project. Only the RCL declares the Radzen.Blazor package reference. EXP-008 still uses a raw picker for its diagnostic control.

The [usage example](../../../src/Sivas.Personalization.Radzen/README.md#use-in-a-blazor-app) compiled in a separate Release consumer referencing only the RCL. The [local packages](../../../README.md#layer-3-radzen-library) contain the assemblies and required static assets. The Radzen package declares Blazor and Radzen.Blazor as dependencies. Blazor brings in Core. No packages were published.

The Debug solution built cleanly alongside the running Release demo. Dependency and static asset checks confirmed all five hosts use the RCL and EXP-006 remains independent. **67 focused browser checks passed** after extraction, counted separately from the original regression run.

- 40 executions of `DatasetSequence`, `Restrictions`, `NoLayoutChange`, `GuardedEntry` and `PreviewBarrier` on native and Radzen paths in EXP-003, 004, 005 and the EXP-007 baseline.
- 13 [application checks](../../../checks/EXP-008/integration.cjs), including `sharedEditors` for text validation, date selection and deferred layout delivery with the configurator disabled, and 14 [popup checks](../../../checks/EXP-008/popup.cjs).

## Audit regressions

The independent review identified four issues. Before the fix a browser probe selected 23 December immediately before the Save lock. The saved date became 23 December with one callback started and zero completed. A separate delayed connection allowed both Save and preview before failure. The [shared readiness contract](../scope-and-architecture.md#editor-readiness) covers work already running on the server while the existing browser guard covers local input that has yet to reach it.

| Finding | Resolution and [browser evidence](../../../checks/EXP-008/readiness.cjs) |
|---|---|
| A popup change can beat a Save lock | `preLockSelection` clicks a day just before the original browser lock runs. Layer 2 rechecks managed work when the lock returns. The unfinished selection stays in the draft and no submit or save occurs. One explicit retry succeeds. |
| A connecting picker appeared ready | `connecting` and `failedConnection` hold startup during Save, entry and layout delivery. Success resumes the queued update. Failure keeps it blocked. `discardAttachment` and `failedDiscardAttachment` check both outcomes when Discard remounts the editor under the original lock. |
| Asynchronous text callbacks lacked the same protection | `textBinding` and `textChange` hold each callback separately. `replaceText` retires the old draft without forwarding its delayed Change. `overlappingEditors` keeps a text callback active when the date callback finishes and proves that a second form can save independently. |
| Fixed fields lost their label associations | `fixedLabels` verifies that labels focus the matching anonymous text and date inputs on two forms. Generated DOM IDs survive preview and remain separate from the layout IDs. |

Use the [EXP-008 commands](../../../README.md#run-exp-008) and the existing [EXP-007 regression matrix](../../../README.md#run-exp-007). The [Core console](../../../README.md#run-the-core-checks) and browser suites ran against a separate Release output to keep an existing demo session open.

### Full regression after the audit

The Release build completed with zero warnings and errors. The Core console reported **Passed: 66, Failed: 0, Skipped: 0**. All three dependency checks passed. The standalone RCL consumer compiled and local packages were refreshed and inspected.

| Browser executions | Passed | Failed |
|---|---:|---:|
| EXP-003, 004, 005 and 006 | 475 | 0 |
| EXP-007 baseline, A, B and shared isolation and keyboard checks | 616 | 0 |
| EXP-008 application, popup and readiness checks | 13 + 14 + 10 = 37 | 0 |
| **Total** | **1,128** | **0** |

The ten new cases ran through `node checks/EXP-008/readiness.cjs`. Six were rechecked after consolidating their test setup. The totals count each case once per targeted host and exclude the two successful diagnostic reproductions and all 18 comparison runs. The benchmark covers the original configurator scenarios. Many simultaneous popup editors remain unmeasured.

```powershell
$env:BaseOutputPath = "bin/Verified/"
dotnet build Sivas.Personalization.slnx -c Release --no-restore -p:BaseOutputPath=bin/Verified/
& ".\checks\Sivas.Personalization.Core.Checks\bin\Verified\Release\net10.0\Sivas.Personalization.Core.Checks.exe"
```

## WEB-067 audit

**18 December 2026.** [Requirement](../sivas-web-requirements.md#architectural-separation) · [Acceptance](../acceptance-criteria.md#architectural-separation) · [Run instructions](../../../README.md#web-067-architecture-checks)

The review found no forbidden assembly reference. It identified a difference in native callback protection, a gap in standalone sessions, two application CSS rules tied to vendor markup and missing evidence for independent consumers.

| Finding | Resolution and evidence |
|---|---|
| A paused native date callback allowed Save with zero completions. | [Native bindings](../../../experiments/EXP-008/Components/DeliveryOrder.razor) report asynchronous work through `SivasForm.RunEditorChangeAsync`. The [integration runner](../../../checks/EXP-008/integration.cjs) tests ordinary submit and prompt Save on both paths, explicit retry, deferred delivery and replacement of a draft with a pending native callback. |
| A standalone session lacked managed readiness. The calendar could observe an outer layout div while the host locked the inner fieldset. | [Layer 2](../scope-and-architecture.md#editor-readiness) now supplies readiness through the session. `standaloneSession`, `standaloneReadiness` and `standaloneVeto` cover popup closure, paused date and text callbacks, delayed attachment and EXP-003's browser guard. |
| The order stylesheet selected the vendor's internal date markup. | [Scoped adapter styles](../../../experiments/Mvp01/Sivas.Personalization.Radzen/DateInput.razor.css) supply field width and button clearance. Both Radzen hosts verify computed width and padding. |
| The previous evidence omitted two isolated hosts and a real transfer between editors. | The [graph check](../../../checks/WEB-067/dependencies.cjs) checks direct and transitive dependencies, static assets and source boundaries. The [browser runner](../../../checks/WEB-067/browser.cjs) transfers the actual saved JSON. |

### Consumer configurations

| Host | Configurator | Radzen | Observed behavior |
|---|---|---|---|
| [EXP-006](../../../experiments/EXP-006) | No | No | Applied layouts with neither optional library present. |
| [ConfiguratorOnly](../../../checks/WEB-067/ConfiguratorOnly) | Yes | No | Moved the native delivery date to Shipping and exported 40% width. Replayed the final 35% layout. |
| [RadzenOnly](../../../checks/WEB-067/RadzenOnly) | No | Yes | Applied the 40% export, opened the calendar and changed the date. |
| [EXP-008](../../../experiments/EXP-008) | Yes | Yes | Replayed the same export with the editor disabled. Enabled it and saved 35% width with the same group and field ID. |

Both exports contained only the JSON v1 width and container deviations. The configurator script was identical on the native and combined hosts. The configurator implementation required no changes. The source checks detect known vendor hooks outside the adapter. Review new kinds of vendor integration against the [dependency rules](../scope-and-architecture.md#dependency-rules) as well.

### WEB-067 regression results

The Release solution built with zero warnings and errors. All **66 Core checks** passed without skips. The four graph and footprint runners passed. The local packages were refreshed and the Radzen package's assembly, styles and browser module were checked. No packages were published.

| Browser executions | Passed | Failed |
|---|---:|---:|
| EXP-003, 004, 005 and 006 | 116 + 145 + 202 + 12 = 475 | 0 |
| EXP-007 baseline, A, B and shared isolation and keyboard checks | 606 + 10 = 616 | 0 |
| EXP-008 application, popup and readiness checks | 16 + 14 + 10 = 40 | 0 |
| WEB-067 handoff and standalone checks | 4 | 0 |
| **Total** | **1,135** | **0** |

Count each scenario once per target. The two unadapted control reproductions and 18 comparison runs completed separately. The new tests initially attempted ordinary submit with a decision still open, omitted Blazor event imports in the two hosts and passed a request object to a URL predicate. The affected checks passed after correcting the fixtures and test sequence.

For a native asynchronous binding the application must return the full task through the form helper. Standalone hosts retain responsibility for the [business guard](../scope-and-architecture.md#standalone-sessions). The test hosts use project references and simulated orders. Published package installation and production SIVAS Web integration remain unverified.

## WEB-069 through WEB-074 results

**18 December 2026.** The [architecture audit](../scope-and-architecture.md#thin-editor-wrappers) found three implementation issues. The wrappers exposed only part of the vendor API, the calendar coordinated its own attachment and the adapter imposed the order's date policy. The configurator also lacked independent evidence for reordering and cancellation. The following checks now cover those findings.

| Requirement | Implementation and permanent evidence |
|---|---|
| WEB-069 | Core runs as a plain .NET consumer. EXP-006 uses Blazor without add-ons. [ConfiguratorOnly](../../../checks/WEB-067/ConfiguratorOnly/Consumer.razor) declares two fields in one group. The [browser checks](../../../checks/WEB-067/browser.cjs) reorder, cancel, save and replay the result. They also resize and move a field and transfer its JSON between consumers. The [graph check](../../../checks/WEB-067/dependencies.cjs) excludes vendor assets from that host. |
| WEB-070 | [SivasTextBox](../../../src/Sivas.Personalization.Radzen/SivasTextBox.razor) registers one item and forwards settings and callbacks. The shared [Radzen parameter mapping](../../../src/Sivas.Personalization.Radzen/RadzenEditor.cs) passes explicit vendor parameters and captured HTML attributes. The text editor has no adapter script, startup or lock workflow. |
| WEB-071 | [Metadata comparisons](../../../checks/Sivas.Personalization.Radzen.Checks/Program.cs) check 23 text and 78 date parameters including inherited names, types, event signatures, templates and attribute capture. The generic picker is checked with `DateTime?` and `DateOnly`. Both expose all eight typed layout settings. [InvalidWidth](../../../checks/WEB-067/typed-layout.cjs) requires a compiler type error. [Plain and adapted controls](../../../checks/WEB-067/RadzenOnly/Parity.razor) compare omitted settings, explicit names, trimming, HTML attributes, validation, German formatting, a footer and event counts. |
| WEB-072 | [EditorReadiness](../../../experiments/Mvp01/Sivas.Personalization.Blazor/EditorReadiness.cs) tracks the full callback task. [ConnectedEditorInput](../../../experiments/Mvp01/Sivas.Personalization.Blazor/ConnectedEditorInput.cs) centralizes attachment, failure, stale callbacks and disposal. Layer 2 owns the transition decision. [Readiness checks](../../../checks/EXP-008/readiness.cjs) pause attachment and callbacks, attempt both Save routes and replace the record. The source checks restrict vendor references, adapter scripts and direct lifecycle management. |
| WEB-073 | The external calendar is the only adapter script. Its rationale, boundaries and upgrade checks follow below. |
| WEB-074 | [OrderDateRule](../../../experiments/EXP-008/Components/OrderDateRule.razor) and its [input handler](../../../experiments/EXP-008/wwwroot/orderDate.js) live in the application. The same rule works on a plain picker and a wrapped one. The browser guard respects reported custom validity. The adapter does not inspect the date text or choose the error. |

### External calendar exception

Radzen.Blazor 13.6.1 moves the popup under the document body. The [unadapted control](#before-adaptation) can change a locked record because the fieldset cannot make this external element inert. Public bindings arrive too late to prevent the interaction. The [calendar module](../../../experiments/Mvp01/Sivas.Personalization.Radzen/DateInput.razor.js) associates the external element with its specific trigger, blocks events during locking, closes the popup through Radzen and releases it on removal. Inline calendars have no external popup. The managed attachment lifetime stays in Layer 2. Failure to attach leaves the calendar disabled and vetoes Save and preview.

There are no omitted vendor parameters. Use `TValue` on the generic picker and pass `DateFormat` and `AllowClear` when needed. Label association requires a stable HTML ID. The picker supplies a form-scoped `Name` when omitted, and the text editor supplies an ID when absent. Explicit names remain available. Direct layout settings override matching values in the optional `Layout` preset. Stored JSON is unchanged.

Repeat the [popup](../../../checks/EXP-008/popup.cjs), readiness and [architecture checks](../../../README.md#web-067-architecture-checks) on every Radzen upgrade. These cover the unadapted failure, lock acquisition, two forms, removal, delayed or failed attachment, inline rendering, calendar-only selection and on-demand reopening. Closing without Radzen's registered callback left the on-demand picker closed on the next click. The adapter now passes that callback and suppresses focus restoration during the lock.

### Application input policies

The [policy comparison](../../../checks/EXP-008/policy.cjs) uses `2026-1` in [plain controls](../../../experiments/EXP-008/Components/Pages/DatePolicies.razor) and the personalized order. With vendor normalization the value becomes `2026-01-01`, reaches the application once and can be saved. Under the strict rule the original text remains, the draft stays unchanged and neither Save nor preview proceeds. Escape keeps the edit. Selecting the original day clears the application error without repeating the calculation. The application uses the binding callback for that correction and requires no knowledge of the popup structure.

### WEB-069 through WEB-074 regression results

The Release build passed with zero warnings and errors. All 66 Core checks passed without skips. The four graph and footprint runners, three metadata comparisons and the negative compilation check passed. The local Core, Blazor and Radzen package assemblies matched the tested binaries. The Radzen package also contained the verified browser module, scoped styles and README. No packages were published.

| Browser acceptance cases | Passed | Failed |
|---|---:|---:|
| EXP-003, 004, 005 and 006 | 116 + 145 + 202 + 12 = 475 | 0 |
| EXP-007 baseline, A, B and shared isolation and keyboard checks | 606 + 10 = 616 | 0 |
| EXP-008 application, popup, readiness and policy checks | 16 + 14 + 10 + 2 = 42 | 0 |
| Architecture, independent consumers and vendor parity | 7 | 0 |
| **Total** | **1,140** | **0** |

Count each case once per target. The two unadapted control reproductions and 18 EXP-007 comparison runs completed separately. The new cases exposed an on-demand reopening failure and a test that read a neighboring input's toggle label. Both passed after correction. The order also passed correction by calendar, including same-day selection by mouse and keyboard. Hosts using the shared text editor were retested after adjusting the visibility of its label and validation message.

## Limits and next step

Tested with .NET SDK 10.0.400, Interactive Server and Chrome 158.0.8127.91. The adapter depends on the observed popup structure, close callback and Radzen client helpers. Recheck these when upgrading. The tests check the full parameter surface by reflection and representative browser behavior. They do not exhaust all parameter combinations, cultures, time zones, reconnection, touch, assistive technology or production SIVAS Web authorization and persistence.

[EXP-009](EXP-009-external-popups.md) tested a filterable list in an isolated application and retained the calendar exception. A production SIVAS Web lookup remains unverified. Future configurator library selection remains [TBD](../open-questions.md#layout-investigations).
