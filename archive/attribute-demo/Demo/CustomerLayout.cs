using Personalization;

namespace Demo;

/// <summary>The application owns identifiers, the default layout and current business rules.</summary>
public static class CustomerLayout
{
    public const string Scope = "Customer.Details";

    public static ItemDefinition[] Fields(bool requireTaxId) =>
    [
        new("Company", 6, MinSpan: 6, MaxSpan: 12),
        new("Contact", 6, Movable: true, Hideable: true, MinSpan: 4, MaxSpan: 12),
        new("Email", 6, Movable: true, Hideable: true, MinSpan: 6, MaxSpan: 12),
        new("Phone", 6, Movable: true, Hideable: true, MinSpan: 4, MaxSpan: 12),
        new("TaxId", 6, Movable: true, Hideable: !requireTaxId, MinSpan: 4, MaxSpan: 12),
        new("City", 6, Movable: true, Hideable: true, MinSpan: 4, MaxSpan: 12)
    ];
}
