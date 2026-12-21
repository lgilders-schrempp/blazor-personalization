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
    [Parameter] public LayoutConfigurator? Configurator { get; set; }
    private LayoutConfigurator? _attached;
    internal LayoutCommands? Commands { get; private set; }
    [Parameter] public PreferencesDocument? Initial { get; set; }
    [Parameter] public PreferencesDocument Defaults { get; set; } = PreferencesDocument.Empty;
    [Parameter, EditorRequired] public object RecordKey { get; set; } = default!;
    [Parameter, EditorRequired] public EditContext Form { get; set; } = default!;
    [Parameter] public Func<bool>? IsDirty { get; set; }
    [Parameter] public Func<bool>? IsSaving { get; set; }
    [Parameter] public bool NavigationPending { get; set; }
    [Parameter] public EventCallback<PreferencesDocument> LayoutAccepted { get; set; }
    [Parameter] public EventCallback<string> LayoutSaved { get; set; }
    [Parameter, EditorRequired] public RenderFragment ChildContent { get; set; } = default!;

    private string? _automaticPrefix;
    internal string EffectivePrefix => string.IsNullOrEmpty(IdPrefix) ? _automaticPrefix ?? "" : IdPrefix;
    public string DomId(string id) => EffectivePrefix + id;
    [Parameter] public string SaveButtonId { get; set; } = "save-record";

    // Keep ordinary IDs stable. Encode the original key after a numbered
    // prefix so an escaped field cannot shadow a second field or action.
    internal string EditorId(string id)
    {
        bool Reserved(string value) => value is "entry-prompt" or "stay" or "discard" or "deferred" ||
            value == SaveButtonId || Configurator?.ReservedIds.Contains(value) == true;

        if (!Reserved(id) && !id.StartsWith("field-", StringComparison.Ordinal))
            return DomId(id);

        var index = 0;
        string candidate;
        do candidate = $"field-{index++}-{id}"; while (Reserved(candidate));
        return DomId(candidate);
    }

    private bool Busy => IsSaving?.Invoke() == true;
    internal bool InputBlocked { get; private set; }
    internal bool EntryBlocked { get; private set; }
    internal bool SavingLayout => _pendingLayoutSave != null;
    private object? _pendingLayoutSave;
    internal bool EditorUnavailable { get; private set; }
    public bool IsPreviewing => Session.IsPreviewing;
    public bool Pending => _requested != null;
    private long RequestId { get; set; }
    public bool IsBusy => !Ready || Busy || _working || _acquiring || Session.IsChecking || _releasing || (_lease != 0 && !IsPreviewing);
    public bool Locked => IsPreviewing || _working || Busy;
    public PreferencesDocument Current => Session.Current;
    public PreferencesDocument Accepted => Session.Accepted;
    public PreferencesDocument? Deferred => Session.Deferred;
    internal PersonalizationSession Session { get; private set; } = default!;
    private bool _ready;
    internal bool Ready => _ready && !Connection.Interrupted;
    internal BrowserConnection Connection { get; private set; } = default!;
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
    private enum Transition
    {
        Preview, Departure, Rebind, Structure, Delivery, Business, Decision, SaveLayout, CancelLayout
    }

    private sealed record EntryRequest(Transition Kind, PreferencesDocument? Layout = null,
        EventCallback Change = default, string? Message = null, LayoutCommands? Editor = null);
    private EntryRequest? _requested;
    private DirtyResolution? _custom;
    private long _requestRevision;
    private EditStamp? _stamp;
    private long? _buttonRevision;
    private bool _deliveringChange;
    private sealed record EditStamp(long Revision, bool PendingInput, bool Edited);
    public bool HasPendingInput { get; private set; }
    private enum FocusReturn { None, Editor, Invalid }
    private FocusReturn _focusReturn;
    private RecordOperation? _operation;
    private (long Revision, EntryRequest? Request)? _confirmed;
    internal long Generation => _generation;
    private bool CanCheckRecord => Ready && Editors.IsReady && !_working && !Pending && !NavigationPending && Clean;
    public EditorReadiness Editors => Session.Editors;
    private bool Clean => !Busy && IsDirty?.Invoke() != true && !Form.IsModified() && !Form.GetValidationMessages().Any();

    protected override void OnInitialized()
    {
        Connection = new(StateHasChanged);
        Session = new(Initial ?? Defaults, TryLockCleanAsync, EditorsSettled)
        {
            DeliveryAllowed = CanDeliver
        };
    }

    // A child finishing its own render does not re-render the form. Wake the
    // deferred delivery path only when there is a managed veto to retry.
    private void EditorsSettled()
    {
        if (!_disposed && Deferred != null)
        {
            _waitingForReadiness = true;
            StateHasChanged();
        }
    }

    protected override void OnParametersSet()
    {
        BindReadiness();
        // Changing the UI must not replace the fieldset or abandon a business draft.
        var rebound = _context != null && _context != Form;
        var replaced = !Equals(_record, RecordKey) || (rebound && _operation?.Accepted != true);
        if (replaced || rebound)
            Session.ReplaceDraft();
        if (_attached != Configurator || replaced)
        {
            _attached = Configurator;
            WithdrawEditor();
            EntryBlocked = EditorUnavailable = false;
            Commands = Configurator == null ? null : new(this);
        }
        // A newly bound draft invalidates old decisions even if its key is unchanged.
        // An acknowledged operation can itself rebuild the form during restoration.
        if (replaced)
        {
            if (_record != null)
            {
                CloseRequest();
                _operation = null;
                EntryBlocked = EditorUnavailable = false;
                _confirmed = null;
                _pendingLayoutSave = null;
                _buttonRevision = null;
                _focusReturn = FocusReturn.None;
                NavigationDeferred = HasPendingInput = false;
                InputBlocked = false;
                _working = false;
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
        {
            if (!Editors.IsReady && Deferred != null)
                _waitingForReadiness = true;
            return false;
        }
        _release = true;
        return Clean && !NavigationPending;
    }

    private async Task<bool> AcquireAsync(string mode, long? browserRevision = null)
    {
        var discard = mode == "discard";
        if (_disposed || !Ready || _acquiring || _lease != 0 || _releasing || (!discard && !Editors.IsReady))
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
                var stamp = await Connection.InvokeAsync(() => _guard!.InvokeAsync<EditStamp?>("editStamp", Fields));
                if (stamp == null || _disposed || generation != _generation || revision != _revision || context != Form)
                    return false;
                browserRevision = stamp.Revision;
            }
            if (!await Connection.InvokeAsync(() => _guard!.InvokeAsync<bool>("tryLock", Fields, lease, mode, browserRevision)))
                return false;
            if (_disposed)
                return false;
            // A popup can start a callback after the request but before the
            // browser takes the lock, ahead of any render or FieldChanged.
            if (generation != _generation || revision != _revision || context != Form ||
                (!discard && !Editors.IsReady))
            {
                await Connection.InvokeAsync(() => _guard!.InvokeVoidAsync("release", Fields, lease, false));
                return false;
            }
            _lease = lease;
            return true;
        }
        finally
        {
            _acquiring = false;
        }
    }

    public Task PreviewAsync(PreferencesDocument layout) =>
        Commands == null ? Task.CompletedTask : RequestAsync(new(Transition.Preview, layout, Editor: Commands));

    /// <summary>Replace a clean record without unmounting this form or changing its preference scope.</summary>
    public Task<bool> TryRebindRecordAsync(Action rebind) =>
        RequestAsync(new(Transition.Rebind, Change: EventCallback.Factory.Create(this, rebind)), prompt: false);

    /// <summary>Update declarations in the same record and preference scope, including during preview.</summary>
    public Task<bool> TryUpdateStructureAsync(Action update) =>
        RequestAsync(new(Transition.Structure, Change: EventCallback.Factory.Create(this, update)), prompt: false);

    // Every entry point shares these conflict rules. Only operations on the
    // current preview may reuse its lease. A departure must settle delivery.
    private bool CanStart(Transition kind)
    {
        if (_disposed || IsBusy) return false;
        return kind switch
        {
            Transition.CancelLayout => IsPreviewing,
            Transition.SaveLayout => IsPreviewing && !SavingLayout,
            Transition.Decision => !IsPreviewing && Pending && !NavigationPending,
            Transition.Business => !IsPreviewing && !Pending,
            Transition.Preview or Transition.Structure => !Pending && !NavigationPending && !SavingLayout,
            Transition.Departure or Transition.Rebind or Transition.Delivery =>
                !IsPreviewing && !Pending && !NavigationPending && !SavingLayout,
            _ => false
        };
    }

    private async Task<bool> RequestAsync(EntryRequest request, bool prompt = true)
    {
        if (!CanStart(request.Kind)) return false;
        NavigationDeferred = EntryBlocked = EditorUnavailable = InputBlocked = false;
        var generation = _generation;
        var ready = request.Kind switch
        {
            Transition.Preview => await Session.TryPreviewAsync(request.Layout!),
            Transition.Structure when IsPreviewing => true,
            _ => await Session.TryLockForUpdateAsync()
        };
        if (_disposed || generation != _generation)
            return false;
        if (request.Layout != null && request.Editor != Commands)
        {
            if (ready)
                Session.FinishPreview(false, applyDeferred: false);
            StateHasChanged();
            return false;
        }
        if (ready && request.Change.HasDelegate)
            return await ExecuteChangeAsync(request);
        if (!ready && prompt && !Busy && !NavigationPending)
        {
            RequestId++;
            _requested = request;
            await BeginDecisionAsync(RequestId);
        }
        if (!_disposed)
            StateHasChanged();
        return ready;
    }

    // Only departure can destroy this preference scope. Rebinding retains the
    // queue until the application offers a safe point for the replacement record.
    private async Task<bool> ExecuteChangeAsync(EntryRequest request)
    {
        if (request.Kind == Transition.Departure && !PrepareDeparture())
        {
            StateHasChanged();
            return false;
        }
        var generation = _generation;
        _working = true;
        try
        {
            StateHasChanged();
            await request.Change.InvokeAsync();
            return true;
        }
        catch (OperationCanceledException)
        {
            // Keep the original record and any already confirmed business outcome.
            return false;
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
        var stamp = await Connection.InvokeAsync(() => _guard!.InvokeAsync<EditStamp?>("editStamp", Fields, requestId));
        if (_disposed || RequestId != requestId || !Pending)
            return;
        if (stamp == null || Busy || NavigationPending)
        {
            CloseRequest();
            return;
        }
        // Setup and asynchronous callbacks can veto a lock without editing
        // anything. A business decision requires evidence of an actual edit.
        if (Clean && !stamp.Edited)
        {
            EditorUnavailable = true;
            CloseRequest();
            return;
        }
        _stamp = stamp;
        await ResolveEditsAsync(requestId);
    }

    private void CloseRequest(bool withdrawn = true)
    {
        var custom = _custom;
        _custom = null;
        _deliveringChange = false;
        _stamp = null;
        Prompt = null;
        _requested = null;
        custom?.Close(withdrawn);
    }

    internal async Task FinishAsync(bool save)
    {
        if (Commands == null || !CanStart(save ? Transition.SaveLayout : Transition.CancelLayout))
            return;
        var local = Current;
        // Export the authorized local snapshot before a deferred delivery can replace it.
        string? json = null;
        if (save && LayoutSaved.HasDelegate)
        {
            if (Screen is not { } screen)
                return;
            if (!screen.ReadyForInput)
            {
                // A structural refresh withdraws the export. Wait for the latest
                // declaration, unless Cancel or a replacement supersedes this Save.
                var pending = _pendingLayoutSave = new object();
                StateHasChanged();
                await screen.WaitForPresentationAsync();
                if (_disposed || _pendingLayoutSave != pending)
                    return;
                _pendingLayoutSave = null;
                if (!CanStart(Transition.SaveLayout) || Screen != screen || Current != local)
                    return;
            }
            if (!screen.ReadyForInput || (json = screen.ExportJson()) == null)
                return;
        }
        _pendingLayoutSave = null;
        Session.FinishPreview(save, applyDeferred: CanCheckRecord);
        // Ending a preview retires every captured toolbar command. Never let a
        // delayed Save, Reset or Cancel from this cycle operate on the next one.
        Commands = new(this);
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
        // During preview the accepted document is the entry snapshot, not
        // necessarily the one that will be current when this revision applies.
        if (!IsPreviewing && !Pending && !_acquiring && Deferred == null && (layout == Accepted ||
            layout.SourceJson == Accepted.SourceJson && layout.Components.SequenceEqual(Accepted.Components) &&
            layout.Diagnostics.SequenceEqual(Accepted.Diagnostics)))
            return;
        Session.Queue(layout);
        await RetryDeliveryAsync();
        if (!_disposed)
            StateHasChanged();
    }

    // Independent business controls use the same guard without becoming
    // resolution callbacks or inheriting a pending personalization request.
    public Task RunSaveAsync(Func<RecordOperation, Task> save) => DecideAsync(true, save);
    public Task RunDiscardAsync(Func<RecordOperation, Task> discard) => DecideAsync(false, discard);

    private bool Matches(long? requestId) =>
        requestId == null ? !Pending : Pending && RequestId == requestId && !NavigationPending;

    private async Task<bool> RevisionChangedAsync(EditStamp stamp)
    {
        var actual = await Connection.InvokeAsync(() => _guard!.InvokeAsync<EditStamp?>("editStamp", Fields));
        return actual?.Revision != stamp.Revision;
    }

    private async Task DecideAsync(bool saving, Func<RecordOperation, Task> callback,
        long? requestId = null)
    {
        if (!CanStart(requestId == null ? Transition.Business : Transition.Decision) || !Matches(requestId))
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
        EntryBlocked = EditorUnavailable = InputBlocked = false;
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
                {
                    _operation = null;
                    if (saving && requestId != null) _focusReturn = FocusReturn.Invalid;
                }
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
            // Discard can mount fresh inputs. Confirm the new draft only after
            // the browser has seen their attachment outcomes.
            await Editors.WaitForAttachmentsAsync();
            if (_disposed || generation != _generation || lease == 0 || _lease != lease || !Editors.IsReady)
                return false;
            var settled = await Connection.InvokeAsync(() => _guard!.InvokeAsync<bool>("confirmed", Fields, lease));
            return settled && !_disposed && generation == _generation && _lease == lease &&
                revision == _revision && Editors.IsReady && Clean && !NavigationPending;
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
            var module = await Connection.ImportAsync(JS,
                "./_content/Sivas.Personalization.Blazor/SivasPersonalization.razor.js");
            if (_disposed)
            {
                await module.DisposeAsync();
                return;
            }
            _guard = module;
            _reference = DotNetObjectReference.Create(this);
            var duplicate = await Connection.InvokeAsync(() =>
                module.InvokeAsync<bool?>("watch", Fields, _reference));
            if (duplicate == true) _automaticPrefix ??= $"form-{Guid.NewGuid():N}-";
            if (Screen is { } initial)
                await initial.WaitForPresentationAsync();
            if (_disposed)
                return;
            _ready = true;
            StateHasChanged();
        }

        // Keep the lease through the end of the application resolver.
        if (_custom != null || _verifying)
            return;

        if (await ResumeConfirmedAsync()) return;
        await ReleaseAfterPresentationAsync();
        if (_focusReturn != FocusReturn.None && !_disposed && !IsBusy && !Pending && !IsPreviewing)
        {
            var invalid = _focusReturn == FocusReturn.Invalid;
            _focusReturn = FocusReturn.None;
            await Connection.InvokeAsync(() => _guard!.InvokeVoidAsync("restoreFocus", Fields, invalid));
        }
    }

    private async Task<bool> ResumeConfirmedAsync()
    {
        // Callback completion may precede the parent's render. Read the updated
        // form and dirty state only after that render, retaining the original lease.
        if (_confirmed is { } decision && !_working)
        {
            _operation = null;
            _confirmed = null;
            if (await VerifyBusinessResultAsync(decision.Revision))
            {
                _committed = true;
                HasPendingInput = false;
                var request = decision.Request;
                if (request is { Change.HasDelegate: true })
                    await ExecuteChangeAsync(request);
                else if (!_disposed)
                {
                    Session.Resume(request?.Editor == Commands ? request?.Layout : null);
                    StateHasChanged();
                }
                return true;
            }
        }
        return false;
    }

    private async Task ReleaseAfterPresentationAsync()
    {
        // Startup and the completion of a previous record's save both reach this
        // point without an unlock. Consume the retry before awaiting browser interop.
        if (!_release && _waitingForReadiness && CanStart(Transition.Delivery) && CanCheckRecord)
        {
            _waitingForReadiness = false;
            await RetryDeliveryAsync();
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
                await Connection.InvokeAsync(() => _guard!.InvokeVoidAsync("release", Fields, lease, committed));
        }
        finally
        {
            _releasing = false;
            _lease = 0;
            ReleaseReservation();
        }
        if (!_disposed)
        {
            if (Deferred != null)
                await RetryDeliveryAsync();
            StateHasChanged();
        }
    }

    // Changed and cancellation handlers may call back into the old editor
    // synchronously. Retire its commands and pending write before notifying either.
    private void WithdrawEditor()
    {
        var previous = Commands;
        Commands = null;
        _pendingLayoutSave = null;
        if (previous != null && IsPreviewing)
        {
            // Retry external delivery through the clean-record guard after release.
            Session.FinishPreview(false, applyDeferred: false);
            _release = true;
        }
        // An operation already running can still confirm its business outcome.
        if (_disposed || (!_working && _requested?.Layout != null))
            CloseRequest();
        previous?.View.Detach(Screen);
    }

    public async ValueTask DisposeAsync()
    {
        _disposed = true;
        Connection.Dispose();
        if (_readiness != null)
            _readiness.Ready -= EditorsSettled;
        ReleaseReservation();
        WithdrawEditor();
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
