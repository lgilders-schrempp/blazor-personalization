using System.Diagnostics.CodeAnalysis;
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
    protected virtual bool IsReserved(string id) => id == "deferred" || ReservedIds?.Contains(id) == true;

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
    public abstract bool Locked { get; }
    public abstract Task PreviewAsync(PreferencesDocument layout);
    protected internal abstract Task FinishAsync(bool save);
    protected internal abstract bool SavingLayout { get; }
    protected internal virtual bool CommandsBlocked => IsBusy;
    public SivasScreen? Screen { get; internal set; }
    public bool IsPreviewing => Session.IsPreviewing;
    public PreferencesDocument Current => Session.Current;
    public PreferencesDocument Accepted => Session.Accepted;
    public PreferencesDocument? Deferred => Session.Deferred;
    protected internal PersonalizationSession Session { get; protected set; } = default!;
    public EditorReadiness Editors => Session.Editors;
    private bool _ready;
    protected internal bool Ready => _ready && !Connection.Interrupted;
    protected internal long Generation { get; protected set; }
    protected bool Disposed { get; private set; }
    protected bool Presented => Screen?.ReadyForInput == true;
    internal BrowserConnection Connection { get; private set; } = default!;
    internal ElementReference Fields { get; set; }
    private IJSObjectReference? _guard;

    protected override void OnInitialized() => Connection = new(StateHasChanged);

    protected void QueueLayout(PreferencesDocument layout) => Session.Queue(layout);

    // Every command handle expires at exit, replacement or disposal.
    protected void ReplaceCommands(bool enable)
    {
        var previous = Commands;
        Commands = null;
        previous?.View.Detach(Screen);
        if (enable) Commands = new(this);
    }

    protected void EndPreview(bool save) => Session.FinishPreview(save, applyDeferred: false);

    protected async Task ConnectAsync(string path, object? receiver = null, bool waitForEditors = true)
    {
        var module = await Connection.ImportAsync(JS, path);
        if (Disposed)
        {
            await module.DisposeAsync();
            return;
        }
        _guard = module;
        var duplicate = await ReadGuardAsync<bool?>("watch", receiver);
        if (duplicate == true) _automaticPrefix ??= $"form-{Guid.NewGuid():N}-";
        if (Screen is { } initial)
            await initial.WaitForPresentationAsync();
        if (waitForEditors)
            await Editors.WaitForAttachmentsAsync();
        if (!Disposed)
        {
            _ready = true;
            StateHasChanged();
        }
    }

    protected ValueTask<T> ReadGuardAsync<
        [DynamicallyAccessedMembers(DynamicallyAccessedMemberTypes.PublicConstructors |
            DynamicallyAccessedMemberTypes.PublicFields | DynamicallyAccessedMemberTypes.PublicProperties)] T>(
        string method, params object?[] args) =>
        Connection.InvokeAsync(() => _guard!.InvokeAsync<T>(method, [Fields, .. args]));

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
