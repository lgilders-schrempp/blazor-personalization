using Microsoft.AspNetCore.Components;
using Microsoft.AspNetCore.Components.Forms;
using Microsoft.JSInterop;
using PreferencesDocument = Sivas.Personalization.Core.Personalization;

using Sivas.Personalization.Blazor;
namespace MvpFixtures;

// Compatibility policy for the numbered hosts. The old prompts, business
// acknowledgements and departure rules stay out of distributed assemblies.
public partial class DocumentHost : SivasPersonalization
{
    private LayoutConfigurator? _attached;
    [Parameter, EditorRequired] public object RecordKey { get; set; } = default!;
    [Parameter, EditorRequired] public EditContext Form { get; set; } = default!;
    [Parameter] public Func<bool>? IsDirty { get; set; }
    [Parameter] public Func<bool>? IsSaving { get; set; }
    [Parameter] public bool NavigationPending { get; set; }
    [Parameter] public EventCallback<PreferencesDocument> LayoutAccepted { get; set; }
    [Parameter] public EventCallback<string> LayoutSaved { get; set; }
    [Parameter] public string SaveButtonId { get; set; } = "save-record";
    protected override bool IsReserved(string id) =>
        id is "entry-prompt" or "stay" or "discard" || id == SaveButtonId || base.IsReserved(id);
    protected override bool CommandsBlocked => IsBusy || Pending || NavigationPending;
    internal bool HasEditor => Commands != null;
    private bool Busy => IsSaving?.Invoke() == true;
    internal bool InputBlocked { get; private set; }
    internal bool EntryBlocked { get; private set; }
    protected override bool SavingLayout => _pendingLayoutSave != null;
    private object? _pendingLayoutSave;
    internal bool EditorUnavailable { get; private set; }
    public bool Pending => _decision != null;
    public override bool IsBusy => !Ready || Busy || _working || _acquiring || Session.IsChecking || _releasing || (_lease != 0 && !IsPreviewing);
    public override bool Locked => IsPreviewing || _working || Busy;
    private DotNetObjectReference<DocumentHost>? _reference;
    private object? _record;
    private EditContext? _context;
    private long _revision, _sequence, _lease, _incomingRevision = -1;
    private bool _disposed, _acquiring, _working, _committed, _release, _releasing;
    private bool _waitingForReadiness, _verifying;
    // Record changes share prompt identity and validation with layout entry.
    private enum Transition
    {
        Preview, Departure, Rebind, Structure, Delivery, Business, Decision, SaveLayout, CancelLayout
    }

    private sealed record EntryRequest(Transition Kind, PreferencesDocument? Layout = null,
        EventCallback Change = default, string? Message = null, LayoutCommands? Editor = null);
    // A decision owns its edit baseline and optional UI. Retiring it invalidates every
    // captured action together. Only the browser needs the numeric request identity.
    private sealed class PendingDecision(EntryRequest request, long id, long revision)
    {
        public EntryRequest Request { get; } = request;
        public long Id { get; } = id;
        public long Revision { get; set; } = revision;
        public bool DeliveringChange { get; set; }
        public EditStamp? Stamp { get; set; }
        public DirtyPrompt? Prompt { get; set; }
        public DirtyResolution? Custom { get; set; }
    }

    private PendingDecision? _decision;
    private long _decisionSequence;
    private long? _buttonRevision;
    private sealed record EditStamp(long Revision, bool PendingInput, bool Edited);
    public bool HasPendingInput { get; private set; }
    private enum FocusReturn { None, Editor, Invalid }
    private FocusReturn _focusReturn;
    private RecordOperation? _operation;
    private (long Revision, EntryRequest? Request)? _confirmed;
    private bool CanCheckRecord => Ready && Editors.IsReady && !_working && !Pending && !NavigationPending && Clean;
    private bool Clean => !Busy && IsDirty?.Invoke() != true && !Form.IsModified() && !Form.GetValidationMessages().Any();

    protected override void OnInitialized()
    {
        base.OnInitialized();
        Session = new(Initial ?? Defaults, TryLockCleanAsync, EditorsSettled);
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
            ReplaceCommands(Configurator != null);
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
            Generation++;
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
        if (_disposed || _decision is not { } pending || requestId != pending.Id)
            return;
        if (starting)
            pending.DeliveringChange = pending.Revision == _revision;
        else
        {
            if (pending.DeliveringChange && _revision == pending.Revision + 1)
                pending.Revision = _revision;
            pending.DeliveringChange = false;
        }
    }

