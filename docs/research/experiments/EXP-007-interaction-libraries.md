# EXP-007 · Configurator interaction libraries

**MVP 01 · Layer 2 · Closed 21 December 2026** · [Plan](../proposals/EXP-007-interaction-libraries.md) · [Requirements](../sivas-web-requirements.md#live-configurator) · [Acceptance](../live-configurator-acceptance.md) · [Reproduce](../../../README.md#run-exp-007)

## Closure

**Decision for [Q-028](../open-questions.md#layout-investigations).** Retain the existing configurator and its direct placement lookup. Keep interact.js, dnd-kit and the experimental Layer 1 insertion projection confined to the comparison host and its checks. The production libraries and reference application gain no interaction dependency.

The [projected placement comparison](#projected-insertion-targets) found that native selection needed less integration code than either library with the same placement data. All three alternatives added work to the existing path. The original comparison below dates from 18 December 2026. Its drivers remain available alongside the three projected variants. The [combined regression](../mvp-01-closeout.md#combined-verification) verifies the closure together with the form lifecycle changes.

On the combined Release build, median first entry in the local browser was 90.65 ms for the existing configurator, 90.55 ms for Native, 120.00 ms for Zones and 122.05 ms for Virtual. On the single group of 400 fields, median first move feedback was 5.90, 6.15, 7.60 and 10.45 ms respectively. These repeat measurements use the same local setup and [sample limits](#decision-and-limits) as the comparison below.

### What would justify another comparison?

The [Web requirements](../sivas-web-requirements.md#live-configurator) govern the comparison. The [native inventory](../../reference/sivas-personalization-requirements.md) and [Web proposals](../sivas-web-requirement-ratings.md) provided additional scenarios. FM-05 considers organization within a declared hierarchy. DX-04 defers creating groups and tabs. Changing colors, labels or text size alone does not require a different drag engine.

Only interact.js and dnd-kit reached the browser trials. The other five assessments below are design judgments from the scope review. The examples describe possible future work and carry no implementation commitment.

| Candidate | When to reconsider | Cost or constraint to check |
|---|---|---|
| [interact.js](https://interactjs.io/docs/snapping/) | Snapping to neighboring edges or sizes during touch and pointer resize | Preserve automatic widths, fractional bounds, wrapping and keyboard equivalents. Compare simple presets with native code first. |
| [dnd-kit DOM](https://dndkit.com/concepts/droppable/) | Picking up a field by keyboard and moving it through scrollable sections or inactive tabs | Check announcements, focus, target priority and revocation. Keep [optimistic sorting](https://dndkit.com/concepts/sortable/) disabled while Core validates the edit. |
| [GridStack](https://gridstackjs.com/) | A dashboard that accepts grid coordinates and packing | Converting existing percentages and fixed sibling positions to cells would change the form contract. |
| [Radzen DropZone](https://blazor.radzen.com/dropzone) | A vendor-specific board or list | A Radzen dependency in the shared configurator would violate [WEB-067](../sivas-web-requirements.md#architectural-separation). |
| [Pragmatic Drag and Drop](https://github.com/atlassian/pragmatic-drag-and-drop) | Native browser dragging with nearest-edge detection | Prove the exact 5 px activation threshold and accessible alternative actions. Resize remains separate. |
| [Moveable](https://daybrush.com/moveable/release/latest/doc/Moveable.Snappable.html) | Alignment guides or multi-selection in a visual designer | Account for a second control overlay, synchronization after wrapping and keyboard behavior. |
| [SortableJS](https://github.com/SortableJS/Sortable) | Simple list sorting | Account for [Blazor DOM reconciliation](https://devblogs.microsoft.com/dotnet/introducing-blazor-sortable/) and protected positions. |

### Why the second comparison mattered

The original A and B drivers identified a group, then shared the existing edge and insertion calculations. The review identified 58 of 94 active lines in the [placement block](../../../src/Sivas.Personalization.Configurator/SelectionLayer.razor.js#L234) for investigation. Geometry and target lookup accounted for 30 lines, and insertion and indicator placement accounted for 28. This was an estimate of code to examine. After including the projection, adapters and host integration, [measured maintenance cost](#maintained-source) increased for every alternative.

The [fixed-field case](../../../checks/EXP-003/move.cjs#L105) illustrates the boundary. Dropping after Carrier can mean slot 3 because Tracking occupies slot 2. Core supplies the legal choice, the browser locates its marker after Tracking, and Core rechecks the edit on release. A group-background drop can display the same slot while submitting an automatic position. Converting that preview into an explicit order would change future replay.

Keep a native implementation using the same placement data as the control for any new engine trial. Measure total first-party work and payload with equivalent packaging. Test a real touch device, screen-reader announcements, [single-pointer alternatives to dragging](https://www.w3.org/WAI/WCAG22/Understanding/dragging-movements.html), scrolling, zoom and realistic network delay. Require a demonstrated usability or maintenance benefit with the [existing safeguards](../live-configurator-acceptance.md#exp-007-projected-placement-comparison) intact.

## Recommendation

Keep the [EXP-006 configurator](EXP-006-optional-configurator.md). Both candidates increased the amount of first-party code and added a browser dependency. Neither removed the difficult rules for placement, preview or cancellation. The experiment leaves the framework, application pages and JSON v1 unchanged.

## Comparison

The [host](../../../experiments/EXP-007/EXP-007.csproj) links the EXP-005 pages, stylesheet, native and Radzen inputs, check fixtures and datasets. A [document-level import map](../../../experiments/EXP-007/Components/App.razor) selects one driver before interactive rendering. Only entering preview loads its modules. The baseline uses the original [selection layer](../../../src/Sivas.Personalization.Configurator/SelectionLayer.razor.js). The hash of the 155 files covered by the [baseline](../proposals/EXP-007-interaction-libraries.md#comparison) was identical before and after the experiment.

| Concern | Baseline | A · [interact.js](../../../experiments/EXP-007/wwwroot/a/driver.js) | B · [Hybrid](../../../experiments/EXP-007/wwwroot/b/driver.js) |
|---|---|---|---|
| Resize input | Pointer events | interact.js 1.10.29 | Same as A |
| Move input and group detection | Pointer events and group rectangles | interact.js drag events and drop zones | @dnd-kit/dom 0.5.4 pointer sensor and pointer intersection |
| Keyboard movement | Arrow key handler | Arrow key handler | dnd-kit keyboard sensor, one operation per key |
| Placement | SIVAS legal slots | Same | Same |
| Preview | Existing selection layer | Shared candidate preview | Shared candidate preview |

[Candidate preview code](../../../experiments/EXP-007/wwwroot/preview.js) retains the baseline geometry, property feedback and .NET transaction logic in one experimental copy for A and B. It binds a driver instead of implementing every gesture directly. The shared [resize adapter](../../../experiments/EXP-007/wwwroot/interact.js) reads the library events. The libraries leave CSS percentages, automatic sizing, keyboard resize, 8 px hit area, pending presses and authorization to SIVAS. Both distance checks are strict, so the adapters use the representable number immediately below five to include exactly 5 CSS px.

## Integration findings

- **A.** Drop zones identify the group. Insertion still depends on the hovered field edge, the legal slots before it and the source's old position. The adapter disables the library cursor so the same grab and resize cues remain visible. Each form registers and retires its own zones.
- **B.** The default pointer sensor captures on the document body and prevents clicks. The permission change during `MoveUnavailableTarget` then failed. The experimental sensor overrides activation and keeps the original control's pointer capture. The adapter reconciles buttons and groups after rerenders and checks the final pointer against current target shapes, including between scheduled frames.
- **Reordering.** The hybrid uses dnd-kit for input and collision detection. Automatic sortable DOM movement would move rendered fields before authorization and cannot infer temporarily hidden slots. Even a legal move may have to append without reordering. The adapter therefore requests a legal SIVAS slot instead of applying an optimistic DOM sort. The proposed full replacement of reordering did not materialize.
- **Accessibility.** The default dnd-kit feedback and accessibility plugins were omitted. The feedback plugin can relocate elements, and the accessibility plugin assigns drag semantics and pressed state to its activator. The existing buttons already represent field selection and use different keyboard commands. All variants retain the same buttons, focus handling and feedback. There is no demonstrated gain in screen reader behavior.
- **Future work.** interact.js could help if richer snapping or touch gestures become requirements. A keyboard drag mode with explicit pick-up and drop could make more of dnd-kit's facilities useful. Neither capability was tested. The open [layout questions](../open-questions.md#layout-investigations) remain unchanged.

## Code and assets

The [source check](../../../checks/EXP-007/footprint.cjs) counts nonblank physical lines excluding whole-line `//` comments. Named function declarations exclude inline callbacks and methods. All variants retain 324 Razor lines including embedded C#, 134 standalone C# lines and 132 CSS lines. No variant requires extra screen markup or application interop.

| Driver | First-party JS lines | Named JS functions | Modules | Raw JS bytes | Gzip bytes |
|---|---:|---:|---:|---:|---:|
| Baseline | 517 | 35 | 1 | 26,805 | 6,396 |
| A | 568 (+9.9%) | 41 | 4 | 128,342 | 36,806 |
| B | 620 (+19.9%) | 43 | 11 | 372,557 | 94,134 |

A and B share 522 lines, including resize. The counts replace the original gesture module once per candidate. They exclude the selector, test harness, third-party code and 36 lines of [asset preparation](../../../experiments/EXP-007/prepare.mjs). Both candidates also require package restoration, local asset staging and version maintenance. [Pinned dependencies](../../../experiments/EXP-007/pnpm-lock.yaml) and their license notices are staged locally. The check verified the experimental vendor routes are absent from all four earlier Release hosts.

Asset counts cover only modules loaded for the gesture driver on first use, including runtime dependencies. The [measurement runner](../../../checks/EXP-007/compare.cjs) retrieves original response bodies, removes duplicate URLs and computes gzip level 9 per module. These are reproducible payload estimates. They exclude the common Blazor runtime and styles, HTTP overhead, caching and license files. The interact.js distribution is minified. The baseline, adapters and dnd-kit ES modules are served as shipped or written, without an extra optimization step.

## Interaction measurements

The runner used Chrome 158.0.8127.91, a 1440 × 940 viewport and Interactive Server on loopback. It rotated the order for three rounds with both native and composed Radzen editors, one page at a time. Each page was a fresh browser context with routing enabled for the same interop probe. The runner verified loaded modules, accepted commands, resulting positions and widths, and zero business changes or submits.

| Timing in ms · median / p95 | Baseline | A | B |
|---|---:|---:|---:|
| Personalize click to first 8 px edge | 90.60 / 120.50 | 121.60 / 149.90 | 136.50 / 153.00 |
| Preview label to first 8 px edge | 30.80 / 63.10 | 62.75 / 93.60 | 78.20 / 94.00 |
| Resize input to feedback | 1.05 / 1.90 | 1.25 / 2.60 | 1.45 / 2.80 |
| Reorder input to feedback | 0.80 / 2.20 | 1.15 / 2.30 | 1.60 / 3.20 |
| Resize release to feedback hidden | 31.10 / 32.00 | 30.60 / 33.60 | 30.05 / 33.90 |
| Reorder release to feedback hidden | 30.80 / 31.80 | 31.00 / 32.50 | 30.35 / 31.60 |

Entry uses six observations per variant. The nearest-rank p95 is the maximum for that small sample. Each other row uses 24 gestures per variant after one warm-up round trip per page and action. Quantity alternates between 75% and 40%. Reference alternates between slots 4 and 2. Feedback is the first visible output mutation after a single pointer move. It measures DOM updates, with no claim about display paint or sustained dragging. The small differences after startup offer little reason to switch. The first-use difference warrants more attention, especially for B.

Chrome's median layout and style recalculation counts were 6 and 9 for resizing, 8 and 13 for reordering, identical across drivers. The median was two .NET-to-JS refresh requests per action. The JS-to-.NET median was two calls per resize and three per reorder. Reordering also issued a trailing cancellation after End consumed the token. The first measurement assumed exactly two calls. The final probe counts the cleanup and independently requires a successful End and the intended edit.

## Regression results

The Release solution built with zero warnings and zero errors. All 66 Core checks passed, with none skipped. Both the [standalone consumer check](../../../checks/EXP-006/dependencies.cjs) and the EXP-007 host dependency isolation check passed.

| Browser executions | Scheduled | First pass on final build | Passed on targeted rerun |
|---|---:|---:|---:|
| Original EXP-003, EXP-004, EXP-005 and EXP-006 coverage | 475 | 474 | 1 |
| EXP-007 baseline | 202 | 202 | 0 |
| EXP-007 A | 202 | 202 | 0 |
| EXP-007 B | 202 | 201 | 1 |
| [Variant switching and withdrawal](../../../checks/EXP-007/isolation.cjs) | 4 | 4 | 0 |
| [Keyboard and accessibility tree](../../../checks/EXP-007/keyboard.cjs) | 6 | 6 | 0 |
| **Total** | **1,091** | **1,089** | **2** |

Each comparison run covers the 195 EXP-005 scenarios plus the seven EXP-006 combined checks. Totals include repeated compatibility cases. They exclude setup probes, benchmark samples and extra successful retries. The first 475 are the original suites on their respective hosts. The original framework files remained unchanged throughout.

- **Original EXP-004.** Native `SaveBoundary` reported a browser console error. Both editor paths passed in isolation. The runner retained no message detail to establish a cause.
- **Hybrid.** Radzen `ResizeLimits` observed a zero-width handle immediately after applying Combined. Both paths passed in isolation and again with all three variants running concurrently. The entry timings show a real interval between the preview label and usable hit areas. The evidence is consistent with a readiness race but does not establish its cause. No original assertion was relaxed.
- **New checks.** Switching drivers loaded only the selected dependencies. With two previewing forms sharing local field IDs, dragging over the second offered no insertion. Removing the first mid-drag preserved the second's keyboard operation and a fresh pointer move succeeded after re-entry. Chrome exposed one named, pressed button with all four shortcuts, retained focus through keyboard reorder and resize and returned focus on Cancel.
- **During development.** A linked stylesheet initially returned an empty response. Automatic sizing failed even on the baseline. The host now serves the exact EXP-005 stylesheet from its output directory. The first comparison also exposed a cursor override in A and the document-wide click issue in B. All suites for all three variants were rerun with those fixes.

## Limits

The measurements describe one implementation of each candidate on the same form. Alternative designs, additional bundling, large forms, other browsers, physical touch, assistive technology output, WAN latency, sustained frame rates and long-term maintenance cost remain unmeasured. Both libraries remain confined to EXP-007.

## Projected insertion targets

**21 December 2026 · Q-028 follow-up** · [Run instructions](../../../README.md#run-exp-007) · [Acceptance](../live-configurator-acceptance.md#exp-007-projected-placement-comparison)

**Keep the current configurator.** Exposing legal insertion choices lets either library choose physical targets without rearranging fields or asking the server on each move. Native pointer events also consume the same choices with a small rectangle search. Neither library removed the work of defining physical zones, placing feedback, guarding commits or recovering from rerenders.

### What the comparison controls

The original baseline, A and B remain selectable. The three additional drivers hold input handling constant to isolate **target selection**. Each uses native pointer capture, 5 px activation, 8 px edge, resize, keyboard, focus, cancellation and the guarded Begin/End/Cancel bridge. No application changes, production library changes or new package dependencies were required.

- The experiment's [Layer 1 projection](../../../experiments/EXP-007/Core/InsertionProjection.cs) consumes the same [inspected capabilities](../../../src/Sivas.Personalization.Core/LayoutEditor.cs#L69) in all three drivers. Fixed resident positions are absent, while hidden movable siblings retain their rank. For each distinct slot list and legal order it supplies the before/after choices for an earlier source and for an unshifted boundary. Arrivals use the latter. This replaces a draft source-by-slot matrix with two pairs per boundary, independent of how many fields share that slot list. Width limits, protected arrivals, permissions, order preservation and final revalidation stay in [Core](../../../src/Sivas.Personalization.Core/LayoutEditor.cs#L235).
- [ComparisonTools](../../../experiments/EXP-007/Components/ComparisonTools.razor) subscribes to the same public layout view as the editor. The [standalone wrapper](../../../experiments/EXP-007/Components/SivasConfigurator.razor) covers the registration fixtures. Both are local to the host. The projection is a sibling of the existing overlay or part of the standalone content. The original slot and destination metadata is still present.
- The [shared browser module](../../../experiments/EXP-007/wwwroot/projected.js) reads one projection at gesture start and measures the groups and visible members again at presentation and release. It maps the outer quarters to the supplied choices, suppresses the source and no-ops, and adds a background per group. An unavailable inner group masks a permitted group beneath it. Only a permitted arrival has a background edit. Header, empty-group and automatic-only moves show the projected order and effective width but leave the submitted position empty. An explicit trailing-edge insert can skip a fixed field and place its marker after that field.
- [Native](../../../experiments/EXP-007/wwwroot/native/driver.js) takes the first containing rectangle in priority order. [Zones](../../../experiments/EXP-007/wwwroot/zones/driver.js) configures separate group and edge interactables. It calls interact.js 1.10.29's [dropCheck](https://cdn.jsdelivr.net/npm/interactjs@1.10.29/dist/interact.js) on each candidate until a hit. Center overlap with a zero-size pointer rectangle includes exact boundaries. [Virtual](../../../experiments/EXP-007/wwwroot/virtual/driver.js) pools element-free [Droppable](https://cdn.jsdelivr.net/npm/@dnd-kit/dom@0.5.4/index.js) instances, assigns measured rectangles and priorities, and uses [pointerIntersection](https://cdn.jsdelivr.net/npm/@dnd-kit/collision@0.5.4/dist/index.js) and [sortCollisions](https://cdn.jsdelivr.net/npm/@dnd-kit/abstract@0.5.4/index.js). It loads no interact.js. Neither vendor controls the Blazor DOM or drag lifecycle in this comparison. Both low-level integrations need rechecking on upgrades.

The group priority and marker rules remain shared application-independent code. Precomputing the logical answers does not give a library knowledge of the physical edge on a wrapped row. The three alternatives construct all targets on a move, whereas the control first finds the containing group. The implementation therefore measures the cost of this representation as well as dispatch overhead. Compare each library with **Native** to isolate its incremental cost.

### Maintained source

[Footprint](../../../checks/EXP-007/footprint.cjs) counts active physical lines under the original convention. The current configurator has 350 shared Razor lines including embedded C#, 193 standalone C# and 132 CSS. Each hypothetical alternative replaces the current 529-line JS module once. The experiment keeps a separate copy of the shared gesture code to avoid a production dependency on the comparison.

| Variant | Shared projected JS | Driver JS | Additional Layer 1 C# | Additional Razor | Total including unchanged code | Change |
|---|---:|---:|---:|---:|---:|---:|
| Control | — | 529 | — | — | 1,204 | — |
| Native | 538 | 9 | 34 | 64 | 1,320 | +116 |
| Zones | 538 | 27 | 34 | 64 | 1,338 | +134 |
| Virtual | 538 | 31 | 34 | 64 | 1,342 | +138 |

The 64 lines include experimental integration for both host styles. Even excluding it, both library drivers require more first-party source than Native. The table excludes navigation, test fixtures, comparison harness, vendor sources, licenses and the 36-line staging script. These numbers measure source maintained for an alternative, not engineering hours. Actual lab maintenance also includes keeping the copied module in sync with the control.

### Comparative measurements

.NET 10.0.400 Release, Interactive Server on loopback, Chrome 158.0.8127.91 and a 1440 × 940 viewport. Browser suites finished before timing. The [comparison runner](../../../checks/EXP-007/compare.cjs) rotated four variants across four rounds, each with native and Radzen inputs on fresh pages. Eight first entries and 32 gestures of each kind per variant follow the original timing definitions. Entry p95 is the maximum of eight samples. The payload is the sum of unique first-use gesture modules, gzip level 9 per module. No extra bundling or application runtime is included.

A separate three-round reproduction of the historical control/A/B comparison on today's sources measured 6,617 / 36,923 / 94,251 gzip bytes, median entry 91.35 / 121.50 / 122.55 ms and median reorder feedback 0.60 / 1.00 / 1.25 ms. The original measurements above remain the record for the earlier snapshot. The 24 EXP-011 timing observations also completed separately.

| Driver | Modules | JS bytes / gzip | Entry ms | Resize feedback ms | Reorder feedback ms | Reorder release ms |
|---|---:|---:|---:|---:|---:|---:|
| Control | 1 | 27,506 / 6,617 | 90.45 / 120.30 | 0.80 / 1.80 | 0.95 / 1.70 | 30.45 / 32.80 |
| Native | 2 | 28,547 / 7,043 | 90.95 / 123.40 | 1.00 / 1.90 | 0.65 / 1.50 | 31.25 / 33.40 |
| Zones | 3 | 128,779 / 36,659 | 121.90 / 122.60 | 0.85 / 2.00 | 0.80 / 1.70 | 30.75 / 32.30 |
| Virtual | 9 | 270,757 / 63,685 | 121.75 / 149.20 | 0.80 / 1.80 | 0.80 / 1.70 | 31.25 / 34.20 |

Times are median / nearest-rank p95. All drivers had two median JS-to-.NET calls per resize, three per reorder including cleanup, and two refreshes per edit. Median layout/style recalculations were 6/9 and 9/13 respectively. Median resize release ranged from 31.25 to 31.75 ms. No vendor reduced the server work. Native already reached sub-millisecond median reorder feedback. Relative to Native, Zones added 29,616 gzip bytes and Virtual added 56,642. Both added about 31 ms to median entry in this run.

### 400-field forms

The [dense runner](../../../checks/EXP-007/dense.cjs) tests [20 groups of 20](../../../experiments/EXP-016.Combined/Components/Dense.razor) and [one group of 400](../../../experiments/EXP-007/Components/SingleGroup.razor) in four rotated rounds. Each fresh page moves the first field after its neighbor, verifies position 2 and saves. The runner compares the standard metadata and the entire projection for equality across drivers. It requires exactly one inbound render batch containing the movement table on entry. The received size below is that decoded WebSocket payload including the rest of the batch. HTTP, protocol framing and wire compression are excluded.

| Shape | Standard movement data and indices | Additional JSON | Separate gzip estimate | Control batch | Each projected batch | Increase |
|---|---:|---:|---:|---:|---:|---:|
| 20 × 20 | 24,163 B | 3,273 B | 348 B | 367,238 B | 370,636 B | 3,398 B |
| 1 × 400 | 2,718 B | 34,561 B | 5,119 B | 347,549 B | 382,236 B | 34,687 B |

There are two shared rows with 20 and 21 boundaries for the split form and one row with 400 boundaries for the single group. The projection is linear in the total length of distinct slot lists. The former per-source draft would require 160,000 source/slot combinations in the single group before omitting no-ops. This is a structural estimate. The draft was replaced before benchmarking.

| Layout | Driver | Entry | First feedback | Subsequent feedback | Release |
|---|---|---:|---:|---:|---:|
| 20 × 20 | Control | 120.85 | 5.35 | 1.70 | 39.05 |
| | Native | 136.35 | 7.75 | 2.40 | 39.90 |
| | Zones | 152.55 | 7.15 | 2.80 | 40.90 |
| | Virtual | 168.00 | 11.30 | 2.70 | 37.45 |
| 1 × 400 | Control | 121.65 | 5.65 | 2.15 | 32.80 |
| | Native | 120.50 | 6.40 | 2.30 | 32.35 |
| | Zones | 136.80 | 8.15 | 2.35 | 32.50 |
| | Virtual | 151.70 | 13.70 | 3.30 | 32.10 |

All figures are milliseconds, medians of four entries, first moves and releases, and 24 further pointer movements per cell. Entry ends when the last handle has visible measured geometry. Feedback ends at an output mutation, release at feedback removal. These are isolated movements, not sustained frame rates. An early run timed out on Virtual because the runner treated a hidden button's border as usable width. It now verifies visibility and the actual press target. A diagnostic also found that summing all inbound traffic could include initial rendering. Both layouts and all drivers were remeasured with the batch-specific counter. The separate gzip estimate applies only to the extra JSON.

### Correctness and recovery

[ProjectedEdgeReplay and ProjectedArrivalReplay](../../../checks/Sivas.Personalization.Core.Checks/EditChecks.cs) replay source removal across a fixed resident with a hidden sibling, verify the legal arrival on either side of a fixed slot and reject stale receiving permission. The [placement checks](../../../checks/EXP-007/placement.cjs) compare identical published choices, intercept the real Begin/End bridge, exercise release in the same browser turn, and force a failed connect acknowledgement. The retry must reuse the connection and commit exactly once. Disabling each vendor detector prevents the legal drop, demonstrating that neither driver silently retries with native selection. A separate overlap case puts the prohibited section over an eligible group using CSS. It verifies geometric occlusion. Arbitrary nested-container editing remains outside MVP 01.

The inherited suite covers the 4/5 px and 8 px boundaries, automatic and fractional sizing, body and edge selection, protected and hidden slots, empty destinations, reorder vetoes, permission withdrawal, delayed commands, cancellation and re-entry. The projected isolation and keyboard suites also exercise asset selection, withdrawal with two forms sharing field IDs, named buttons, pressed state, shortcuts and focus through keyboard edits.


**Regression result, 21 December 2026.** The [third audit baseline](../mvp-01-closeout.md#third-audit-baseline) still passes on this snapshot. The table counts a case only once per intended host and editor path. The published reference rerun and preliminary diagnostic attempts are excluded. Controls and timing observations are separate.

| Suite | Passing cases |
|---|---:|
| Core including two new projection checks, Native and Radzen contracts | 81 + 13 |
| EXP-003 through EXP-006 | 477 |
| EXP-007 original control, A and B, isolation and keyboard | 3 × 202 + 10 |
| EXP-007 projected drivers, isolation, keyboard and focused checks | 3 × 202 + 10 + 14 |
| EXP-008 and WEB-067 | 49 |
| EXP-009 through EXP-012 | 176 |
| EXP-013 through EXP-015 | 351 |
| EXP-016 | 72 |
| Reference and form contracts | 13 + 29 |
| **Total** | **2,507** |

Passed: 2507, Failed: 0, Skipped: 0

The Release build succeeded with zero warnings and errors. All 39 outputs shared one Core binary. The 13 reference scenarios passed in development and published output, where all six library binaries matched and no experiment assembly was present. Both typed-width rejection checks, dependency and asset checks, six packs, package inspections, 17 historical control reproductions, both EXP-018 numeric modes and five EXP-017 callback publish modes passed. Native trimming still reports IL2060 and IL2091. AOT was excluded.

An application update interrupted the initial EXP-003 to EXP-005 runs. They restarted from the beginning. An early Native run failed standalone unnamed movement and both 390 px dataset checks. The host now supplies the projection to standalone sessions and wraps the expanded navigation. A stale pre-fix Virtual run also reported registration failures, browser console errors and timeouts. It was stopped and excluded. That runner did not capture the console details, so the exact cause of those errors is unknown. The corrected host passed the targeted cases and all six complete driver suites. The initial focused reconnect check timed out starting the drag. The fixture now scrolls the source into view, checks the pressed handle, uses its real pointer ID and moves 6 px to establish an active gesture. The inherited 4/5 px assertions are unchanged. No final matrix assertion was waived.

### Decision and limits

Keep the existing production path. If an editor needs reusable insertion choices, first compare a compact Layer 1 representation against today's direct lookup. This implementation pays for two sets of metadata and reconstructs physical targets across all groups. The larger single-group batch and first-move overhead make adoption unattractive. If future work needs alignment guides, scrollable nested targets or a keyboard pickup/drop workflow, compare that specific capability against the native alternative. Require a demonstrated usability or maintenance benefit while retaining guarded edits and optional loading.

This comparison covers one implementation per driver, one browser and loopback latency. Network distance, real touch hardware, spoken assistive technology output, continuous dragging, tree-shaken bundles, arbitrary nested layouts and long-term maintenance cost remain open. No production editor or lifecycle change was adopted.
