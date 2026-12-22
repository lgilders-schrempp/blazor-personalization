using Microsoft.AspNetCore.Components;
using System.Collections.Immutable;
using Sivas.Personalization.Core;

namespace Sivas.Personalization.Blazor;

public abstract class SivasDeclaration : ComponentBase, IDisposable
{
    private readonly string _anonymousKey = "_" + Guid.NewGuid().ToString("N");

    [Parameter] public string? Id { get; set; }
    [Parameter] public LayoutOptions? Layout { get; set; }
    // A flat setting overrides only the corresponding shared preset value.
    [Parameter] public decimal? WidthPercent { get; set; }
    [Parameter] public decimal? MinWidthPercent { get; set; }
    [Parameter] public decimal? MaxWidthPercent { get; set; }
    [Parameter] public bool? CanResize { get; set; }
    [Parameter] public bool? CanReorder { get; set; }
    [Parameter] public bool? CanMove { get; set; }
    [Parameter] public bool? CanReceive { get; set; }
    [Parameter] public ImmutableHashSet<string>? AllowedContainers { get; set; }

    [Parameter] public bool IsVisible { get; set; } = true;
    [Parameter] public bool IsAuthorized { get; set; } = true;

    internal string Key => Id is null ? _anonymousKey : "id:" + Id;
    internal ElementReference Marker { get; set; }

    private Action? _remove;
    protected bool IsDisposed { get; private set; }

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
        IsDisposed = true;
        _remove?.Invoke();
        _remove = null;
    }

    // A vendor can suppress its control without overriding the application's visibility rule.
    protected virtual bool LayoutVisible => IsVisible;

    internal LayoutNode Declare(LayoutKind kind, string? parent = null) =>
        new(Key, kind, parent, Id, EffectiveLayout(), IsAuthorized, LayoutVisible);

    internal LayoutOptions? EffectiveLayout()
    {
        var options = Layout;
        if (WidthPercent != null || MinWidthPercent != null || MaxWidthPercent != null || CanResize != null ||
            CanReorder != null || CanMove != null || CanReceive != null || AllowedContainers != null)
            options = new(WidthPercent ?? Layout?.WidthPercent, MinWidthPercent ?? Layout?.MinWidthPercent,
                MaxWidthPercent ?? Layout?.MaxWidthPercent, CanResize ?? Layout?.CanResize,
                CanReorder ?? Layout?.CanReorder, CanMove ?? Layout?.CanMove,
                CanReceive ?? Layout?.CanReceive, AllowedContainers ?? Layout?.AllowedContainers);
        return options;
    }
}

// Derive a composed editor from this base and pass its reservation to SivasLayoutItem.
public abstract partial class SivasEditor : SivasDeclaration
{
    [CascadingParameter] internal SivasGroup? Group { get; set; }

    [CascadingParameter] private SivasPersonalization? Owner { get; set; }

    [CascadingParameter] protected EditorReadiness? Editors { get; set; }
    // The per-declaration fallback associates a fixed editor with its label
    // without assigning a persistent personalization ID.
    protected string InputId => Owner?.EditorId(Id ?? Key) ?? Id ?? Key;
    // Preserve an absent callback and guard the full task returned by the screen.
    protected EventCallback<T> Track<T>(EventCallback<T> callback) =>
        EditorReadiness.Track(this, Editors, callback, () => !IsDisposed && Owner?.Locked != true);

    protected ItemReservation Reservation { get; private set; } = default!;

    protected override void OnParametersSet()
    {
        var group = Group ?? throw new InvalidOperationException("Place this editor in a SivasGroup.");
        Reservation ??= new ItemReservation(group, this);
    }
}
