using Microsoft.AspNetCore.Components;
using Sivas.Personalization.Blazor;
using System.Linq.Expressions;

namespace Sivas.Personalization.Native;

// Share the InputBase parameter surface while keeping the actual input
// responsible for its EditContext, parsing, CSS classes and validation.
public abstract class NativeEditor<TValue> : SivasEditor
{
    [Parameter] public string? Label { get; set; }
    [Parameter] public string? DisplayName { get; set; }
    [Parameter] public TValue? Value { get; set; }
    [Parameter] public EventCallback<TValue> ValueChanged { get; set; }
    [Parameter] public Expression<Func<TValue>>? ValueExpression { get; set; }
    [Parameter(CaptureUnmatchedValues = true)]
    public IReadOnlyDictionary<string, object>? AdditionalAttributes { get; set; }

    // Id belongs to the layout. An explicit HTML id takes precedence for
    // the label and input only. Give InputBase its own mutable copy.
    protected string ElementId => AdditionalAttributes?.FirstOrDefault(pair =>
        string.Equals(pair.Key, "id", StringComparison.OrdinalIgnoreCase)).Value?.ToString() ?? InputId;

    protected IReadOnlyDictionary<string, object> InputAttributes
    {
        get
        {
            var attributes = new Dictionary<string, object>(StringComparer.OrdinalIgnoreCase);
            if (AdditionalAttributes != null)
                foreach (var attribute in AdditionalAttributes)
                    attributes[attribute.Key] = attribute.Value;
            attributes["id"] = ElementId;
            return attributes;
        }
    }
}
