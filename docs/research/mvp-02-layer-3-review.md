# MVP 02 · Phase 1 · Layer 3 review

**22 December 2026 · Native and Radzen adapters at `mvp-01` · Reviewed at `ec18c91`**

**Recommendation.** Keep both adapter libraries and the [thin wrapper contract](scope-and-architecture.md#thin-editor-wrappers). Before expanding the Radzen catalogue, correct how the adapters forward omitted values and compare each wrapper with its underlying control over successive renders. All four findings remain open for MVP 02 scope selection.

## Architecture and maintainability

Each adapter uses [SivasEditor](../../src/Sivas.Personalization.Blazor/SivasDeclaration.cs#L75) and one [SivasLayoutItem](../../src/Sivas.Personalization.Blazor/SivasLayoutItem.cs#L13). Layer 2 owns registration and placement. The underlying control handles binding, parsing and validation association. Layer 4 owns business decisions, asynchronous work and detached popup policy. Neither adapter library requires the configurator, popup guard or extra personalization scripts.

The [Native library](../../src/Sivas.Personalization.Native/README.md) shares a small base for binding and HTML attributes. The [Radzen library](../../src/Sivas.Personalization.Radzen/README.md) maintains a larger typed API, discovers vendor parameters through reflection and adapts labels and CSS to each control. These version-specific details make Radzen upgrades more expensive to verify. Keep them within Layer 3 under [WEB-070 through WEB-073](sivas-web-requirements.md#independent-adoption-and-thin-wrappers).

## F01 · Omitting Value can overwrite an edit

**Medium · Reproduced in both libraries · WEB-070 and WEB-071**

Apply the same edit to the underlying control and the wrapped control, then change an unrelated parameter. The following cases use partial or changing parameter sets.

| Sequence | Original control after rerender | Wrapped control after rerender |
|---|---|---|
| Native text with `ValueExpression` and `ValueChanged` but no `Value`. Enter B, then change `DisplayName`. | B | `null` |
| Native nullable date with the same binding pattern. Enter 21 January 2027, then change `DisplayName`. | 21 January 2027 | `null` |
| Radzen text initialized with `Value="A"`. Enter B, then supply only a changed `Placeholder`. | B | A |

[SivasInputText](../../src/Sivas.Personalization.Native/SivasInputText.razor#L8) and [SivasInputDate](../../src/Sivas.Personalization.Native/SivasInputDate.razor#L9) always pass the wrapper's value. [RadzenEditor](../../src/Sivas.Personalization.Radzen/RadzenEditor.cs#L38) retains previously supplied parameters in its forwarding dictionary. The Radzen date picker shares that dictionary, but the Radzen reproduction covered text only.

Supplying the current value explicitly preserved it in all three cases. Explicit null also matched the original Radzen text box. Ordinary continuous `@bind-Value` supplies the current value.

Track whether the caller supplied a parameter on the current render. Preserve explicit nulls and defaults. Compare omitted, removed and explicitly supplied values over multiple renders, including complete bindings and callback counts. Check both retained controls and controls recreated after a move.

## F02 · A visible Radzen date input can lose its label

**Medium · Reproduced in render frames · WEB-068 and WEB-071**

With `Inline=false` and a supplied `Label`, Radzen 13.6.1 renders an input when `ShowInput || !ShowButton`. [SivasDatePicker](../../src/Sivas.Personalization.Radzen/SivasDatePicker.razor#L5) requires `ShowInput` to render the label. With both settings false, the input remained and its label disappeared. The other three combinations matched.

Match the label condition to the vendor's input visibility. Verify all four combinations and inline mode in the browser. Where an input exists, check that clicking its label focuses the correct control before and after relocation.

## F03 · Copying Radzen text attributes changes HTML behavior

**Low · Reproduced in render frames · WEB-071**

[SivasTextBox](../../src/Sivas.Personalization.Radzen/SivasTextBox.razor#L16) copies attributes into a case-sensitive dictionary. With `Class="custom"` in a case-insensitive dictionary, the original control retained the class and the wrapper lost it. With `ID="custom"` in a case-sensitive dictionary, the wrapper replaced the explicit ID with its generated ID. Lowercase `class` and `id` worked in both comparisons.

Use consistent case-insensitive HTML key handling for attribute copying and label resolution, as in [NativeEditor](../../src/Sivas.Personalization.Native/NativeEditor.cs#L19). Check both spellings and dictionary comparers, label targets, callback identity and preservation of the caller's dictionary.

## F04 · Public defaults and nullability differ from Radzen

**Low · Confirmed by API inspection · WEB-071 and WEB-073**

The inspected parameter names and runtime types matched for native text (5), native date (7), Radzen text (23) and Radzen date (78). The [Radzen parameter checks](../../checks/Sivas.Personalization.Radzen.Checks/Program.cs#L15) compare types and unmatched-attribute capture but miss the following differences.

| Public parameter | Radzen 13.6.1 | Wrapper |
|---|---|---|
| [DatePicker ShowTimeOkButton](../../src/Sivas.Personalization.Radzen/SivasDatePicker.razor.cs#L62) | `true` | `false` |
| DatePicker YearRange | 1950 through the current year plus 30 | `null` |
| [TextBox Value](../../src/Sivas.Personalization.Radzen/SivasTextBox.razor.cs#L14) | Nullable string | Non-nullable string |

Omitted settings on first render retain the vendor's effective defaults because the adapter forwards only supplied settings. Align stable public defaults and nullable annotations. Compare dynamic defaults, including culture and localized labels, in a configured host. Document and regression-test unavoidable differences under WEB-073.

## Decisions before expanding Layer 3

- **Component checks.** Extend the [editor integration checks](live-configurator-acceptance.md#editor-integration) and [interchangeability checks](live-configurator-acceptance.md#native-and-radzen-interchangeability) with the cases above. Compare actual rendering, binding, callbacks and templates on each vendor upgrade.
- **Parameter declarations.** Evaluate whether generating typed declarations from the installed Radzen assembly saves enough maintenance effort to justify the build complexity. Keep component-specific rendering and behavior handwritten. No generator has been selected.
- **Validation scope.** All four wrappers add `ValidationMessage` when a binding expression exists. It requires a cascading `EditContext`. Retain the documented form-based scope unless the Angebote/Aufträge clickdummy demonstrates a need for bound editors outside a form.

## Scope and evidence

A fresh reviewer inspected both shipping libraries, direct consumers, relevant contracts and existing checks. Follow-up probes used the source-verified Release assemblies, ASP.NET Core 10.0.11 and Radzen.Blazor 13.6.1. In-memory checks compared parameter delivery, control state and render frames. Browser focus, full application workflows and the complete regression suite were not rerun.
