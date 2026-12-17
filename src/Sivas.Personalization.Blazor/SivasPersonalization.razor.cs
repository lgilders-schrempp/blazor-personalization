using Microsoft.AspNetCore.Components;
using Microsoft.AspNetCore.Components.Forms;
using Microsoft.JSInterop;
using PreferencesDocument = Sivas.Personalization.Core.Personalization;

namespace Sivas.Personalization.Blazor;

// One owner per mounted screen. Keyed EditForm replacements do not recreate the
// session or drop the browser lock between a business decision and its preview.
public partial class SivasPersonalization : IAsyncDisposable
{
    [Inject] private IJSRuntime JS { get; set; } = default!;
    // Scope browser IDs to this mounted instance without changing saved layout keys.
    [Parameter] public string IdPrefix { get; set; } = "";
    [Parameter] public PreferencesDocument? Initial { get; set; }
    [Parameter] public PreferencesDocument Defaults { get; set; } = PreferencesDocument.Empty;
    [Parameter, EditorRequired] public object RecordKey { get; set; } = default!;
    [Parameter, EditorRequired] public EditContext Form { get; set; } = default!;
    [Parameter] public Func<bool>? IsDirty { get; set; }
    [Parameter] public Func<bool>? IsSaving { get; set; }
    [Parameter] public bool NavigationPending { get; set; }
    [Parameter] public EventCallback<RecordOperation> Save { get; set; }
    [Parameter] public EventCallback<RecordOperation> Discard { get; set; }
    [Parameter] public EventCallback<DirtyResolution> ResolveDirty { get; set; }
    [Parameter] public EventCallback<PreferencesDocument> LayoutAccepted { get; set; }
    [Parameter] public EventCallback<string> LayoutSaved { get; set; }
    [Parameter, EditorRequired] public RenderFragment ChildContent { get; set; } = default!;

    public string DomId(string id) => IdPrefix + id;

    private bool Busy => IsSaving?.Invoke() == true;
    internal bool InputBlocked { get; private set; }
    internal bool EntryBlocked { get; private set; }
    internal bool SavingLayout => _pendingLayoutSave != null;
    private object? _pendingLayoutSave;
    internal bool ShowPrompt => Pending && _stamp != null && _custom == null;
    public bool IsPreviewing => Session.IsPreviewing;
    public bool Pending => _requested != null;
    internal long RequestId { get; private set; }
    public bool IsBusy => !Ready || Busy || _working || _acquiring || Session.IsChecking || _releasing || (_lease != 0 && !IsPreviewing);
    public bool Locked => IsPreviewing || _working || Busy;
    public PreferencesDocument Current => Session.Current;
    public PreferencesDocument Accepted => Session.Accepted;
    public PreferencesDocument? Deferred => Session.Deferred;
    internal PersonalizationSession Session { get; private set; } = default!;
    internal bool Ready { get; private set; }
    internal ElementReference Fields { get; set; }
    internal SivasScreen? Screen { get; set; }
    private IJSObjectReference? _guard;
    private DotNetObjectReference<SivasPersonalization>? _reference;
    private object? _record;
    private EditContext? _context;
    private long _generation, _revision, _sequence, _lease, _incomingRevision = -1;
    private bool _disposed, _acquiring, _working, _committed, _release, _releasing;
    private bool _waitingForReadiness, _verifying;
    // Record changes share prompt identity and validation with layout entry.
    private sealed record EntryRequest(PreferencesDocument? Layout, EventCallback Change = default, string? Message = null);
    private EntryRequest? _requested;
    internal string? PromptMessage => _requested?.Message;
    private DirtyResolution? _custom;
    private long _requestRevision;
    private EditStamp? _stamp;
    private long? _buttonRevision;
    private bool _deliveringChange;
    private sealed record EditStamp(long Revision);
    private RecordOperation? _operation;
    private (long Revision, EntryRequest? Request)? _confirmed;
    internal long Generation => _generation;
    private bool CanCheckRecord => Ready && !_working && !Pending && !NavigationPending && Clean;
    private bool Clean => !Busy && IsDirty?.Invoke() != true && !Form.IsModified() && !Form.GetValidationMessages().Any();

