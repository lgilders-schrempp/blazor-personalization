using Microsoft.AspNetCore.Components;
using Microsoft.AspNetCore.Components.Rendering;

namespace Sivas.Personalization.Blazor;

// Register the fragment without mounting a second copy of the editor here.
public sealed class SivasLayoutItem : SivasDeclaration
{
    [CascadingParameter] internal SivasGroup? Group { get; set; }
    [Parameter] public ItemReservation? Reservation { get; set; }
    [Parameter, EditorRequired] public RenderFragment ChildContent { get; set; } = default!;

    internal SivasDeclaration Owner => Reservation?.Owner ?? this;

    protected override void OnParametersSet()
    {
        var group = Group ?? throw new InvalidOperationException("Place a SivasLayoutItem in a SivasGroup.");
        if (Reservation != null && Reservation.Group != group)
            throw new InvalidOperationException("An editor reservation belongs to its declaring group.");
        Register(group.Registry, group.Items, this);
    }

    protected override void BuildRenderTree(RenderTreeBuilder builder)
    {
        builder.OpenElement(0, "sivas-order-marker");
        builder.AddAttribute(1, "hidden", true);
        builder.AddElementReferenceCapture(2, element => Marker = element);
        builder.CloseElement();
    }
}
