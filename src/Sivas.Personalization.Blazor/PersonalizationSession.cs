using PreferencesDocument = Sivas.Personalization.Core.Personalization;

namespace Sivas.Personalization.Blazor;

// One per editable screen. The host owns business edits and must confirm and lock a
// clean record before any layout can replace what the user is currently editing.
public sealed class PersonalizationSession(PreferencesDocument initial, Func<Task<bool>> tryLockCleanRecord,
    Action? editorsSettled = null)
{
    // The session outlives individual inputs and may also be used without a form owner.
    public EditorReadiness Editors { get; } = new(editorsSettled);

    // Hosts managing their own draft call this on replacement, never on a layout change.
    public void ReplaceDraft() => Editors.ReplaceDraft();

    public PreferencesDocument Accepted { get; private set; } = initial;
    public PreferencesDocument Current => _preview ?? Accepted;
    public bool IsPreviewing => _preview != null;
    public bool IsChecking { get; private set; }
    public PreferencesDocument? Deferred { get; private set; }
    public bool HasDeferredUpdate => Deferred != null;

    // A guarded form may require a separate reservation before consuming
    // the queue, even when Save or preview exit already holds a browser lock.
    internal Func<bool>? DeliveryAllowed { get; init; }
    internal void Queue(PreferencesDocument layout) => Deferred = layout;

    private PreferencesDocument? _preview;

    public async Task<bool> TryPreviewAsync(PreferencesDocument layout)
    {
        if (!IsPreviewing && !await TryAcquireAsync())
            return false;
        _preview = layout;
        return true;
    }

    // Called only while the screen still holds the confirmed business-save lease.
    internal void Resume(PreferencesDocument? request)
    {
        if (request != null)
            _preview = request;
        else
            ApplyDeferred();
    }

    public void FinishPreview(bool save) => FinishPreview(save, applyDeferred: true);

    // A revoked editor may have to exit while the application vetoes delivery.
    internal void FinishPreview(bool save, bool applyDeferred)
    {
        if (_preview == null)
            return;
        if (save)
            Accepted = _preview;
        _preview = null;
        if (applyDeferred && Editors.IsReady)
            ApplyDeferred();
    }

    // Incoming complete snapshots supersede earlier pending snapshots. Never interrupt
    // either workflow. The next safe boundary applies the latest incoming preferences.
    public Task ReceiveAsync(PreferencesDocument layout)
    {
        Queue(layout);
        return RetryDeferredAsync();
    }

    public Task RetryDeferredAsync() => Deferred == null ? Task.CompletedTask : TryLockForUpdateAsync();

    // A snapshot can arrive during the host's browser round trip. Consume it under
    // the same lock before the host replaces the record or its declarations.
    public async Task<bool> TryLockForUpdateAsync()
    {
        if (IsPreviewing || !await TryAcquireAsync())
            return false;
        ApplyDeferred();
        return true;
    }

    internal void ApplyDeferred()
    {
        if (Deferred == null || DeliveryAllowed?.Invoke() == false)
            return;
        Accepted = Deferred;
        Deferred = null;
    }

    private async Task<bool> TryAcquireAsync()
    {
        if (IsChecking || !Editors.IsReady)
            return false;
        IsChecking = true;
        try
        {
            return await tryLockCleanRecord() && Editors.IsReady;
        }
        finally
        {
            IsChecking = false;
        }
    }
}