    protected override void OnInitialized() => Session = new(Initial ?? Defaults, TryLockCleanAsync);

    protected override void OnParametersSet()
    {
        // A newly bound draft invalidates old decisions even if its key is unchanged.
        // An acknowledged operation can itself rebuild the form during restoration.
        var rebound = _context != null && _context != Form;
        if (!Equals(_record, RecordKey) || (rebound && _operation?.Accepted != true))
        {
            if (_record != null)
            {
                CloseRequest();
                _operation = null;
                EntryBlocked = false;
                _confirmed = null;
                _pendingLayoutSave = null;
                _buttonRevision = null;
                InputBlocked = false;
                _working = false;
                if (IsPreviewing)
                    Session.FinishPreview(false);
                _release = _committed = true;
            }
            _record = RecordKey;
            _generation++;
        }
        if (_context == Form)
            return;
        _operation = null;
        if (_context != null)
            _context.OnFieldChanged -= Edited;
        _context = Form;
        _context.OnFieldChanged += Edited;
    }

    private void Edited(object? sender, FieldChangedEventArgs args) => _revision++;

    // Sampled synchronously by the button handler before its first await.
    [JSInvokable]
    public void ButtonActivation(long revision, bool starting) =>
        _buttonRevision = starting ? revision : null;

    // A native blur can deliver the edit that opened the prompt. Only advance
    // the baseline for one notification inside that specific change event.
    [JSInvokable]
    public void BufferedChange(long requestId, bool starting)
    {
        if (_disposed || !Pending || requestId != RequestId)
            return;
        if (starting)
            _deliveringChange = _requestRevision == _revision;
        else
        {
            if (_deliveringChange && _revision == _requestRevision + 1)
                _requestRevision = _revision;
            _deliveringChange = false;
        }
    }

    private async Task<bool> TryLockCleanAsync()
    {
        // A managed veto can end without a browser lease ever being acquired.
        // A browser veto, in contrast, must not trigger another check on every render.
        var ready = CanCheckRecord;
        _waitingForReadiness = !ready && Deferred != null;
        if (!ready || !await AcquireAsync("clean"))
            return false;
        _release = true;
        return Clean && !NavigationPending;
    }

    private async Task<bool> AcquireAsync(string mode, long? browserRevision = null)
    {
        if (_disposed || !Ready || _acquiring || _lease != 0 || _releasing)
            return false;
        var lease = ++_sequence;
        var generation = _generation;
        var context = Form;
        var revision = _revision;
        _acquiring = true;
        try
        {
            // A prompt has its own stamp. For ordinary Restore use this click's
            // revision, falling back to a fresh sample for programmatic calls.
            if (mode == "discard")
                browserRevision ??= _buttonRevision;
            if (mode == "discard" && browserRevision == null)
            {
                var stamp = await _guard!.InvokeAsync<EditStamp?>("editStamp", Fields);
                if (stamp == null || _disposed || generation != _generation || revision != _revision || context != Form)
                    return false;
                browserRevision = stamp.Revision;
            }
            if (!await _guard!.InvokeAsync<bool>("tryLock", Fields, lease, mode, browserRevision))
                return false;
            if (_disposed)
                return false;
            if (generation != _generation || revision != _revision || context != Form)
            {
                await _guard!.InvokeVoidAsync("release", Fields, lease, false);
                return false;
            }
            _lease = lease;
            return true;
        }
        catch (JSDisconnectedException)
        {
            return false;
        }
        finally
        {
            _acquiring = false;
        }
    }

    public Task PreviewAsync(PreferencesDocument layout) => RequestAsync(new(layout));

    internal Task RequestChangeAsync(EventCallback change, string message) =>
        change.HasDelegate ? RequestAsync(new(null, change, message)) : Task.CompletedTask;

