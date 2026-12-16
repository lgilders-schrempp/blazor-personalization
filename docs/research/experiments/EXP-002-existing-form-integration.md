# EXP-002 — Existing form integration

**14 December 2026 · Retrofit implemented and browser-checked** · [Q-003](../open-questions.md) · [ADR-001](../demo/decisions/ADR-001-layered-architecture.md)

**Finding.** Five attribute declarations were enough to resize a fixed form and change visual order. With Purpose displayed first, Tab still reached Article first. Making keyboard order match the layout required changing the parent markup. The keyed version added fewer net lines but touched more of the form.

## Reproduce the comparison

[Run the demo](../../../archive/attribute-demo/README.md#run-locally) and open `/exp-002`. The left form is independent. Choose B or C on the right. Switching stages creates a new right-hand form. Dataset changes keep the current instance. The headings open individual routes.

| Stage | Standalone route | Change |
|---|---|---|
| [A · Original](../../../archive/attribute-demo/Demo/Components/Retrofit/MaterialRequestValidation.razor) | `/exp-002/original` | 181 lines copied byte-for-byte from `blazor-radzen-demo/demo-app/Components/Pages/Benutzerfeedback/Validation/MaterialRequestValidation.razor`. |
| [B · Attributes only](../../../archive/attribute-demo/Demo/Components/Retrofit/AttributesOnly.razor) | `/exp-002/attributes` | Retain five static columns and their sizes. Add a splat per column, an items parameter and a helper that looks up each ID and maps its position to Radzen's visual Order. |
| [C · Keyed order](../../../archive/attribute-demo/Demo/Components/Retrofit/KeyedForm.razor) | `/exp-002/keyed` | Keep the parameter, drop the visual order helper and render one keyed column per resolved item. Five switch cases keep each field with its hint and validators. |

All variants retain the sample loaders, model, bindings, validator logic and submit handlers. The host adapts the source page's validation CSS, stacks the rules card below the form in comparison mode and hides the link to the source application's unavailable grid page.

## Measured change surface

Counts include blank lines. Each cell shows lines added / removed. The final column ignores whitespace and removes only the comparison-specific name prefix from both sides. Git counts a replacement as a deletion and an addition.

| Change | Raw Git diff | Ignoring whitespace | Excluding comparison names and whitespace | Net form lines |
|---|---:|---:|---:|---:|
| A → B | +31 / −18 | +31 / −18 | +18 / −5 | +13 |
| B → C | +74 / −76 | +17 / −19 | +17 / −19 | −2 |
| A → C | +77 / −66 | +33 / −22 | +20 / −9 | +11 |

Radzen generated duplicate HTML IDs when both forms used the original names. Both retrofits prefix five control names and eight validator targets with `Exp2_` for side-by-side testing. Those 13 replacements cancel out between B and C. The final diff also includes reindentation of field bodies. Net lines alone obscure the restructuring.

### Costs outside the form diff

- **Shared integration.** [MaterialLayout.cs](../../../archive/attribute-demo/Demo/Components/Retrofit/MaterialLayout.cs) adds 18 lines for the scope, five definitions, constraints and resolver call. Each variant needs it once. B therefore adds 31 net lines and C adds 29 counting form plus declaration file. Both reuse the existing resolver, generic attributes and application-level [Radzen helper](../../../archive/attribute-demo/Demo/Personalization/RadzenAttributes.cs). Neither adds a vendor library or modifies the core.
- **Duplicated knowledge.** B repeats five default spans in the declarations and markup. C takes its widths from the declarations. Both repeat the five IDs across definitions and field selection. The application must keep these aligned.
- **Host and fixtures.** [RetrofitLab](../../../archive/attribute-demo/Demo/Components/Pages/RetrofitLab.razor) has 104 lines including routing, dataset loading, diagnostics and the comparison UI. Its [stylesheet](../../../archive/attribute-demo/Demo/Components/Pages/RetrofitLab.razor.css) has 44 lines. The shared imports add 4 lines, Home adds one link and the four JSON fixtures total 41 lines. The host contains integration and experiment code. The form totals above exclude it and are not an end-to-end migration estimate.

From the repository root, reproduce the final diff with the following commands. Substitute `AttributesOnly.razor` for either endpoint to inspect the other stages. Git exits with 1 when files differ.

```powershell
$dir = 'archive/attribute-demo/Demo/Components/Retrofit'
$a = "$dir/MaterialRequestValidation.razor"
$c = "$dir/KeyedForm.razor"
git diff --no-index -- "$a" "$c"
git diff --no-index -w --numstat -- "$a" "$c"
(Get-Content $c -Raw -Encoding utf8).Replace('Name="Exp2_', 'Name="').Replace('Component="Exp2_', 'Component="').TrimEnd() |
    git diff --no-index -w --numstat -- "$a" -
```

## Verification record

The demo built without warnings or errors. Each standalone route returned one prerendered form. The browser comparison used Interactive Server and Radzen.Blazor 13.6.1.

| Exercise | Observation |
|---|---|
| Load Fehlerbeispiel laden, then Anforderung prüfen | A, B and C blocked submission with five messages each. The five individual messages survived reordering in C, including the cross-field email comparison. |
| Load Gültiges Beispiel laden and submit | All three reported success. |
| [Resized](../../../archive/attribute-demo/Demo/Datasets/material-resized.json) | B and C changed Article and Quantity from equal widths to spans 8 and 4. |
| [Reordered](../../../archive/attribute-demo/Demo/Datasets/material-reordered.json) | An edited Purpose value survived in both retrofits. Tab from the valid-sample button reached Article in B and Purpose in C. Both displayed Purpose first. |
| [Protected](../../../archive/attribute-demo/Demo/Datasets/material-protected.json) | Both reported that Email must remain visible and Quantity was clamped from 1 to 4. All five fields participate in validation. No field was made hideable for this experiment. |

## Candidates for a later intermediate layer

- **Radzen integration:** Centralize column parameter mapping, breakpoint handling and any visual-order translation. The current application helper already handles Size and SizeSM. Mapping Order alone does not solve keyboard navigation.
- **Generic Blazor integration:** Consider reusable keyed container rendering and item lookup. A container still needs access to field content. This experiment supplies it through explicit switch cases.
- **Application:** Retain business constraints, stable identities, bindings, validation and submission behavior. Keep the comparison-only ID workaround separate from estimated vendor-layer savings.

No savings, implementation time or performance results have been measured. Preserve A and C for a future comparison against the same form with a vendor layer. Use the individual routes and identical samples, widths and actions. Separate initial dataset loading and host UI from form rendering when interpreting measurements. The paired view renders two forms and is unsuitable for attributing performance to one variant.