    private async Task<bool> TryLockCleanAsync()
    {
        // A managed veto can end without a browser lease ever being acquired.
        // A browser veto, in contrast, must not trigger another check on every render.
        if (_lease != 0 && _committed) return true;
        var ready = CanCheckRecord;
        _waitingForReadiness = !ready && Deferred != null;
        if (!ready || !await AcquireAsync("clean"))
        {
            if (!Editors.IsReady && Deferred != null)
                _waitingForReadiness = true;
            return false;
        }
        _release = true;
        return Clean && !NavigationPending && (_reservation == null || CanDeliver());
    }

    private async Task<bool> AcquireAsync(string mode, long? browserRevision = null)
    {
        var discard = mode == "discard";
        if (_disposed || !Ready || _acquiring || _lease != 0 || _releasing || (!discard && !Editors.IsReady))
            return false;
        var lease = ++_sequence;
        var generation = Generation;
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
                var stamp = await ReadGuardAsync<EditStamp?>("editStamp");
                if (stamp == null || _disposed || generation != Generation || revision != _revision || context != Form)
                    return false;
                browserRevision = stamp.Revision;
            }
            if (!await ReadGuardAsync<bool>("tryLock", lease, mode, browserRevision))
                return false;
            if (_disposed)
                return false;
            // A popup can start a callback after the request but before the
            // browser takes the lock, ahead of any render or FieldChanged.
            if (generation != Generation || revision != _revision || context != Form ||
                (!discard && !Editors.IsReady))
            {
                await InvokeGuardAsync("release", lease, false);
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

    public override Task PreviewAsync(PreferencesDocument layout) =>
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
        if (!CanStart(request.Kind))
        {
            // The form module can still be loading when a host action requests departure.
            // No browser stamp is available yet. Refuse once, without queuing a decision.
            if (prompt && !_disposed && !Ready && !Pending && !IsPreviewing && !Busy && !NavigationPending)
            {
                EditorUnavailable = true;
                StateHasChanged();
            }
            return false;
        }
        NavigationDeferred = EntryBlocked = EditorUnavailable = InputBlocked = false;
        var generation = Generation;
        var ready = request.Kind switch
        {
            Transition.Preview => await Session.TryPreviewAsync(request.Layout!),
            Transition.Structure when IsPreviewing => true,
            _ when _readiness == null => await Session.TryLockForUpdateAsync(),
            _ => Editors.IsReady && await TryLockCleanAsync() && Editors.IsReady
        };
        if (_disposed || generation != Generation)
            return false;
        if (request.Layout != null && request.Editor != Commands)
        {
            if (ready)
                EndPreview(false);
            StateHasChanged();
            return false;
        }
        if (ready && request.Change.HasDelegate)
            return await ExecuteChangeAsync(request);
        if (!ready && prompt && !Busy && !NavigationPending)
        {
            _decision = new(request, ++_decisionSequence, _revision);
            await BeginDecisionAsync(_decision);
        }
        if (!_disposed)
            StateHasChanged();
        return ready;
    }

