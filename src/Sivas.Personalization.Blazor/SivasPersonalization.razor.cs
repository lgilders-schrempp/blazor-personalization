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
    [Parameter] public EventCallback<PreferencesDocument> LayoutAccepted { get; set; }
    [Parameter, EditorRequired] public RenderFragment ChildContent { get; set; } = default!;

    public string DomId(string id) => IdPrefix + id;

    private bool Busy => IsSaving?.Invoke() == true;
    internal bool InputBlocked { get; private set; }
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
    private object? _record;
    private EditContext? _context;
    private long _generation, _revision, _sequence, _lease, _incomingRevision = -1;
    private bool _disposed, _acquiring, _working, _committed, _release, _releasing;
    private bool _waitingForReadiness;
    private PreferencesDocument? _requested;
    private (long Revision, PreferencesDocument? Request)? _confirmed;
    internal long Generation => _generation;
    private bool CanCheckRecord => Ready && !_working && !Pending && !NavigationPending && Clean;
    private bool Clean => !Busy && IsDirty?.Invoke() != true && !Form.IsModified() && !Form.GetValidationMessages().Any();

    protected override void OnInitialized() => Session = new(Initial ?? Defaults, TryLockCleanAsync);

    protected override void OnParametersSet()
    {
        if (!Equals(_record, RecordKey))
        {
            if (_record != null)
            {
                _requested = null;
                _confirmed = null;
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
        if (_context != null)
            _context.OnFieldChanged -= Edited;
        _context = Form;
        _context.OnFieldChanged += Edited;
    }

    private void Edited(object? sender, FieldChangedEventArgs args) => _revision++;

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

    private async Task<bool> AcquireAsync(string mode)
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
            if (!await _guard!.InvokeAsync<bool>("tryLock", Fields, lease, mode))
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

    public async Task PreviewAsync(PreferencesDocument layout)
    {
        if (IsBusy || NavigationPending || Pending || _disposed)
            return;
        InputBlocked = false;
        var generation = _generation;
        if (!await Session.TryPreviewAsync(layout) && !_disposed && generation == _generation)
        {
            // A new prompt can target the same record and the same preferences.
            // Late clicks must still belong to the exact request that rendered them.
            RequestId++;
            _requested = layout;
        }
        if (!_disposed)
            StateHasChanged();
    }

    internal Task DecidePromptAsync(long requestId, bool saving) =>
        Pending && RequestId == requestId ? DecideAsync(saving) : Task.CompletedTask;

    internal void Stay(long requestId)
    {
        if (IsBusy || !Pending || RequestId != requestId || _disposed)
            return;
        _requested = null;
        InputBlocked = false;
        StateHasChanged();
    }

    internal async Task FinishAsync(bool save)
    {
        if (!IsPreviewing || IsBusy)
            return;
        var local = Current;
        Session.FinishPreview(save);
        _release = true;
        StateHasChanged();
        if (save && Accepted == local)
            await LayoutAccepted.InvokeAsync(local);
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

    public Task SaveAsync() => DecideAsync(true);
    public Task DiscardAsync() => DecideAsync(false);

    private async Task DecideAsync(bool saving)
    {
        var callback = saving ? Save : Discard;
        if (_disposed || IsBusy || IsPreviewing || !callback.HasDelegate)
            return;
        var generation = _generation;
        var revision = _revision;
        var request = _requested;
        var operation = new RecordOperation();
        InputBlocked = false;
        if (!await AcquireAsync(saving ? "save" : "discard"))
        {
            if (!_disposed && generation == _generation)
            {
                InputBlocked = saving;
                StateHasChanged();
            }
            return;
        }
        _working = true;
        try
        {
            await callback.InvokeAsync(operation);
            if (!_disposed && generation == _generation && operation.Accepted)
                _confirmed = (revision, request);
        }
        catch (OperationCanceledException)
        {
            // Cancellation leaves the draft and its dirty marker intact.
            return;
        }
        finally
        {
            if (!_disposed && generation == _generation)
            {
                _working = false;
                _requested = null;
                _release = true;
                StateHasChanged();
            }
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
            await module.InvokeVoidAsync("watch", Fields);
            if (Screen is { } initial)
                await initial.WaitForPresentationAsync();
            if (_disposed)
                return;
            Ready = true;
            StateHasChanged();
        }

        // Callback completion may precede the parent's render. Read the updated
        // form and dirty state only after that render, retaining the original lease.
        if (_confirmed is { } decision && !_working)
        {
            _confirmed = null;
            if (decision.Revision == _revision && Clean)
            {
                _committed = true;
                Session.Resume(decision.Request);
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
        _requested = null;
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
    }
}
