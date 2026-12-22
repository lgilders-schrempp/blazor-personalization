using Microsoft.AspNetCore.Components;
using Microsoft.JSInterop;
using PreferencesDocument = Sivas.Personalization.Core.Personalization;

namespace Sivas.Personalization.Blazor;

// Form-local browser protection and editor lifetime shared by layout hosts.
// A host supplies its transition policy. The region and commands never own a record.
public abstract partial class SivasPersonalization : IAsyncDisposable
{
    [Inject] private IJSRuntime JS { get; set; } = default!;
    // Scope browser IDs to this mounted instance without changing saved layout keys.
    [Parameter] public string IdPrefix { get; set; } = "";
    [Parameter] public LayoutConfigurator? Configurator { get; set; }
    protected internal LayoutCommands? Commands { get; private set; }
    [Parameter] public PreferencesDocument? Initial { get; set; }
    [Parameter] public PreferencesDocument Defaults { get; set; } = PreferencesDocument.Empty;
    [Parameter, EditorRequired] public RenderFragment ChildContent { get; set; } = default!;

    private string? _automaticPrefix;
    internal string EffectivePrefix => string.IsNullOrEmpty(IdPrefix) ? _automaticPrefix ?? "" : IdPrefix;
    public string DomId(string id) => EffectivePrefix + id;
    [Parameter] public IReadOnlySet<string>? ReservedIds { get; set; }
    protected virtual bool IsReserved(string id) => ReservedIds?.Contains(id) == true;

    // Keep ordinary IDs stable. Encode the original key after a numbered
    // prefix so an escaped field cannot shadow a second field or action.
    internal string EditorId(string id)
    {
        bool Reserved(string value) => IsReserved(value) || Configurator?.ReservedIds.Contains(value) == true;

        if (!Reserved(id) && !id.StartsWith("field-", StringComparison.Ordinal))
            return DomId(id);

        var index = 0;
        string candidate;
        do candidate = $"field-{index++}-{id}"; while (Reserved(candidate));
        return DomId(candidate);
    }

    public abstract bool IsBusy { get; }
    public abstract bool IsPersonalizing { get; }
    public abstract Task PreviewAsync(PreferencesDocument layout);
    protected internal abstract Task FinishAsync(bool save);
    protected internal abstract bool SavingLayout { get; }
    protected internal virtual bool CommandsBlocked => IsBusy;
    public SivasScreen? Screen { get; internal set; }
    public bool IsPreviewing => Session.IsPreviewing;
    public PreferencesDocument Current => Session.Current;
    public PreferencesDocument Accepted => Session.Accepted;
    protected internal PersonalizationSession Session { get; protected set; } = default!;
    private bool _ready;
    protected internal bool Ready => _ready && !Connection.Interrupted;
    protected internal long Generation { get; protected set; }
    protected bool Disposed { get; private set; }
    protected bool Presented => Screen?.ReadyForInput == true;
    internal BrowserConnection Connection { get; private set; } = default!;
    internal ElementReference Fields { get; set; }
    private IJSObjectReference? _guard;
    private string _previewPath = default!;

    protected override void OnInitialized() => Connection = new(StateHasChanged);

    // Every command handle expires at exit, replacement or disposal.
    protected void ReplaceCommands(bool enable)
    {
        var previous = Commands;
        Commands = null;
        previous?.View.Detach(Screen);
        if (enable) Commands = new(this);
    }

    protected void EndPreview(bool save) => Session.FinishPreview(save);

    protected async Task ConnectAsync(string path)
    {
        _previewPath = path;
        if (string.IsNullOrEmpty(IdPrefix))
        {
            // Automatic IDs are independent of whether the form ever enables layout editing.
            await using var ids = await Connection.ImportAsync(JS,
                "./_content/Sivas.Personalization.Blazor/SivasBusinessRegion.razor.js");
            if (Disposed) return;
            if (await Connection.InvokeAsync(() => ids.InvokeAsync<bool>("needsPrefix", Fields)))
                _automaticPrefix ??= $"form-{Guid.NewGuid():N}-";
        }
        if (Screen is { } initial)
            await initial.WaitForPresentationAsync();
        if (!Disposed)
        {
            _ready = true;
            StateHasChanged();
        }
    }

    // A lost acquisition reply is ambiguous. Clean up the same lease without
    // trying entry again after the application may have withdrawn permission.
    protected async ValueTask<int> TryIsolateAsync(long lease)
    {
        var generation = Generation;
        if (_guard == null)
        {
            // A failed preview import leaves the ordinary form usable. Retry only on fresh entry.
            IJSObjectReference module;
            try { module = await JS.InvokeAsync<IJSObjectReference>("import", _previewPath); }
            catch (Exception error) when (error is JSException or JSDisconnectedException or OperationCanceledException)
            {
                _previewPath = $"{_previewPath.Split('?')[0]}?retry={Guid.NewGuid():N}";
                return 0;
            }
            if (Disposed)
            {
                await module.DisposeAsync();
                return 0;
            }
            _guard = module;
            if (generation != Generation) return 0;
        }

        try { return await _guard.InvokeAsync<int>("tryLock", Fields, lease, generation); }
        catch (Exception error) when (error is JSException or JSDisconnectedException or OperationCanceledException)
        {
            if (!Disposed) await InvokeGuardAsync("release", lease);
            return 0;
        }
    }

    protected ValueTask<bool> InvokeGuardAsync(string method, params object?[] args) =>
        Connection.InvokeAsync(() => _guard!.InvokeVoidAsync(method, [Fields, .. args]));

    public virtual async ValueTask DisposeAsync()
    {
        Disposed = true;
        _ready = false;
        Connection.Dispose();
        ReplaceCommands(false);
        if (_guard == null) return;
        try
        {
            await _guard.InvokeVoidAsync("dispose", Fields);
            await _guard.DisposeAsync();
        }
        catch (JSDisconnectedException)
        {
            // Detached regions also clean up in the browser.
        }
    }
}