    // Only departure can destroy this preference scope. Rebinding retains the
    // queue until the application offers a safe point for the replacement record.
    private async Task<bool> ExecuteChangeAsync(EntryRequest request)
    {
        if (request.Kind == Transition.Departure && !await PrepareDepartureAsync())
        {
            StateHasChanged();
            return false;
        }
        var generation = Generation;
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
            if (!_disposed && generation == Generation)
            {
                _working = false;
                StateHasChanged();
            }
        }
    }

    // Stamp both prompt types before displaying them. A later edit invalidates
    // even an otherwise valid choice on the same record and layout.
    private async Task BeginDecisionAsync(PendingDecision pending)
    {
        var stamp = await ReadGuardAsync<EditStamp?>("editStamp", pending.Id);
        if (_disposed || _decision != pending)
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
        pending.Stamp = stamp;
        await ResolveEditsAsync(pending);
    }

    private void CloseRequest(bool withdrawn = true)
    {
        var pending = _decision;
        _decision = null;
        pending?.Custom?.Close(withdrawn);
    }

    protected override async Task FinishAsync(bool save)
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
            if (!Presented)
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
            if (!Presented || (json = screen.ExportJson()) == null)
                return;
        }
        _pendingLayoutSave = null;
        if (CanCheckRecord && _readiness == null)
            Session.FinishPreview(save);
        else
            EndPreview(save);
        // Ending a preview retires every captured toolbar command. Never let a
        // delayed Save, Reset or Cancel from this cycle operate on the next one.
        ReplaceCommands(true);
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
        QueueLayout(layout);
        await RetryDeliveryAsync();
        if (!_disposed)
            StateHasChanged();
    }

    // Independent business controls use the same guard without becoming
    // resolution callbacks or inheriting a pending personalization request.
    public Task RunSaveAsync(Func<RecordOperation, Task> save) => DecideAsync(true, save);
    public Task RunDiscardAsync(Func<RecordOperation, Task> discard) => DecideAsync(false, discard);

    private bool Matches(PendingDecision? pending) =>
        _decision == pending && (pending == null || !NavigationPending);

    private async Task<bool> RevisionChangedAsync(EditStamp stamp)
    {
        var actual = await ReadGuardAsync<EditStamp?>("editStamp");
        return actual?.Revision != stamp.Revision;
    }

    private async Task DecideAsync(bool saving, Func<RecordOperation, Task> callback,
        PendingDecision? pending = null)
    {
        if (!CanStart(pending == null ? Transition.Business : Transition.Decision) || !Matches(pending))
            return;
        var generation = Generation;
        var revision = _revision;
        var stamp = pending?.Stamp;
        if (pending != null && _revision != pending.Revision)
        {
            CloseRequest();
            StateHasChanged();
            return;
        }
        var operation = new RecordOperation();
        EntryBlocked = EditorUnavailable = InputBlocked = false;
        if (!await AcquireAsync(saving ? "save" : "discard", stamp?.Revision))
        {
            if (_disposed || generation != Generation)
                return;
            // Keep a partial-number prompt available for explicit Discard.
            // A changed browser revision instead retires the obsolete prompt.
            if (stamp != null && await RevisionChangedAsync(stamp))
            {
                if (!_disposed && generation == Generation && Matches(pending))
                    CloseRequest();
            }
            else if (!_disposed && generation == Generation && Matches(pending))
                InputBlocked = saving;
            if (!_disposed)
                StateHasChanged();
            return;
        }
        _working = true;
        try
        {
            if (Busy || !Matches(pending))
                return;
            StateHasChanged();
            _operation = operation;
            await callback(operation);
            if (!_disposed && generation == Generation && Matches(pending) && operation.Accepted)
                _confirmed = (revision, pending?.Request);
        }
        catch (OperationCanceledException)
        {
            // Cancellation leaves the draft and its dirty marker intact.
        }
        finally
        {
            if (!_disposed && generation == Generation)
            {
                _working = false;
                if (_confirmed == null)
                {
                    _operation = null;
                    if (saving && pending != null) _focusReturn = FocusReturn.Invalid;
                }
                if (_decision?.Custom == null)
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

        var generation = Generation;
        var lease = _lease;
        _verifying = true;
        try
        {
            await screen.WaitForPresentationAsync();
            // Discard can mount fresh inputs. Confirm the new draft only after
            // the browser has seen their attachment outcomes.
            await Editors.WaitForAttachmentsAsync();
            if (_disposed || generation != Generation || lease == 0 || _lease != lease || !Editors.IsReady)
                return false;
            var settled = await ReadGuardAsync<bool>("confirmed", lease);
            return settled && !_disposed && generation == Generation && _lease == lease &&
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
            _reference = DotNetObjectReference.Create(this);
            await ConnectAsync("./mvp01/documentGuard.js", _reference, waitForEditors: false);
            if (_disposed) return;
        }

        // Keep the lease through the end of the application resolver.
        if (_decision?.Custom != null || _verifying)
            return;

        if (await ResumeConfirmedAsync()) return;
        await ReleaseAfterPresentationAsync();
        if (_focusReturn != FocusReturn.None && !_disposed && !IsBusy && !Pending && !IsPreviewing)
        {
            var invalid = _focusReturn == FocusReturn.Invalid;
            _focusReturn = FocusReturn.None;
            await InvokeGuardAsync("restoreFocus", invalid);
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
                    if (request?.Editor == Commands && request?.Layout is { } preview)
                    await Session.TryPreviewAsync(preview);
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
        var generation = Generation;
        await screen.WaitForPresentationAsync();
        if (_disposed || !_release || _releasing || _working || IsPreviewing || lease != _lease ||
            generation != Generation || Screen != screen || !Presented)
            return;
        _releasing = true;
        _release = false;
        var committed = _committed;
        _committed = false;
        try
        {
            if (lease != 0)
                await InvokeGuardAsync("release", lease, committed);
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
        ReplaceCommands(false);
        _pendingLayoutSave = null;
        if (previous != null && IsPreviewing)
        {
            // Retry external delivery through the clean-record guard after release.
            EndPreview(false);
            _release = true;
        }
        // An operation already running can still confirm its business outcome.
        if (_disposed || (!_working && _decision?.Request.Layout != null))
            CloseRequest();
    }

    public override async ValueTask DisposeAsync()
    {
        _disposed = true;
        if (_readiness != null)
            _readiness.Ready -= EditorsSettled;
        ReleaseReservation();
        WithdrawEditor();
        if (_context != null)
            _context.OnFieldChanged -= Edited;
        try { await base.DisposeAsync(); }
        finally { _reference?.Dispose(); }
    }
}
