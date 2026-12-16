# Known limitations of the demo

These findings apply to the [archived `@attributes` demo](../../archive/attribute-demo/README.md). The [SIVAS Web architecture](scope-and-architecture.md) still needs separate evaluation.

| ID | Observed boundary | Current handling |
|---|---|---|
| LIM-001 | An attribute helper cannot inspect sibling parameters to discover their defaults. | [CustomerLayout](../../archive/attribute-demo/Demo/CustomerLayout.cs) explicitly declares the defaults. [RadzenAttributes](../../archive/attribute-demo/Demo/Personalization/RadzenAttributes.cs) supplies the effective sizes on every render. |
| LIM-002 | Splatting alone does not reorder the DOM. Radzen's visual order does not change keyboard order. | [Home](../../archive/attribute-demo/Demo/Components/Pages/Home.razor) renders keyed items in the resolved sequence. |
| LIM-003 | Setting a Radzen column's span does not ensure its text box fits. | The [demo stylesheet](../../archive/attribute-demo/Demo/wwwroot/app.css) sizes inputs to their columns and aligns the HTML grid with the installed theme's 768px breakpoint. |
| LIM-004 | HTML `hidden` keeps controls mounted. It only changes presentation. | Authorization remains the application's responsibility. |

These observations come from [EXP-001](experiments/EXP-001-dataset-switching.md). The experiment covers a single grid with text inputs. It does not establish behavior for complex editors, other hosting models or form submission.
