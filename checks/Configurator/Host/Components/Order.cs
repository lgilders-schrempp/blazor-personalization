using System.ComponentModel.DataAnnotations;

namespace ConfiguratorChecks.Components;

public sealed record Order
{
    [Required] public string CustomerName { get; set; } = "Alpine Works";
    [Range(1, 999)] public int Quantity { get; set; } = 7;
    public DateTime DeliveryDate { get; set; } = new(2026, 12, 21);
    public string Reference { get; set; } = "PO-7812";
    [Required] public string Carrier { get; set; } = "Nord Cargo";
    public string Tracking { get; set; } = "TK-38";
    public string CostCenter { get; set; } = "4100 · Operations";
}
