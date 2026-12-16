using global::Personalization;

namespace Demo.Components.Retrofit;

/// <summary>Mirror the original widths. Every field participates in validation and stays visible.</summary>
public static class MaterialLayout
{
    private static readonly ItemDefinition[] Fields =
    [
        new("Article", 6, Movable: true, MinSpan: 4, MaxSpan: 12),
        new("Quantity", 6, Movable: true, MinSpan: 4, MaxSpan: 12),
        new("Email", 6, Movable: true, MinSpan: 6, MaxSpan: 12),
        new("EmailConfirmation", 6, Movable: true, MinSpan: 6, MaxSpan: 12),
        new("Purpose", 12, Movable: true, MinSpan: 6, MaxSpan: 12)
    ];

    public static global::Personalization.Layout Resolve(string json) => LayoutResolver.Resolve("Material.Request", Fields, json);
}
