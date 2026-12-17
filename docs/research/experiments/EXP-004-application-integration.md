# EXP-004 · Application integration

**17 December 2026 · Research experiment.** This follows the [migration plan](../proposals/EXP-004-application-integration.md) and [WEB-051 through WEB-059](../live-configurator-acceptance.md#application-integration). The [EXP-003 comparison](EXP-003-live-configurator.md#closeout) is pinned at `f479564`. Use `995e4b1` for the plain EXP-004 forms, committed before integration.

## Baseline

[Sales order](../../../experiments/EXP-004/Components/Pages/Home.razor) supports native Blazor and a Radzen Carrier. [Receiving checklist](../../../experiments/EXP-004/Components/Pages/Checklist.razor) edits a working copy and simulates a parent accepting a batch. Both plain forms used the same business checks as their personalized equivalents. All three passed on the plain build. The plain project had no references to either personalization library and no page JavaScript. EXP-003 supplies linked datasets, existing editor wrappers and registration fixtures only after integration.

## Stage 1 · Guard and session

The [screen owner](../../../src/Sivas.Personalization.Blazor/SivasPersonalization.razor.cs) keeps one session above the keyed form. The [browser module](../../../src/Sivas.Personalization.Blazor/SivasPersonalization.razor.js) watches its business region, tracks edits and pending composition separately, and locks only that region. A matching lease is required for release.

The Release build was clean. All four [guard checks](../../../checks/EXP-004/guard.cjs) and eight native and Radzen runs of `GuardedEntry`, `InvalidEntry`, `PreviewBarrier` and `StructuralEditBarrier` passed. With acquisition delayed, the guard preserved an edit made before locking and prevented submission while Blazor still showed enabled controls. The other cases included incomplete and optional numbers and dates, retyping, composition, stale release, disposal and two mounted forms.

## Stage 2 · Decisions and layout delivery

The application supplies record identity, its edit context and current business readiness. Save and Discard acknowledge success through [RecordOperation](../../../src/Sivas.Personalization.Blazor/RecordOperation.cs). The framework keeps the browser lock through the decision and layout presentation. Application navigation remains a business decision. The existing configurator stays in the Blazor library. Separate packaging and a replacement UI API remain deferred.

The first continuation check failed on both editor paths. A captured dirty flag was still true after the application acknowledged the save. The owner now reads live application readiness and checks the current form after rendering. A generation separates real record replacement from recreating editors on the same record. External layouts carry increasing revisions per mounted preference scope. Older and repeated revisions are ignored. A new complete delivery can supersede an earlier pending layout even when it restores the accepted preferences, as in EXP-003.

The [workflow checks](../../../checks/EXP-004/workflow.cjs) covered a delayed Save across A → B → A, a late navigation decision, disposal, duplicate clicks, delivery order and reset from a saved initial layout. The [inherited browser suite](../../../checks/EXP-003/browser.cjs) ran against the migrated host. The order form still supports all seven datasets, native and Radzen editors, direct gestures, keyboard interaction, validation and JSON replay.

## Stage 3 · Reuse

The checklist uses the same contract with its own validation and batch save. A staged change alone cannot authorize preview. Rejection left the working copy editable. After confirmation the original request resumed once. A queued width change waited until Cancel. The [paired fixture](../../../experiments/EXP-004/Components/Pages/Paired.razor) let either form save independently during preview on the other.

The [checklist checks](../../../checks/EXP-004/checklist.cjs) exposed a nullable input issue. Typing a lone minus sign produced an empty value with `badInput` set. On blur, the native change reached Blazor as a valid null and the first implementation saved it. The guard now suppresses an unparseable change, preserves the invalid state and delivers a later correction once. The check covers both explicit discard and intentionally clearing the value. Focus also follows the rendered notice when a screen has no dataset selector.

## Integration cost

Compare the four page files against the plain commit with `git diff -w 995e4b1 ea4fd1d -- experiments/EXP-004/Components/Pages/Home.razor* experiments/EXP-004/Components/Pages/Checklist.razor*`. The [measurement rule](../verification-plan.md#implementation-overhead) counts additional nonblank wiring lines without subtracting removals. Each cell shows additions / removals. Classification is a manual estimate.

| Category | Order | Checklist |
|---|---:|---:|
| Recurring Razor wiring | 15 / 6 | 12 / 5 |
| Recurring C# wiring | 20 / 16 | 8 / 2 |
| **Recurring total** | **35 / 22** | **20 / 7** |
| Screen, section, group and field declarations and defaults | 37 / 49 | 14 / 13 |
| Other changes including fixtures, diagnostics, moved logic and blank lines | 238 / 42 | 10 / 0 |
| **Raw page diff** | **310 / 113** | **44 / 20** |

Both forms exceeded the provisional target of **fewer than 20 additions**. The order form has a separate navigation prompt and a record switch with its own stale-result check. The checklist has two successful Save paths and a separate Discard action. Both wire the owner, business region, actions, notice and submit handler. Review these repeated declarations and acknowledgements first. Keep the decision to replace an order or accept a batch in application code. The earlier EXP-003 estimate of 69 net lines included declarations and used a different plain baseline.

The following ranges identify recurring wiring in the pre-audit implementation at `ea4fd1d`.

| File | Added line ranges | Removed ranges in `995e4b1` |
|---|---|---|
| Home.razor | 19–20, 28–32, 35, 42, 51–52, 58–59, 118, 239 | 27, 38–39, 45–46, 123 |
| Home.razor.cs | 5, 16–17, 28, 112, 114–116, 152, 154–162, 166, 200 | 13, 38–39, 43, 45–49, 80, 82–84, 88, 90–91 |
| Checklist.razor | 14–15, 19, 22, 24–25, 27, 30–31, 62, 67, 105 | 17, 24–25, 55, 60 |
| Checklist.razor.cs | 2, 9–10, 83, 102, 120, 163, 172 | 72, 150 |

The shared Blazor changes added 619 lines and removed 8, including 185 lines for the guard. The project, imports, program and app shell added 14 setup lines, including linked fixtures. Shared host CSS changed by +16/−3. Core and the existing Radzen wrapper were unchanged. There are zero page scripts and no application interop, session construction, presentation waits or personalization lifecycle overrides. The order page’s explicit refreshes instrument editor mounts and the forced replacement fixture.

## Verification and limits

The following totals describe the implementation at `ea4fd1d`. See [audit regressions](#audit-regressions) for subsequent checks.

Use the [run instructions](../../../README.md#run-exp-004). The Release solution build completed with zero warnings and errors. The Core console runner reported `Passed: 63, Failed: 0, Skipped: 0`. On Chrome 158 and Interactive Server the browser checks passed as follows.

| Runner | Passed | Failed |
|---|---:|---:|
| Inherited registration, native and Radzen cases | 112 | 0 |
| Paired business behavior | 3 | 0 |
| Guard and teardown | 4 | 0 |
| Workflow and replacement | 6 | 0 |
| Checklist and paired forms | 5 | 0 |

For the Core run, the commands were `dotnet build checks/Sivas.Personalization.Core.Checks -c Release --no-restore --tl:off -v:q` and `dotnet run --project checks/Sivas.Personalization.Core.Checks -c Release --no-build`. The original EXP-003 host also passed six compatibility runs of `GuardedEntry`, `PreviewBarrier` and `MixedSession` with its explicit session and the updated shared library. These six runs are separate from the EXP-004 counts.

These results cover the tested native controls and the composed Radzen Carrier. The checklist note buffers text until change. It does not simulate a vendor popup rendered outside the form. Out-of-region editors, arbitrary programmatic changes, disconnect recovery, physical touch, durable persistence and performance remain unverified. A change of user or preference scope requires a fresh keyed owner. The [personalizer packaging and replacement API](../sivas-web-requirements.md#personalizer-ui) remain deferred.

## Audit regressions

The [audit checks](../../../checks/EXP-004/audit.cjs) exercise issues found after the original acceptance run.

- **WEB-057 · Stale decisions.** Six cases failed before the fix and passed afterward. Layout and navigation buttons now belong to the prompt that rendered them. Late clicks after replacement, Keep editing or reopening the same request cannot save or discard the record.
- **WEB-054 · Deferred layouts.** Two cases failed before the fix and passed afterward. The latest waiting layout applies once when the guard finishes starting or when the previous record finishes saving. Neither case requires an extra user action. A browser veto does not schedule another check on every render.
- **WEB-053 · Screen isolation.** Three cases failed before the fix and passed afterward. Clicking a label now focuses the intended native or Radzen editor. The quantity check also verifies the edited record and focus after a remount. The two-order and order/checklist fixtures check document-wide ID uniqueness and local label and ARIA targets. The host sets a distinct `IdPrefix` for the additional instance. Layout keys and JSON stay the same.

The combined Release build had zero warnings and errors. All 141 browser checks passed on EXP-004 (112 inherited, 18 original integration checks and 11 audit regressions). The EXP-003 host separately passed `Registration`, `GuardedEntry` and `MixedSession` with both native and Radzen editors.
