# EXP-019 · Editor identity across groups

[Plan](../proposals/EXP-019-editor-identity.md) · [Run instructions](../../../README.md#run-exp-019) · [Form](../../../experiments/EXP-019/Components/Workspace.razor) · [Checks](../../../checks/EXP-019/browser.cjs)

**Closed. Keep the nested renderer.** Giving editors stable keys under one section preserved the running components and their bindings across groups. Named slots also preserved the tested group layouts and keyboard order. Moving a focused text input triggered a binding in both keyed variants. Blocking the event left visible text out of sync with the model even after Tab.

## Comparison

The same [Interactive Server fixture](../../../experiments/EXP-019/Components/Workspace.razor.cs) exercised native and Radzen text and date adapters, an integer, a component with private state, a stationary field and an automatically sized field. One delivery moved three fields from Order details to Delivery and one in the opposite direction. The record and `EditContext` stayed in place.

| Rendering | Cross-group move | Responsive layout | Keyboard order |
|---|---|---|---|
| Existing nested groups | Recreated the four moved editors. Unmoved siblings survived. | Reference geometry | Matched |
| Section keys and flat CSS columns | Retained all six inputs | Third group overflowed at 821, 1280 and 1440 px for both adapters | Matched in the two-group test |
| Section keys and named slots | Retained all six inputs | Matched all 32 geometry comparisons within 1 CSS pixel. All 12 paired screenshots were byte-identical. | Matched |

In the [current outlet](../../../src/Sivas.Personalization.Blazor/SectionOutlet.razor), each group supplies a different parent for the keyed field. The [alternative outlet](../../../experiments/EXP-019/Projection/Outlet.txt) renders headings and field hosts as direct siblings in resolved order. The field key stays constant when the group, order or width changes. [Named slots](../../../experiments/EXP-019/wwwroot/projection.js) project those siblings into separate cards with their own wrapping rows. JavaScript creates the shadow tree and leaves the actual inputs under Blazor's control.

The [staging script](../../../checks/EXP-019/stage.cjs) works on private copies under `obj/Exp019Lab`. It retains the original nested markup, registry, Core resolution, preview session and interaction logic. It adapts six configurator lookups for group ownership, members, width and bounds using [geometry helpers](../../../experiments/EXP-019/Projection/Geometry.js). This adds a 34-line outlet variant, 51 lines of shadow-tree management, 27 lines of geometry helpers and fixture styling. The experiment requires no new field parameters, vendor script or application callback. A production change would also have to address existing CSS selectors, focus handling and the configurator's dependence on DOM ancestry.

## Focused input

The fixture uses a session that allows dirty edits, a disabled and inert fieldset during preview and the optional popup guard. It deliberately omits the reference application's `SivasForm` workflow. This isolates rendering from the application's entry decision. These results describe that fixture.

Both adapters started with **Atlas** in the model. The probe typed **Draft**, set the selection to `[1, 4)` and delivered a layout programmatically without focusing a button.

| Observation | Nested | Both keyed variants | Both keyed variants with capture enabled |
|---|---|---|---|
| Events on original input | change, blur, focusout | change, blur, focusout, focus | Same events, with change and blur propagation blocked during the move |
| Input after move | Atlas, focus lost | Draft, focus and selection restored | Draft, focus and selection restored |
| Binding callbacks from move | 0 | 1 | 0 |
| Model after subsequent blur | Atlas | Draft | **Atlas while the input still showed Draft** |

The diagnostic listener stopped propagation of `change`, `blur` and `focusout` during the move only. The test removed it before pressing Tab on the retained field. A subsequent edit to **Corrected** reached the model exactly once in every case. The first binding updated the model. No record save occurred.

Keeping an editor alive reduces state loss. It does not guarantee event isolation. A replacement needs to demonstrate both zero layout-induced writes and an ordinary commit of a retained draft exactly once. Layer 2 still owns technical isolation, active work and popup protection. Layer 4 decides when edits may be interrupted and what transient data must survive. No change to the [proposed form contract](../scope-and-architecture.md#form-transition-policy) or production libraries follows from this comparison.

## Browser evidence

Chrome 158.0.8127.91 on Windows, .NET 10 Interactive Server. **72/72 expected observations**, zero host errors. Each of the 12 cases ran once per renderer and adapter combination. The suite deliberately asserts the overflow and event counterexamples. A passing run means those outcomes were reproduced.

| [Identity checks](../../../checks/EXP-019/identity.cjs) and [layout checks](../../../checks/EXP-019/layout.cjs) | Evidence |
|---|---|
| `identity` | Matched exact DOM references and real renderer initialization and disposal across entry, moves, Cancel, layout Save, Reset and incoming changes. No record save or binding during untouched transitions. Required-field validation blocked an invalid submit. Correction and a single valid submit used the original context. |
| `drafts` | Both keyed variants retained the private memo and rejected integer `1.5` with its validation message and model value 7. The nested control lost both drafts and the error. All accepted 23 after correction. |
| `editorState`, `captureControl` | Recorded the focused input, event sequence, selection, callback count, ordinary blur and next edit independently. See [focused input](#focused-input). |
| `replacement` | Revoking access detached the memo. Restoring it created a new instance. Switching adapter types replaced text and date inputs. Replacing the record and context replaced all inputs. |
| `asyncChange`, `untracked` | A held adapter callback blocked preview until completion and a fresh request. An unregistered child callback could overlap delivery. Only the keyed variants completed on the active child. Arbitrary business work still needs an owner. |
| `geometry` | Two layouts × two adapter pairs × eight widths at 320, 375, 390, 819, 820, 821, 1280 and 1440 px. Compared item and group bounds, input fit, labels, source order, overflow and node survival. Captured sections at 390, 821 and 1440 px. |
| `order` | Forward and reverse Tab followed visible group and field order before and after a move at 390, 821 and 1440 px. Counted consecutive stops inside one date editor together. No positive tab indices. |
| `tools` | Keyboard and pointer resize and reorder, insertion feedback, drop into an empty group, overlay placement, group selector and Cancel. Flat CSS needed a narrow 810 px viewport for the third target. |
| `popup` | Verified native date disabling or an open Radzen calendar becoming inaccessible in preview. The keyed Radzen trigger retained its panel ID. A date selected after exit reached the saved record. |
| `churn` | Alternated incoming layouts 20 times per combination. Counted tracked component lifetimes and light-DOM child-list changes below the section. |

### Cost of 20 deliveries

| Renderer | Native created / disposed | Radzen created / disposed | Native / Radzen mutation records |
|---|---:|---:|---:|
| Nested | 140 / 140 | 160 / 160 | 700 / 4,500 |
| Flat | 0 / 0 | 0 / 0 | 400 / 400 |
| Named slots | 0 / 0 | 0 / 0 | 400 / 400 |

The renderer trace covers the selected editor, wrapper, nested date input and validation types. The nested control demonstrates that both initialization and disposal are observable. The mutation observer excludes shadow-tree changes, detached popups and attribute updates. These counts cannot establish elapsed time, memory savings or total browser work.

## Regression run

The existing 39-project Release build and the separate staged host built with zero warnings and errors. The 39 Core outputs agreed. All six packed library assemblies matched the published reference app. The published app contained no experiment assembly.

| Existing scope | Passed |
|---|---:|
| Core and adapter contracts | 83 + 13 |
| EXP-003 through EXP-006 | 477 |
| EXP-007, six drivers and shared checks | 1,246 |
| EXP-008 through EXP-016 and WEB-067 | 648 |
| Reference app and form contracts | 19 + 42 |
| **Distinct checks** | **2,528** |

All 2,528 passed including four retries. Development and published reference cases count once. Development `dateMinimum`, EXP-012 `protect-owner` and EXP-015 `dynamic-assets` and `dynamic-date-boundary` timed out during concurrent runs. Each passed on a fresh host with unchanged assertions and timeouts. The cause remains unconfirmed. The published reference passed 19/19 on its first run.

Dependency, package and both negative compilation checks passed. Both EXP-018 numeric modes and all five EXP-017 callback publish variants produced the expected results. The known native trimming warnings IL2060 and IL2091 remain. AOT was excluded. The 17 historical control reproductions, 24 delivery observations and EXP-007 measurements of 18 original, 32 projected and 32 large-form rounds ran separately. See [regression instructions](../mvp-01-closeout.md#reproduction).

## Limits and decision

The test covered one section with named groups, two adapter pairs and Chrome at desktop and mobile viewport widths. It did not cover physical touch devices, other browser engines, assistive technology, IME composition, reconnection, arbitrary vendor internals or shadow DOM styling across applications. The overflow finding applies to the tested column strategy. The keyed result says nothing about retaining a field after it loses access or changes records.

### Closure

Keep the existing group-local keys and accept editor recreation on cross-group moves. Adopt neither flat columns nor named slots. Retain the staged comparison and checks as evidence.

When the application finishes editing before granting a layout change, the focused-input failure lies outside that flow. The deciding issue is the cost of the extra rendering mechanism. Named slots avoided repeated initialization and disposal during moves. Initial setup, record replacement, access revocation and teardown still need those paths. Preview isolation, conflicting callback checks and incoming revision handling also remain. The reduction in component churn does not justify adding a shadow tree, projection script and separate group geometry lookups to Layer 2.

Pursue lifecycle simplification through the [form responsibility boundary](../scope-and-architecture.md#form-transition-policy). This decision changes no public API or lifecycle requirement. Revisit projection if preserving editor-local state across groups becomes necessary or measurements show that recreation materially affects users.
