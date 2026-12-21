using Microsoft.AspNetCore.Components;

namespace Sivas.Personalization.Blazor;

// Optional application conveniences over the same guarded operations and
// departure path. A form without these callbacks needs no decision UI.
public partial class SivasPersonalization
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

    private Task RunConfiguredAsync(bool saving, long? requestId = null)
    {
        var callback = saving ? Save : Discard;
        return callback.HasDelegate ? DecideAsync(saving, callback.InvokeAsync, requestId) : Task.CompletedTask;
    }

    // Bind each button to the request that rendered it. The owner rechecks
    // the request and edit revisions before invoking a business callback.
    internal sealed record DirtyPrompt(string? Message, Action KeepEditing, Func<Task>? Save, Func<Task>? Discard);

    internal DirtyPrompt? Prompt { get; private set; }

    private async Task ResolveEditsAsync(long requestId)
    {
        if (!ResolveDirty.HasDelegate)
        {
            if (!Save.HasDelegate && !Discard.HasDelegate)
            {
                EntryBlocked = true;
                CloseRequest();
                return;
            }

            Prompt = new(_requested?.Message, () => Stay(requestId),
                Save.HasDelegate ? () => RunConfiguredAsync(true, requestId) : null,
                Discard.HasDelegate ? () => RunConfiguredAsync(false, requestId) : null);
            return;
        }

        var decision = new DirtyResolution((saving, operation) => DecideAsync(saving, operation, requestId));
        _custom = decision;
        try
        {
            await ResolveDirty.InvokeAsync(decision);
        }
        catch (OperationCanceledException)
        {
            if (_custom == decision)
            {
                _confirmed = null;
                _operation = null;
            }
        }
        finally
        {
            if (_custom == decision)
                CloseRequest(withdrawn: false);
        }
    }

    private void Stay(long requestId)
    {
        if (!CanStart(Transition.Decision) || Prompt == null || RequestId != requestId)
            return;
        HasPendingInput = _stamp?.PendingInput == true;
        _focusReturn = FocusReturn.Editor;
        CloseRequest();
        InputBlocked = false;
        StateHasChanged();
    }
}
