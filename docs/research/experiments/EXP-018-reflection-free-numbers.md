# EXP-018 · Reflection-free numeric validation

[Plan](../proposals/EXP-018-reflection-free-numbers.md) · [Run instructions](../../../README.md#run-exp-018) · [Version 1 limits](../proposals/personalization-v1.md#input-limits) · [Original failure](EXP-017-trimming.md#core-layout-import)

## Decision

**Keep the Layer 1 fix.** The fully trimmed Core consumer now reads valid JSON with reflection disabled. It enforces the same version, width and order rules as the untrimmed consumer. No public API, layout format, serializer setting or package dependency changed.

The [native adapter warnings](EXP-017-trimming.md#diagnostics) remain independent. IL2060 concerns generic callback dispatch. IL2091 concerns the date wrapper's type parameter. This experiment makes no claim about full Blazor deployment with trimming or AOT.

## Cause and fix

Before the change, publishing the EXP-017 consumer with full trimming produced IL2026 for [PersonalizationJson.Number](../../../src/Sivas.Personalization.Core/PersonalizationJson.cs) during build and linking. Its 40% layout check returned `InvalidDocument` with JSON reflection disabled. The failure occurred during version validation, before parsing the width.

The reader still accepts only numeric JSON tokens that `TryGetDecimal` can convert. Conversion alone can round inputs. Core now formats the resulting decimal using `CultureInfo.InvariantCulture` and parses that representation with `JsonElement.Parse`. [JsonElement.DeepEquals](https://learn.microsoft.com/en-us/dotnet/api/system.text.json.jsonelement.deepequals?view=net-10.0) compares the original and candidate numbers by exact value. Equivalent exponent and trailing-zero forms survive. An input that rounded to a valid decimal still fails comparison.

The version, width and order checks remain at their original call sites. An invalid version rejects the document. An invalid width or order produces a property warning while preserving valid settings. The original source remains available. The layout writer is unchanged.

## Verification

The [six numeric checks](../../../checks/Sivas.Personalization.Core.Checks/NumericJsonChecks.cs) run in the ordinary Core suite and an [independent executable](../../../experiments/EXP-018/Program.cs) referencing Core alone. It omits unrelated reflection-based test snapshots. The [publish runner](../../../checks/EXP-018/publish.cjs) requires both processes to run every check, report the expected reflection setting and publish without warnings. An unused marker verifies that linking removed code.

| Requirement | Evidence |
|---|---|
| Accept equivalent representations of version 1 and distinguish unsupported versions from malformed JSON | `NumericVersion` |
| Accept `1e-28`, exact coefficient limits and 100%. Reject zero, underflow, overflow, excess precision and nonnumeric values | `ExactWidthLimits` |
| Accept exact integer slots through 2147483647. Reject rounded fractions, overflow and nonnumeric values | `ExactOrderLimits` |
| Retain source, valid siblings, destination and ordered property diagnostics | `NumericRecovery` |
| Preserve decimal meaning under English, German and Egyptian Arabic cultures | `NumericCulture` |
| Export and replay a high-precision width and a valid order | `NumericReplay` |

### Publish results

.NET SDK 10.0.400, .NET 10.0.11 runtime packs and self-contained Windows x64 Release builds.

| Core consumer | JSON reflection | Checks | Publish warnings |
|---|---|---:|---:|
| Untrimmed | Enabled | 6/6 | 0 |
| Full trimming | Disabled | 6/6 | 0 |

All five [EXP-017 variants](../../../checks/EXP-017/publish.cjs) accepted the original 40% layout and passed their 11 common callback checks. Three accepted it with JSON reflection disabled. The runner now fails on a rejected layout or a Core IL2026 warning. The generated registry control still misses an unlisted callback type, as documented in EXP-017.

### Comparison with the previous reader

A one-time comparison used the pre-change and updated untrimmed Core assemblies. Both readers received 8,907 documents, exercising the same 2,969 tokens separately as version, width and order. The results matched for every input, including decimal bits, retained preferences and full diagnostics. Both readers accepted 1,855 documents without diagnostics. Each retained its input text.

For scales 0 through 32 the comparison varied the coefficient by −2 through +2 around zero, 1, 40, 100, the largest order and the largest 96-bit coefficient. It generated plain decimal, exponent and trailing-zero exponent forms, removed duplicates and included malformed, extreme and nonnumeric tokens. This comparison checks behavior against the earlier reader. The six permanent tests independently assert the intended results.

## Full regression

[Core](../../../README.md#run-the-core-checks) reported `Passed: 72, Failed: 0, Skipped: 0`. The ten native and three Radzen checks passed. Both typed-width rejection fixtures, architecture and dependency checks, asset isolation and interaction footprint passed. The Release build produced 38 assemblies with zero warnings and errors. The 32 consuming project outputs contained identical copies of the tested Core DLL. All six packages matched the tested binaries.

| Browser acceptance cases | Passed |
|---|---:|
| EXP-003 through EXP-006 | 475 |
| EXP-007 variants, isolation and keyboard | 616 |
| EXP-008 and WEB-067 | 42 + 7 |
| EXP-009 through EXP-012 | 35 + 18 + 54 + 69 |
| EXP-013 through EXP-015 | 101 + 118 + 129 |
| EXP-016 | 72 |
| **Total** | **1,736** |

The initial run passed 1,735 cases. EXP-015 `configured-date-boundary` timed out while opening the calendar before requesting the layout. It passed alone on unchanged code. The cause remains unconfirmed. Each acceptance case is counted once per target. The 17 historical diagnostics, 18 interaction comparison rounds and 24 layout delivery timing observations are separate.

```powershell
dotnet build Sivas.Personalization.slnx -c Release --no-restore --nologo -v:q
& '.\checks\Sivas.Personalization.Core.Checks\bin\Release\net10.0\Sivas.Personalization.Core.Checks.exe'
& '.\checks\Sivas.Personalization.Native.Checks\bin\Release\net10.0\Sivas.Personalization.Native.Checks.exe'
& '.\checks\Sivas.Personalization.Radzen.Checks\bin\Release\net10.0\Sivas.Personalization.Radzen.Checks.exe'
node checks/EXP-018/publish.cjs
node checks/EXP-017/publish.cjs
```