    private async Task RequestAsync(EntryRequest request)
    {
        if (IsBusy || NavigationPending || Pending || _disposed || (request.Change.HasDelegate && IsPreviewing))
            return;
        EntryBlocked = InputBlocked = false;
        var generation = _generation;
        var ready = request.Layout is { } layout
            ? await Session.TryPreviewAsync(layout)
            : await Session.TryLockForUpdateAsync();
        if (_disposed || generation != _generation)
            return;
        if (ready && request.Layout != null)
            _pendingLayoutSave = null;
        if (ready && request.Change.HasDelegate)
        {
            await ChangeRecordAsync(request.Change);
            return;
        }
        if (!ready && !Busy && !NavigationPending)
        {
            if (!ResolveDirty.HasDelegate && !Save.HasDelegate && !Discard.HasDelegate)
            {
                // A blocked request cannot reopen on a later ordinary submit.
                EntryBlocked = true;
            }
            else
            {
                RequestId++;
                _requested = request;
                await BeginDecisionAsync(RequestId);
            }
        }
        if (!_disposed)
            StateHasChanged();
    }

    // Parent renders during a load must not release the acquired record lock.
    private async Task ChangeRecordAsync(EventCallback change)
    {
        var generation = _generation;
        _working = true;
        try
        {
            StateHasChanged();
            await change.InvokeAsync();
        }
        catch (OperationCanceledException)
        {
            // Keep the original record and any already confirmed business outcome.
        }
        finally
        {
            if (!_disposed && generation == _generation)
            {
                _working = false;
                StateHasChanged();
            }
        }
    }

