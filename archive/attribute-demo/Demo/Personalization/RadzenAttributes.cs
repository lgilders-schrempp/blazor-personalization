using Personalization;
using Radzen.Blazor;

namespace Demo.Personalization;

/// <summary>Map the logical span to real Radzen parameters and leave the DOM order to Blazor.</summary>
public static class RadzenAttributes
{
    public static Dictionary<string, object> Column(LayoutItem item)
    {
        var attributes = ItemAttributes.Common(item);
        attributes[nameof(RadzenColumn.Size)] = 12;
        attributes[nameof(RadzenColumn.SizeSM)] = item.Span;
        return attributes;
    }
}
