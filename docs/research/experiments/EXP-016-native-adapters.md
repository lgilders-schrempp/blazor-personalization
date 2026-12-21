# EXP-016 · Native Blazor adapters

[Plan](../proposals/EXP-016-native-adapters.md) · [Run instructions](../../../README.md#run-exp-016) · [Library usage](../../../src/Sivas.Personalization.Native/README.md) · [Acceptance](../live-configurator-acceptance.md#native-and-radzen-interchangeability) · [WEB-068](../sivas-web-requirements.md#editor-integration)

## Result

The native text and date wrappers support ordinary binding and shared layout replay with Radzen. The same saved document worked in both directions. The receiving form could change a second field and send its export back to the original implementation. The initial adapters used the existing Layer 2 contract. The [audit follow-up](#audit-follow-up) subsequently changed shared ID generation and the default configurator's declaration of its control IDs. Core, PopupGuard and Radzen editor code needed no changes.

**Recommendation.** Use `SivasInputText` and `SivasInputDate<TValue>` for these native fields. Keep `SivasLayoutItem` for custom content and direct access to an original component instance. Select future wrappers from actual screen needs and apply the same API and workflow tests. This verifies the text and date slice of WEB-068. It does not settle the complete editor catalogue.

## Integration

[NativeEditor](../../../src/Sivas.Personalization.Native/NativeEditor.cs) exposes the shared native parameters. [SivasInputText](../../../src/Sivas.Personalization.Native/SivasInputText.razor) and [SivasInputDate](../../../src/Sivas.Personalization.Native/SivasInputDate.razor) supply one Layer 2 reservation each. They forward the bound field expression, label, validation message and input attributes. `Track` observes the returned callback task. No adapter script, lifecycle hook, session or parsing rule was added.

| Variant | Observation |
|---|---|
| A · Manual baseline | Explicit layout items, labels, validation and `RunEditorChangeAsync` supplied equivalent protection for the tested binding callbacks. |
| B · Native | Ordinary binding and `@bind-Value:after` worked without manual registration. Both native hosts omitted Radzen and PopupGuard. One omitted the configurator. |
| C · Radzen | The shipped wrappers bound to the same draft and business actions with the same IDs and constraints. |
| D · Mixed | Native customer text and a Radzen delivery date shared one form. A pending change continued to protect the draft after another callback completed. |
| E · Exchange | A clean record could reopen with another editor implementation. A dirty draft prevented switching. Cross-host tests also exchanged the serialized documents without conversion. |

The [shared order](../../../experiments/EXP-016.Shared/OrderForm.razor) uses two groups. The test moves `deliveryDate` to `shipping` at 40% width. The receiving consumer applies the exported JSON without writing it, then edits the width of `customer` to 35% with the tools enabled. The original host receives both changes. The test compares the exact version and component properties and checks the rendered assignment and model values. Canceling a preview writes nothing.

### Implementation cost

The [dependency and source check](../../../checks/EXP-016/dependencies.cjs) counted 14 nonblank lines for the two manual declarations and seven for the two native declarations in the same fixture. This is a local markup comparison. Formatting and individual options affect the count. The wrappers eliminate the surrounding items, manual change registration and repeated validation markup.

The shared adapter base has 52 nonblank lines, the text and date components 13 and 19 respectively, and the imports three. The new library adds 87 nonblank lines of implementation and no JS. Its only SIVAS dependency is Blazor, with Core transitive. Package installation into a fresh application was outside the experiment. The four consumers used project references.

## Findings and limits

- **Parameter defaults.** The first API check found that the underlying date control defaults `ParsingErrorMessage` to an empty string. The wrapper now matches it. The [metadata checks](../../../checks/Sivas.Personalization.Native.Checks/Program.cs) compare names, types, defaults, unmatched attribute capture and the inherited layout surface. They cover text and nullable and non-nullable forms of `DateTime`, `DateTimeOffset`, `DateOnly` and `TimeOnly`.
- **Callback coverage.** Review identified that forwarded HTML event callbacks bypassed binding tracking. A held input, blur or keydown callback initially allowed one Save each. The first correction covered a fixed set of callbacks. The audit replaced that list with [generic event forwarding](#generic-event-forwarding).
- **Field identity.** `Id` is the layout key. HTML IDs default to a form-specific prefix. An explicit HTML ID in `AdditionalAttributes` also sets the label target. The input receives a separate attribute dictionary so validation state cannot change the caller's dictionary. Fixed editors receive distinct labels without a persisted key.
- **Validation.** Native inputs retain built-in parsing and CSS behavior. Layer 4 owns the application rules. Chrome normalizes an invalid date string, so the custom parse-message case deliberately delivers a malformed change to the native component. That diagnostic does not establish keyboard behavior across browser date pickers. Two initial correction tests waited only for the validation message, which could render before Save finished. They now wait for the attempt and unlock and assert exact callback counts.
- **Scope.** The claim covers placement, size, binding and the guarded workflows in .NET 10 Interactive Server with local Chrome and Radzen.Blazor 13.6.1. Different editor UIs, date parsing, browser locale behavior, other render modes and arbitrary component APIs remain outside this comparison.

## Audit follow-up

The independent review found a shared label conflict and three problems in the sample application. Verification also found that the native event switch omitted standard Blazor event types. All five have permanent regression cases.

| Finding | Resolution | Regression |
|---|---|---|
| A field label could activate Reset or Discard. | Layer 2 [escapes reserved IDs](../../../src/Sivas.Personalization.Blazor/SivasPersonalization.razor.cs). The [default editor](../../../src/Sivas.Personalization.Configurator/SivasConfigurator.razor) declares its control IDs. The check verifies label targets, focus and command counts with an escape candidate, a dirty prompt and preview. | `native-command-ids` |
| The options page accepted invalid edits and kept valid edits dirty. | [NativeOptions](../../../experiments/EXP-016.Shared/NativeOptions.razor) validates, saves a copy, marks the context unmodified and acknowledges success. Discard restores the saved copy. Test ordinary and prompt Save and subsequent preview. | `native-options-save` |
| A second paused event could strand the first. | The options page gives each event a separate completion source, releases the oldest first and cancels outstanding events on disposal. | `native-event-overlap` |
| Some event types bypassed readiness. | [NativeEditor](../../../src/Sivas.Personalization.Native/NativeEditor.cs) forwards boxed Blazor callbacks generically. Both Save routes stay blocked through the returned task. Check actual event data and explicit retry. | `native-event-pointer`, `native-event-touch`, `native-event-drop`, `native-event-mouse`, `native-event-clipboard`, `native-event-untyped` |
| An old and new date change shared the same completion source. | The [order form](../../../experiments/EXP-016.Shared/OrderForm.razor.cs) queues individual tasks per field. Releasing the old task leaves the replacement blocked. Only the second release permits an explicit Save of the new date. | `native-same-field-replacement`, `mixed-same-field-replacement` |

### Generic event forwarding

An explicit event-type switch needs maintenance for every additional Blazor argument class. The adapter now identifies `EventCallback<T>` in unmatched attributes and closes a typed forwarding method with `MakeGenericMethod`. It caches an open delegate per native value type and callback argument type. Each call uses the current editor and original callback, so the cache holds no form, record or application callback. Untyped `EventCallback` uses Blazor's existing factory. Layer 2 still owns readiness, locking and cleanup.

The [native-custom-event check](../../../checks/Sivas.Personalization.Native.Checks/Program.cs) exercises an argument class defined only in the checks. It verifies payload identity, pending state, completion and failure propagation, plus empty callbacks and an unrelated generic attribute. Browser cases cover real Blazor dispatch, including synthetic pointer, touch and drag input. Chrome's synthetic drop required an explicit `DataTransfer` object.

**Recommendation.** Keep generic forwarding on the tested Interactive Server target. It costs seven additional nonblank lines in the adapter base and avoids a type list. Attribute dictionaries are still copied per render. No render-time benchmark was made. Raw delegates, detached work and registration of custom browser events remain outside this guarantee. [EXP-017](EXP-017-trimming.md) subsequently tested trimming in a console consumer. AOT was outside its scope.

## Regression evidence

The [72 browser cases](../../../checks/EXP-016/browser.cjs) include the following permanent checks.

| Requirement | Evidence |
|---|---|
| Automatic binding and readiness | `native-plain-pending-text`, `native-configured-pending-date`, `mixed-overlap`, `native-replacement` |
| Native HTML callbacks | `native-event-input`, `native-event-blur`, `native-event-key` |
| Validation, attributes and labels | `configured-date-validation`, `plain-attributes`, `configured-native-options`, `native-parse-message`, `plain-independent` |
| Dirty decisions, cancellation and preview | `native-dirty-decisions`, `native-layout`, `native-preview-blocks-events` |
| Editor exchange | `native-to-radzen`, `radzen-to-native`, `native-to-mixed`, `mixed-to-native`, `configured-reopen` |

### Full regression

.NET SDK 10.0.400 and Chrome 158.0.8127.91. Core reported `Passed: 66, Failed: 0, Skipped: 0`. Nine native and three Radzen API comparisons passed, along with the additional native custom-event check. Dependency and asset graphs, architecture, interaction footprint and both negative width compilation checks passed. The Release build had zero warnings and errors. The solution contains 36 Release assemblies, including the updated shared Blazor and configurator libraries. Six local packages contained matching assemblies. The [native package check](../../../checks/EXP-016/package.ps1) verified its dependency, DLL, README and absence of scripts. The Radzen and PopupGuard package checks also passed.

```powershell
& '.\checks\Sivas.Personalization.Core.Checks\bin\Release\net10.0\Sivas.Personalization.Core.Checks.exe'
& '.\checks\Sivas.Personalization.Radzen.Checks\bin\Release\net10.0\Sivas.Personalization.Radzen.Checks.exe'
& '.\checks\Sivas.Personalization.Native.Checks\bin\Release\net10.0\Sivas.Personalization.Native.Checks.exe'
```

| Browser acceptance cases | Passed |
|---|---:|
| EXP-003 through EXP-006 | 475 |
| EXP-007 baseline, variants, isolation and keyboard | 616 |
| EXP-008 and WEB-067 | 42 + 7 |
| EXP-009 through EXP-012 | 35 + 18 + 54 + 69 |
| EXP-013 through EXP-015 | 101 + 118 + 129 |
| EXP-016 | 72 |
| **Total** | **1,736** |

Count each case once per target. The original delivery had 61 EXP-016 cases and 1,725 total. Two cases required a retry then. The audit added 11 browser cases and a managed callback check.

The post-audit parallel run passed 1,728 of 1,736 acceptance cases on the first attempt. All eight failures passed on unchanged code in serial follow-up runs. Seven passed on the first retry. The EXP-015 lazy calendar also timed out in the grouped retry, then passed alone. Its input still uses `first-deliveryDate`, which is outside the reserved IDs. No definitive cause was established for the intermittent failures.

| Target | Retried cases | First observation |
|---|---|---|
| EXP-003 and EXP-007 baseline | Radzen `StaleDestinationReorder` and `Radzen order` | Browser console error and carrier timeout, respectively |
| EXP-013 and EXP-016 | `configured-date-preview-release` and `mixed-configured-validation` | Chrome reported `ERR_NO_BUFFER_SPACE` |
| EXP-015 | `standalone-date-boundary`, `configured-preview-to-incoming-save`, `both-lazy-reopen`, `no-button-local` | Popup or preview timeout |

The served-asset checks for EXP-013 through EXP-015 initially received the EXP-016 URL from the batch runner. All three passed against their own hosts. The 17 historical diagnostics, 18 interaction comparison rounds and 24 layout delivery timing observations are counted separately.
