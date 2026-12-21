using Microsoft.AspNetCore.Components;

namespace Sivas.Personalization.Blazor;

// A reusable UI description. Each handle expires on preview exit or editor replacement.
public sealed record LayoutConfigurator(RenderFragment<LayoutCommands> Actions,
    RenderFragment<LayoutEditorView>? Tools = null, RenderFragment? Instructions = null)
{
    // Unprefixed control IDs reserved throughout the editor's lifetime, even
    // when the corresponding action is temporarily absent from the DOM.
    public System.Collections.Immutable.ImmutableHashSet<string> ReservedIds { get; init; } = [];
}

// The UI receives guarded commands, never the owner's mutable session or draft.
public sealed class LayoutCommands
{
    private readonly SivasPersonalization _owner;

    internal LayoutCommands(SivasPersonalization owner)
    {
        _owner = owner;
        View = new(owner.Session);
    }

    public LayoutEditorView View { get; }
    public string IdPrefix => _owner.EffectivePrefix;
    public bool IsPreviewing => _owner.Commands == this && _owner.IsPreviewing;
    public bool SavingLayout => IsPreviewing && _owner.SavingLayout;
    public bool Busy => SavingLayout || _owner.Commands != this || _owner.IsBusy || _owner.Pending || _owner.NavigationPending;

    public Task EnterAsync() => Busy || IsPreviewing ? Task.CompletedTask : _owner.PreviewAsync(_owner.Accepted);
    public Task ResetAsync() => Busy ? Task.CompletedTask : _owner.PreviewAsync(_owner.Defaults);
    public Task FinishAsync(bool save) => IsPreviewing ? _owner.FinishAsync(save) : Task.CompletedTask;
}
