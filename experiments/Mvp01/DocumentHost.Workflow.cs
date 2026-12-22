using Microsoft.AspNetCore.Components;

using Sivas.Personalization.Blazor;
namespace MvpFixtures;

// Optional application conveniences over the same guarded operations and
// departure path. A form without these callbacks needs no decision UI.
public partial class DocumentHost
{
    [Parameter] public EventCallback<RecordOperation> Save { get; set; }
    [Parameter] public EventCallback<RecordOperation> Discard { get; set; }
    [Parameter] public EventCallback<DirtyResolution> ResolveDirty { get; set; }

    internal Task RequestChangeAsync(EventCallback change, string message) =>
        change.HasDelegate ? RequestAsync(new(Transition.Departure, Change: change, Message: message)) : Task.CompletedTask;

    /// <summary>Attempt departure without opening a dirty-record prompt.</summary>
    public Task<bool> TryChangeAsync(Action change) =>
        RequestAsync(new(Transition.Departure, Change: EventCallback.Factory.Create(this, change)), prompt: false);

    public Task SaveAsync() => RunConfiguredAsync(true);
    public Task DiscardAsync() => RunConfiguredAsync(false);

    private Task RunConfiguredAsync(bool saving, PendingDecision? pending = null)
    {
        var callback = saving ? Save : Discard;
        return callback.HasDelegate ? DecideAsync(saving, callback.InvokeAsync, pending) : Task.CompletedTask;
    }

    // Bind each button to the request that rendered it. The owner rechecks
    // the request and edit revisions before invoking a business callback.
    internal sealed record DirtyPrompt(string? Message, Action KeepEditing, Func<Task>? Save, Func<Task>? Discard);

    internal DirtyPrompt? Prompt => _decision?.Prompt;

    private async Task ResolveEditsAsync(PendingDecision pending)
    {
        if (!ResolveDirty.HasDelegate)
        {
            if (!Save.HasDelegate && !Discard.HasDelegate)
            {
                EntryBlocked = true;
                CloseRequest();
                return;
            }

            pending.Prompt = new(pending.Request.Message, () => Stay(pending),
                Save.HasDelegate ? () => RunConfiguredAsync(true, pending) : null,
                Discard.HasDelegate ? () => RunConfiguredAsync(false, pending) : null);
            return;
        }

        var decision = new DirtyResolution((saving, operation) => DecideAsync(saving, operation, pending));
        pending.Custom = decision;
        try
        {
            await ResolveDirty.InvokeAsync(decision);
        }
        catch (OperationCanceledException)
        {
            if (_decision == pending)
            {
                _confirmed = null;
                _operation = null;
            }
        }
        finally
        {
            if (_decision == pending)
                CloseRequest(withdrawn: false);
        }
    }

    private void Stay(PendingDecision pending)
    {
        if (!CanStart(Transition.Decision) || Prompt == null || _decision != pending)
            return;
        HasPendingInput = pending.Stamp?.PendingInput == true;
        _focusReturn = FocusReturn.Editor;
        CloseRequest();
        InputBlocked = false;
        StateHasChanged();
    }
}
