using Microsoft.AspNetCore.Components;
using Microsoft.AspNetCore.Components.Forms;
using Sivas.Personalization.Core;
using PreferencesDocument = Sivas.Personalization.Core.Personalization;

namespace Sivas.Personalization.Blazor;

// One mounted preference scope. Only layout operations enter the coordinator.
public partial class SivasForm
{
    [Parameter, EditorRequired] public EditContext EditContext { get; set; } = default!;
    [Parameter] public ILayoutReadiness? LayoutReadiness { get; set; }
    [Parameter] public EventCallback<PreferencesDocument> OnPreviewRefused { get; set; }
    [Parameter] public EventCallback<string> OnLayoutChanged { get; set; }
    [Parameter] public EventCallback<EditContext> OnSubmit { get; set; }
    [Parameter] public EventCallback<EditContext> OnValidSubmit { get; set; }
    [Parameter] public EventCallback<EditContext> OnInvalidSubmit { get; set; }
    [Parameter] public bool NoValidate { get; set; }
    [Parameter] public string? Label { get; set; }

    // Optional application content stays outside the locked business fields.
    [Parameter] public RenderFragment? Header { get; set; }
    [Parameter] public RenderFragment? Actions { get; set; }
    [Parameter] public RenderFragment? Presets { get; set; }
    [Parameter] public RenderFragment? Feedback { get; set; }
    [Parameter] public RenderFragment? Sidebar { get; set; }
    [Parameter] public Func<PreferencesDocument, string>? LayoutName { get; set; }
    [Parameter] public EventCallback<ResolutionResult> OnResolved { get; set; }
    [Parameter] public EventCallback<string?> OnExportChanged { get; set; }

    private enum Transition { Preview, Delivery, Structure }
    private ILayoutReadiness? _policy;
    private LayoutConfigurator? _editor;
    private EditContext? _context;
    private IDisposable? _grant;
    private object? _save;
    private long _sequence, _lease;
    private bool _running, _releasing, _declined, _unavailable;
    public override bool IsBusy => !Ready || _running || _releasing || (_lease != 0 && !IsPreviewing);
    public override bool Locked => _lease != 0;
    protected internal override bool SavingLayout => _save != null;

    protected override void OnInitialized()
    {
        base.OnInitialized();
        Session = new(Initial ?? Defaults, AcquireAsync, RetryDelivery);
    }

    protected override void OnParametersSet()
    {
        if (_context == EditContext && _editor == Configurator && ReferenceEquals(_policy, LayoutReadiness))
            return;

        // A replaced scope invalidates requests and toolbar handles before any await.
        Generation++;
        if (_context != EditContext) Session.ReplaceDraft();
        _context = EditContext;
        _editor = Configurator;
        if (_policy != null) _policy.Ready -= RetryDelivery;
        _policy = LayoutReadiness;
        if (_policy != null) _policy.Ready += RetryDelivery;
        _save = null;
        _unavailable = false;
        if (IsPreviewing) EndPreview(false);
        ReplaceCommands(_editor != null);
        _retry = Deferred != null;
    }

    // Arbitrary child content can explicitly join the same callback tracking as adapters.
    public async Task RunEditorChangeAsync(Func<Task> change)
    {
        if (Disposed || Locked) return;
        using var pending = Editors.BeginChange();
        await change();
    }

    public override Task PreviewAsync(PreferencesDocument layout) =>
        Commands == null ? Task.CompletedTask : RequestAsync(Transition.Preview, layout);

    public Task<bool> TryUpdateStructureAsync(Action update) =>
        RequestAsync(Transition.Structure, update: update);

    private async Task<bool> RequestAsync(Transition kind, PreferencesDocument? layout = null, Action? update = null)
    {
        if (Disposed || IsBusy || SavingLayout || (kind == Transition.Delivery && IsPreviewing))
        {
            if (!Disposed && !Ready && kind != Transition.Delivery)
            {
                _unavailable = true;
                StateHasChanged();
            }
            return false;
        }

        var generation = Generation;
        _running = true;
        _declined = _unavailable = false;
        try
        {
            var applied = kind switch
            {
                Transition.Preview => await Session.TryPreviewAsync(layout!),
                Transition.Delivery => await Session.TryLockForUpdateAsync(),
                _ => IsPreviewing || await AcquireAsync()
            };
            if (Disposed || generation != Generation) return false;
            if (applied)
                update?.Invoke();
            else if (kind == Transition.Preview && _declined && OnPreviewRefused.HasDelegate)
                await OnPreviewRefused.InvokeAsync(layout!);
            else if (kind != Transition.Delivery)
                _unavailable = true;
            return applied;
        }
        finally
        {
            _running = false;
            if (!Disposed) StateHasChanged();
        }
    }

    // One reservation covers the entire preview, including Reset and structure edits.
    private async Task<bool> AcquireAsync()
    {
        if (!Ready || !Editors.IsReady || _lease != 0 || Disposed) return false;
        var generation = Generation;
        var policy = _policy;
        _grant = policy?.TryReserve();
        if (policy != null && _grant == null)
        {
            _declined = true;
            return false;
        }
        var lease = ++_sequence;
        try
        {
            if (Disposed || Generation != generation) return false;
            var acquired = await ReadGuardAsync<int>("tryLock", lease);
            if (acquired != 1)
            {
                _declined = acquired == 2;
                return false;
            }
            if (Disposed) return false;
            _lease = lease;
            // A callback or a replacement can arrive before the browser reply.
            return Generation == generation && Editors.IsReady && Ready;
        }
        finally
        {
            if (_lease == 0) ReleaseGrant();
        }
    }

    private void ReleaseGrant()
    {
        var handle = _grant;
        _grant = null;
        handle?.Dispose();
    }

    protected internal override async Task FinishAsync(bool save)
    {
        if (!IsPreviewing || IsBusy || (save && SavingLayout)) return;
        string? json = null;
        if (save && OnLayoutChanged.HasDelegate)
        {
            if (Screen is not { } screen) return;
            var pending = _save = new object();
            var layout = Current;
            if (!Presented)
            {
                StateHasChanged();
                await screen.WaitForPresentationAsync();
            }
            if (_save != pending || Disposed) return;
            _save = null;
            if (!Presented || Screen != screen || Current != layout || (json = screen.ExportJson()) == null)
                return;
        }

        _save = null;
        EndPreview(save);
        ReplaceCommands(_editor != null);
        StateHasChanged();
        if (json != null) await OnLayoutChanged.InvokeAsync(json);
    }

    public override async ValueTask DisposeAsync()
    {
        if (_policy != null) _policy.Ready -= RetryDelivery;
        _save = null;
        if (IsPreviewing) EndPreview(false);
        try { await base.DisposeAsync(); }
        finally { ReleaseGrant(); }
    }
}
