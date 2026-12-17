using PreferencesDocument = Sivas.Personalization.Core.Personalization;

namespace Sivas.Personalization.Blazor;

// One per editable screen. The host owns business edits and must confirm and lock a
// clean record before any layout can replace what the user is currently editing.
public sealed class PersonalizationSession(PreferencesDocument initial, Func<Task<bool>> tryLockCleanRecord)
{
    public PreferencesDocument Accepted { get; private set; } = initial;
    public PreferencesDocument Current => _preview ?? Accepted;
    public bool IsPreviewing => _preview != null;
    public bool IsChecking { get; private set; }
    public PreferencesDocument? Deferred { get; private set; }
    public bool HasDeferredUpdate => Deferred != null;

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

    public void FinishPreview(bool save)
    {
        if (_preview == null)
            return;
        if (save)
            Accepted = _preview;
        _preview = null;
        ApplyDeferred();
    }

    // Incoming complete snapshots supersede earlier pending snapshots. Never interrupt
    // either workflow. The next safe boundary applies the latest incoming preferences.
    public Task ReceiveAsync(PreferencesDocument layout)
    {
        Deferred = layout;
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

    private void ApplyDeferred()
    {
        if (Deferred == null)
            return;
        Accepted = Deferred;
        Deferred = null;
    }

    private async Task<bool> TryAcquireAsync()
    {
        if (IsChecking)
            return false;
        IsChecking = true;
        try
        {
            return await tryLockCleanRecord();
        }
        finally
        {
            IsChecking = false;
        }
    }
}
