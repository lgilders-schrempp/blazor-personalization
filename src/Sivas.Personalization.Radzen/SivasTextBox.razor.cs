using System.Linq.Expressions;
using Microsoft.AspNetCore.Components;

namespace Sivas.Personalization.Radzen;

// Strongly typed vendor surface. Omitted settings are never sent to the control,
// so defaults such as localized labels are supplied by the installed version.
public partial class SivasTextBox
{
    [Parameter] public long? MaxLength { get; set; }
    [Parameter] public bool Trim { get; set; }
    [Parameter] public global::Radzen.Blazor.AutoCompleteType AutoCompleteType { get; set; } = global::Radzen.Blazor.AutoCompleteType.On;
    [Parameter] public EventCallback<string> ValueChanged { get; set; }
    [Parameter] public string Value { get; set; } = default!;
    [Parameter] public EventCallback<string> Change { get; set; }
    [Parameter] public Expression<Func<string>>? ValueExpression { get; set; }
}
