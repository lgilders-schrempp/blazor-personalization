using Microsoft.AspNetCore.Components;
using Sivas.Personalization.Core;

namespace Sivas.Personalization.Blazor;

public abstract class SivasDeclaration : ComponentBase, IDisposable
{
    private readonly string _anonymousKey = "_" + Guid.NewGuid().ToString("N");

    [Parameter] public string? Id { get; set; }
    [Parameter] public LayoutOptions? Layout { get; set; }
    [Parameter] public bool IsVisible { get; set; } = true;
    [Parameter] public bool IsAuthorized { get; set; } = true;

    internal string Key => Id is null ? _anonymousKey : "id:" + Id;
    internal ElementReference Marker { get; set; }

    private Action? _remove;

    internal void Register<T>(ScreenRegistry registry, List<T> siblings, T entry)
    {
        if (_remove != null)
        {
            registry.Invalidate();
            return;
        }

        siblings.Add(entry);
        _remove = () =>
        {
            siblings.Remove(entry);
            registry.StructureChanged();
        };
        registry.StructureChanged();
    }

    public void Dispose()
    {
        _remove?.Invoke();
        _remove = null;
    }

    internal LayoutNode Declare(LayoutKind kind, string? parent = null) =>
        new(Key, kind, parent, Id, Layout, IsAuthorized, IsVisible);
}

// Derive a composed editor from this base and pass its reservation to SivasLayoutItem.
public abstract class SivasEditor : SivasDeclaration
{
    [CascadingParameter] internal SivasGroup? Group { get; set; }

    [CascadingParameter] private SivasPersonalization? Owner { get; set; }

    protected string? InputId => Id == null ? null : Owner?.DomId(Id) ?? Id;
    protected ItemReservation Reservation { get; private set; } = default!;

    protected override void OnParametersSet()
    {
        var group = Group ?? throw new InvalidOperationException("Place this editor in a SivasGroup.");
        Reservation ??= new ItemReservation(group, this);
    }
}
