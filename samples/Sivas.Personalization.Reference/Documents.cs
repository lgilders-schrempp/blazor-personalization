using System.ComponentModel.DataAnnotations;

namespace Sivas.Personalization.Reference;

// Each record has only scalar fields. A record copy is a separate editable draft.
public abstract record Document(string Number, string Title);

public sealed record SalesOrder() : Document("SO-1042", "Sales order")
{
    [Required(ErrorMessage = "Enter a customer.")]
    public string? Customer { get; set; } = "Alpine Works";
    public string? Reference { get; set; } = "PO-7812";
    public string? Contact { get; set; } = "Lina Fischer";
    public string? Carrier { get; set; } = "Nord Cargo";
    [Required(ErrorMessage = "Choose a delivery date.")]
    public DateTime? DeliveryDate { get; set; } = new DateTime(2026, 12, 23);
    public string? Destination { get; set; } = "Stuttgart";
}

public sealed record Receipt() : Document("GR-2084", "Receiving checklist")
{
    [Required(ErrorMessage = "Enter an inspector.")]
    public string? Inspector { get; set; } = "Emil Braun";
    public string? Note { get; set; } = "Bay 3";
    public bool PackagingIntact { get; set; } = true;
    public bool QuantityVerified { get; set; }
}

public sealed record Shipment() : Document("SH-100", "Shipment")
{
    [Required(ErrorMessage = "Enter a carrier.")]
    public string? Carrier { get; set; } = "Nord Cargo";
    [Required(ErrorMessage = "Choose a pickup date.")]
    public DateTime? Pickup { get; set; } = new DateTime(2026, 12, 22);
    public string? Depot { get; set; } = "North";
    public string? Tracking { get; set; } = "NC-39015";
}
