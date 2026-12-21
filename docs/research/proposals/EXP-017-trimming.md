# EXP-017 · Trimming generic event forwarding

[EXP-016 implementation](../experiments/EXP-016-native-adapters.md#generic-event-forwarding) · [WEB-068](../sivas-web-requirements.md#editor-integration) · [Layer boundaries](../scope-and-architecture.md#thin-editor-wrappers)

## Objective

Verify that a .NET 10 application published with full trimming still delivers events through the existing native adapter and blocks concurrent work until the returned callback task settles. The specific uncertainty is whether the linker can follow the generic method closed at runtime in `NativeEditor<TValue>`. AOT is outside the agreed scope.

## Experiment

Keep the production libraries unchanged. Use the existing EXP-016 Interactive Server tests as the UI baseline. Publish one small, self-contained Windows x64 console consumer in Release twice, first without trimming and then with full trimming. Launch the published executables directly. Compare their named checks, verify that unused code was removed and attribute linker warnings to their actual call sites. Do not root the library, add preservation hints or suppress diagnostics.

| Risk | Observable acceptance |
|---|---|
| Lost generic instantiation or metadata | Dispatch built-in, consumer-defined reference and value arguments through the real unmatched-attribute path for text and date values. Verify untyped events as well. |
| Incorrect cached receiver | Use the same argument type on different editors. Verify the current payload, owner and readiness without touching the previous editor. |
| Premature release | Overlap two pending changes, replace the draft and finish old work first. Verify the outstanding change still blocks the session and no work replays. |
| Stranded callbacks | Verify exception identity, cancellation, disposal, empty callbacks and unrelated attributes. |
| False evidence | Compare fresh published artifacts, use a negative control and check linker diagnostics separately from runtime success. Run previous browser, API, package and architecture regressions. |

If trimming causes a failure or an unresolved forwarding warning, compare explicit compile-time dispatch and generated dispatch against the same behavior and maintenance costs. Keep compatibility claims scoped to the exercised path. No new framework requirement follows from the experiment alone.
