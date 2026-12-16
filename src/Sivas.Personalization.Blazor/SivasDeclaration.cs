using Microsoft.AspNetCore.Components;
using Sivas.Personalization.Core;

namespace Sivas.Personalization.Blazor;

public abstract class SivasDeclaration : ComponentBase, IDisposable
{
    private readonly string _privateKey = Guid.NewGuid().ToString("N");

    [Parameter] public string? Id { get; set; }
    [Parameter] public LayoutOptions? Layout { get; set; }
    [Parameter] public bool IsVisible { get; set; } = true;
    [Parameter] public bool IsAuthorized { get; set; } = true;

    private ScreenBatch? _registered;

    internal bool Stage(ScreenBatch batch)
    {
        if (batch.Closed)
        {
            // A child can change eligibility independently of the screen's parent.
            batch.Invalidate();
            return false;
        }
        _registered = batch;
        return true;
    }

    internal ItemReservation? ActiveSlot { get; set; }

    public void Dispose()
    {
        if (ActiveSlot is { } slot && !slot.Group.Section.Batch.Closed)
            slot.Group.Items.Remove(slot);
        _registered?.Invalidate();
    }

    internal LayoutNode Declare(LayoutKind kind, string? parent = null) =>
        new(Id is null ? "_" + _privateKey : "id:" + Id, kind, parent, Id, Layout, IsAuthorized, IsVisible);
}

// Derive a composed editor from this base and pass its reservation to SivasLayoutItem.
public abstract class SivasEditor : SivasDeclaration
{
    [CascadingParameter] internal GroupRegistration? Group { get; set; }

    protected ItemReservation Reservation { get; private set; } = default!;

    protected override void OnParametersSet()
    {
        var group = Group ?? throw new InvalidOperationException("Place this editor in a SivasGroup.");
        if (Stage(group.Section.Batch))
            Reservation = group.Reserve(this, Declare(LayoutKind.Item, group.Node.Key));
    }
}
