# EXP-017 · Trimming generic event forwarding

[Plan](../proposals/EXP-017-trimming.md) · [Run instructions](../../../README.md#run-exp-017) · [Consumer](../../../experiments/EXP-017/Program.cs) · [Publish checks](../../../checks/EXP-017/publish.cjs) · [EXP-016](EXP-016-native-adapters.md#generic-event-forwarding)

**Follow-up.** [EXP-018](EXP-018-reflection-free-numbers.md) fixed the Core defect and removed IL2026. All five variants must now accept the 40% layout. The MVP audit moved the generic forwarding method to [SivasEditor.Events.cs](../../../experiments/Mvp01/Sivas.Personalization.Blazor/SivasEditor.Events.cs) so both adapters use it. The publish check follows the new warning location. The results below preserve the original EXP-017 observations. IL2060 and IL2091 remain open.

## Decision

**Keep the EXP-016 forwarding implementation for Interactive Server and leave full trimming disabled.** The fully trimmed Windows x64 probe delivered every tested callback. The linker could not verify the generic method construction. More importantly, Core rejected an ordinary saved layout under the default full-trimming settings.

No production library behavior changed. The alternatives live only in the experiment. AOT was excluded. There is no new framework requirement to support trimming.

## Results

The runner published five isolated Release applications using .NET SDK 10.0.400 and the 10.0.11 runtime packs. Each ran as a fresh self-contained Windows x64 process. An unreachable marker type survived the baseline publish and disappeared in all four fully trimmed executables. No assembly roots, preservation hints or warning suppressions were added.

| Publish | Shared callback checks | Unlisted event | Linker IL2060 | Valid 40% layout |
|---|---:|---|---|---|
| Baseline, shipped adapter | 11/11 | Tracked | No linking | Accepted |
| Full trimming, shipped adapter | 11/11 | Tracked | Reported | Rejected |
| Full trimming, typed control | 11/11 | Tracked | Absent | Rejected |
| Full trimming, generated control | 11/11 | Delivered without a hold | Absent | Rejected |
| Full trimming, shipped adapter with JSON reflection enabled at publish | 11/11 | Tracked | Reported | Accepted |

The 11 checks run unchanged per variant. The unlisted event and layout import are separate observations. The runner reports the known failures even when it verifies their reproduction successfully. These results cover a console consumer of the adapter path. The full Blazor rendering stack was exercised separately by the untrimmed Interactive Server regression suite.

### What the checks prove

[Runtime.cs](../../../experiments/EXP-017/Runtime.cs) passes boxed callback values through the actual `NativeEditor<TValue>.InputAttributes` implementation. A small test receiver dispatches work without requesting a render. It uses a real `PersonalizationSession` and the existing Layer 2 tracker.

| Requirement | Evidence |
|---|---|
| Built-in and consumer-defined reference or value arguments, text and date values | `pointer`, `date-custom`, `value-payload` |
| Untyped delivery, callback identity across two owners and repeated calls | `untyped`, `cached-receiver` |
| Overlap, old draft completion and readiness recovery | `overlap`, `replacement` |
| Original exception, cancellation, stale callback and unchanged attributes | `failed`, `cancelled`, `disposed`, `passthrough` |

### Alternatives

- **Typed forwarding** calls `Track` while the caller still has an `EventCallback<T>`. It handles an unlisted type, but assumes a typed call site before Blazor captures unmatched attributes. Applying this approach to ordinary arbitrary DOM handlers would require additional integration.
- **Generated dispatch** emits C# switch arms from four declared argument types. It uses the same tracker for those types. Withholding one consumer type allowed the callback to run while the session remained ready. This simple generator requires a complete registry. It does not discover types from application source.
- **Existing forwarding** accepts boxed callbacks without a registry or per-handler setup. That advantage justifies retaining it on the current deployment. The test corpus cannot establish that all future generic method instantiations will be preserved.

Both [comparison paths](../../../experiments/EXP-017/Controls.cs) are compiled separately. The production variant never compiles either control. The controls isolate dispatch and make no claim of API parity with the complete native wrappers.

## Diagnostics

| Diagnostic | Origin and interpretation |
|---|---|
| [IL2060](https://learn.microsoft.com/en-us/dotnet/core/deploying/trimming/trim-warnings/il2060) | [NativeEditor](../../../src/Sivas.Personalization.Native/NativeEditor.cs) closes a generic forwarding method from the boxed callback type. The build analyzer flags this source in every trimmed build because the referenced library is compiled each time. The final linker flags it only in the two trimmed variants that call the shipped bridge. |
| [IL2091](https://learn.microsoft.com/en-us/dotnet/core/deploying/trimming/trim-warnings/il2091) | Generated Razor code for [SivasInputDate](../../../src/Sivas.Personalization.Native/SivasInputDate.razor) supplies an unannotated `TValue` to `InputDate<TValue>`, which requires preservation of all members. This is a build warning. The console probe does not render this component. |
| [IL2026](https://learn.microsoft.com/en-us/dotnet/core/deploying/trimming/trim-warnings/il2026) | [PersonalizationJson.Number](../../../src/Sivas.Personalization.Core/PersonalizationJson.cs) calls the reflection-based `JsonSerializer.SerializeToElement` overload for a decimal. Both build and link reported this warning in every trimmed variant. |

### Core layout import

The separate `--layout` invocation reads this document and checks that the result contains exactly one 40% preference and no diagnostics.

```json
{"version":1,"components":{"deliveryDate":{"widthPercent":40}}}
```

Core checks the version through `Number` before it reads the component width. [Publishing with trimming disables reflection-based JSON defaults](https://learn.microsoft.com/en-us/dotnet/core/compatibility/serialization/8.0/publishtrimmed). The resulting `InvalidOperationException` is caught by `Read` and returned as `InvalidDocument`. The untrimmed Core checks use the normal JSON defaults, which explains why they did not expose this failure.

Changing the runtime configuration after linking left the published probe at `reflection=False`. A separate full publish with `JsonSerializerIsReflectionEnabledByDefault=true` accepted the same input. That setting was used only as a diagnostic control. No global setting changed.

**Follow-up.** The [Core numeric fix](EXP-018-reflection-free-numbers.md) preserves exact comparison. Resolve the date parameter annotation and the forwarding warning before claiming framework compatibility.

## Full regression

All 1,736 browser acceptance cases across EXP-003 through EXP-016 passed on the first run, including the 72 [EXP-016 cases](EXP-016-native-adapters.md#regression-evidence). The 17 historical diagnostics, 18 interaction comparison rounds and 24 layout delivery timing observations completed separately. Core reported `Passed: 66, Failed: 0, Skipped: 0`. The ten native checks, three Radzen checks, architecture and asset scans, interaction footprint and both negative compilation checks passed.

The ordinary Release build produced 37 assemblies with zero warnings and errors. The 36 pre-existing assemblies matched the hashes from the full regression run. All six local packages contained the matching binaries. The ordinary EXP-017 executable passed the 11 checks, tracked the unlisted argument and accepted the layout. The five-publish matrix is separate and retains the diagnostics above.

```powershell
dotnet build Sivas.Personalization.slnx -c Release --no-restore --nologo -v:q
& '.\checks\Sivas.Personalization.Core.Checks\bin\Release\net10.0\Sivas.Personalization.Core.Checks.exe'
& '.\checks\Sivas.Personalization.Native.Checks\bin\Release\net10.0\Sivas.Personalization.Native.Checks.exe'
& '.\checks\Sivas.Personalization.Radzen.Checks\bin\Release\net10.0\Sivas.Personalization.Radzen.Checks.exe'
node checks/EXP-017/publish.cjs
```