    // Stamp both prompt types before displaying them. A later edit invalidates
    // even an otherwise valid choice on the same record and layout.
    private async Task BeginDecisionAsync(long requestId)
    {
        _requestRevision = _revision;
        try
        {
            var stamp = await _guard!.InvokeAsync<EditStamp?>("editStamp", Fields, requestId);
            if (_disposed || RequestId != requestId || !Pending)
                return;
            if (stamp == null || Busy || NavigationPending)
            {
                CloseRequest();
                return;
            }
            _stamp = stamp;
            if (!ResolveDirty.HasDelegate)
                return;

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
                    CloseRequest();
            }
        }
        catch (JSDisconnectedException)
        {
            Ready = false;
            CloseRequest();
        }
    }

    private void CloseRequest()
    {
        _custom?.Close();
        _custom = null;
        _deliveringChange = false;
        _stamp = null;
        _requested = null;
    }

    internal Task DecidePromptAsync(long requestId, bool saving) =>
        ShowPrompt ? RunConfiguredAsync(saving, requestId) : Task.CompletedTask;

    internal void Stay(long requestId)
    {
        if (IsBusy || !ShowPrompt || RequestId != requestId || _disposed)
            return;
        CloseRequest();
        InputBlocked = false;
        StateHasChanged();
    }

    internal async Task FinishAsync(bool save)
    {
        if (!IsPreviewing || IsBusy)
            return;
        var local = Current;
        // Export the authorized local snapshot before a deferred delivery can replace it.
        string? json = null;
        if (save && LayoutSaved.HasDelegate)
        {
            if (SavingLayout || Screen is not { } screen)
                return;
            if (!screen.ReadyForInput)
            {
                // A structural refresh withdraws the export. Wait for the latest
                // declaration, unless Cancel or a new preview supersedes this Save.
                var pending = _pendingLayoutSave = new object();
                StateHasChanged();
                await screen.WaitForPresentationAsync();
                if (_disposed || _pendingLayoutSave != pending)
                    return;
                _pendingLayoutSave = null;
                if (!IsPreviewing || IsBusy || Screen != screen || Current != local)
                    return;
            }
            if (!screen.ReadyForInput || (json = screen.ExportJson()) == null)
                return;
        }
        _pendingLayoutSave = null;
        Session.FinishPreview(save);
        _release = true;
        StateHasChanged();
        if (save && Accepted == local)
            await LayoutAccepted.InvokeAsync(local);
        if (json != null)
            await LayoutSaved.InvokeAsync(json);
    }

    // One monotonically increasing delivery sequence per mounted preference scope.
    // Key the owner by preference scope when changing users or screens.
    public async Task ReceiveAsync(PreferencesDocument layout, long revision)
    {
        if (_disposed || revision <= _incomingRevision)
            return;
        _incomingRevision = revision;
        if (Deferred == null && (layout == Accepted ||
            layout.SourceJson == Accepted.SourceJson && layout.Components.SequenceEqual(Accepted.Components) &&
            layout.Diagnostics.SequenceEqual(Accepted.Diagnostics)))
            return;
        await Session.ReceiveAsync(layout);
        if (!_disposed)
            StateHasChanged();
    }

    // Use the same input barrier for record navigation and structural fixture changes.
    public async Task<bool> TryChangeAsync(Action change)
    {
        if (IsBusy || Pending || NavigationPending || _disposed)
            return false;
        if (!IsPreviewing && !await Session.TryLockForUpdateAsync())
            return false;
        change();
        return true;
    }

    public Task SaveAsync() => RunConfiguredAsync(true);
    public Task DiscardAsync() => RunConfiguredAsync(false);

    // Independent business controls use the same guard without becoming
    // resolution callbacks or inheriting a pending personalization request.
    public Task RunSaveAsync(Func<RecordOperation, Task> save) => DecideAsync(true, save);
    public Task RunDiscardAsync(Func<RecordOperation, Task> discard) => DecideAsync(false, discard);

    private Task RunConfiguredAsync(bool saving, long? requestId = null)
    {
        var callback = saving ? Save : Discard;
        return callback.HasDelegate ? DecideAsync(saving, callback.InvokeAsync, requestId) : Task.CompletedTask;
    }

    private bool Matches(long? requestId) =>
        requestId == null ? !Pending : Pending && RequestId == requestId && !NavigationPending;

    private async Task<bool> RevisionChangedAsync(EditStamp stamp)
    {
        try
        {
            var actual = await _guard!.InvokeAsync<EditStamp?>("editStamp", Fields);
            return actual?.Revision != stamp.Revision;
        }
        catch (JSDisconnectedException)
        {
            Ready = false;
            return true;
        }
    }

    private async Task DecideAsync(bool saving, Func<RecordOperation, Task> callback,
        long? requestId = null)
    {
        if (_disposed || IsBusy || IsPreviewing || !Matches(requestId))
            return;
        var generation = _generation;
        var revision = _revision;
        var request = _requested;
        var stamp = _stamp;
        if (stamp != null && _revision != _requestRevision)
        {
            CloseRequest();
            StateHasChanged();
            return;
        }
        var operation = new RecordOperation();
        EntryBlocked = InputBlocked = false;
        if (!await AcquireAsync(saving ? "save" : "discard", stamp?.Revision))
        {
            if (_disposed || generation != _generation)
                return;
            // Keep a partial-number prompt available for explicit Discard.
            // A changed browser revision instead retires the obsolete prompt.
            if (stamp != null && await RevisionChangedAsync(stamp))
            {
                if (!_disposed && generation == _generation && Matches(requestId))
                    CloseRequest();
            }
            else if (!_disposed && generation == _generation && Matches(requestId))
                InputBlocked = saving;
            if (!_disposed)
                StateHasChanged();
            return;
        }
        _working = true;
        try
        {
            if (Busy || !Matches(requestId))
                return;
            StateHasChanged();
            _operation = operation;
            await callback(operation);
            if (!_disposed && generation == _generation && Matches(requestId) && operation.Accepted)
                _confirmed = (revision, request);
        }
        catch (OperationCanceledException)
        {
            // Cancellation leaves the draft and its dirty marker intact.
        }
        finally
        {
            if (!_disposed && generation == _generation)
            {
                _working = false;
                if (_confirmed == null)
                    _operation = null;
                if (_custom == null)
                    CloseRequest();
                _release = true;
                StateHasChanged();
            }
        }
    }

    private async Task<bool> VerifyBusinessResultAsync(long revision)
    {
        if (revision != _revision || !Clean || NavigationPending || Screen is not { } screen)
            return false;

        var generation = _generation;
        var lease = _lease;
        _verifying = true;
        try
        {
            await screen.WaitForPresentationAsync();
            if (_disposed || generation != _generation || lease == 0 || _lease != lease)
                return false;
            var settled = await _guard!.InvokeAsync<bool>("confirmed", Fields, lease);
            return settled && !_disposed && generation == _generation && _lease == lease &&
                revision == _revision && Clean && !NavigationPending;
        }
        catch (JSDisconnectedException)
        {
            Ready = false;
            return false;
        }
        finally
        {
            _verifying = false;
        }
    }

    protected override async Task OnAfterRenderAsync(bool firstRender)
    {
        if (firstRender)
        {
            var module = await JS.InvokeAsync<IJSObjectReference>("import",
                "./_content/Sivas.Personalization.Blazor/SivasPersonalization.razor.js");
            if (_disposed)
            {
                await module.DisposeAsync();
                return;
            }
            _guard = module;
            _reference = DotNetObjectReference.Create(this);
            await module.InvokeVoidAsync("watch", Fields, _reference);
            if (Screen is { } initial)
                await initial.WaitForPresentationAsync();
            if (_disposed)
                return;
            Ready = true;
            StateHasChanged();
        }

        // Keep the lease through the end of the application resolver.
        if (_custom != null || _verifying)
            return;

        // Callback completion may precede the parent's render. Read the updated
        // form and dirty state only after that render, retaining the original lease.
        if (_confirmed is { } decision && !_working)
        {
            _operation = null;
            _confirmed = null;
            if (await VerifyBusinessResultAsync(decision.Revision))
            {
                _committed = true;
                if (decision.Request is { Change.HasDelegate: true } change)
                {
                    await ChangeRecordAsync(change.Change);
                    return;
                }
                Session.Resume(decision.Request?.Layout);
                if (!_disposed)
                    StateHasChanged();
                return;
            }
        }

        // Startup and the completion of a previous record's save both reach this
        // point without an unlock. Consume the retry before awaiting browser interop.
        if (!_release && _waitingForReadiness && !IsBusy && !IsPreviewing && CanCheckRecord)
        {
            _waitingForReadiness = false;
            await Session.RetryDeferredAsync();
            if (!_disposed && _release)
                StateHasChanged();
            return;
        }

        if (!_release || _releasing || _working || IsPreviewing || Session.IsChecking || Screen is not { } screen)
            return;
        var lease = _lease;
        var generation = _generation;
        await screen.WaitForPresentationAsync();
        if (_disposed || !_release || _releasing || _working || IsPreviewing || lease != _lease ||
            generation != _generation || Screen != screen || !screen.ReadyForInput)
            return;
        _releasing = true;
        _release = false;
        var committed = _committed;
        _committed = false;
        try
        {
            if (lease != 0)
                await _guard!.InvokeVoidAsync("release", Fields, lease, committed);
        }
        catch (JSDisconnectedException)
        {
            Ready = false;
        }
        finally
        {
            _releasing = false;
            _lease = 0;
        }
        if (!_disposed)
        {
            if (Deferred != null)
                await Session.RetryDeferredAsync();
            StateHasChanged();
        }
    }

    public async ValueTask DisposeAsync()
    {
        _disposed = true;
        CloseRequest();
        if (_context != null)
            _context.OnFieldChanged -= Edited;
        if (_guard == null)
            return;
        try
        {
            await _guard.InvokeVoidAsync("dispose", Fields);
            await _guard.DisposeAsync();
        }
        catch (JSDisconnectedException)
        {
            // The browser also detaches listeners when the region leaves the DOM.
        }
        finally
        {
            _reference?.Dispose();
        }
    }
}
