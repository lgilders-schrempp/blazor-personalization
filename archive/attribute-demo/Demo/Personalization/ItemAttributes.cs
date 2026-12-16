using Personalization;

namespace Demo.Personalization;

/// <summary>Keep hidden controls mounted. Emit both states so a later render can restore the item.</summary>
public static class ItemAttributes
{
    public static Dictionary<string, object> Common(LayoutItem item) => new()
    {
        ["data-p-id"] = item.Id,
        ["data-span"] = item.Span,
        ["hidden"] = !item.Visible
    };

    public static Dictionary<string, object> Html(LayoutItem item)
    {
        var attributes = Common(item);
        attributes["class"] = $"field span-{item.Span}";
        return attributes;
    }
}
