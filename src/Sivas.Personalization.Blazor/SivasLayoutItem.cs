using Microsoft.AspNetCore.Components;
using Sivas.Personalization.Core;

namespace Sivas.Personalization.Blazor;

// Register the fragment without mounting a second copy of the editor here.
public sealed class SivasLayoutItem : SivasDeclaration
{
    [CascadingParameter] internal GroupRegistration? Group { get; set; }
    [Parameter] public ItemReservation? Reservation { get; set; }
    [Parameter, EditorRequired] public RenderFragment ChildContent { get; set; } = default!;

    protected override void OnParametersSet()
    {
        var group = Group ?? throw new InvalidOperationException("Place a SivasLayoutItem in a SivasGroup.");
        if (!Stage(group.Section.Batch))
            return;
        var slot = Reservation ?? group.Reserve(this, Declare(LayoutKind.Item, group.Node.Key));
        if (slot.Group != group)
            return; // A cascading update can arrive before the new outer reservation.
        slot.Content = ChildContent;
    }
}
