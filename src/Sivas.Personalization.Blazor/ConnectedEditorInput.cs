using Microsoft.AspNetCore.Components;
using Microsoft.JSInterop;

namespace Sivas.Personalization.Blazor;

// Optional base for a rendered input that must attach a browser guard.
// Its lifetime follows the outlet, even if the declaration survives a move.
public abstract class ConnectedEditorInput : ComponentBase, IAsyncDisposable
{
    [Inject] private IJSRuntime JS { get; set; } = default!;
    [CascadingParameter(Name = "BusinessRegion")] private SivasPersonalization? Owner { get; set; }
    [CascadingParameter] private EditorReadiness? Editors { get; set; }

    protected abstract string ModulePath { get; }
    protected ElementReference Host { get; set; }
    protected bool Unsettled => !_ready || _pending != 0;
    protected bool Failed => _failed;

    private readonly CancellationTokenSource _lifetime = new();
    private IJSObjectReference? _connection;
    private IDisposable? _attachment;
    private bool _ready, _disposed, _failed;
    private int _pending;

    protected sealed override void OnInitialized() => _attachment = Editors?.BeginAttachment();

    protected EventCallback<T> Track<T>(EventCallback<T> callback) =>
        EditorReadiness.Track(this, Editors, callback, () => _ready && !_disposed && Owner?.Locked != true,
            delta => _pending += delta);

    protected sealed override async Task OnAfterRenderAsync(bool firstRender)
    {
        if (!firstRender)
        {
            // Complete only after the usable state or the failure alert and
            // browser veto have actually reached the page.
            if (_ready || _failed)
                EndAttachment();
            return;
        }
        try
        {
            await using var module = await AttachAsync(() => JS.InvokeAsync<IJSObjectReference>("import", ModulePath));
            if (_disposed) return;
            _connection = await AttachAsync(() => module.InvokeAsync<IJSObjectReference>("connect", Host));
            if (_disposed)
            {
                await DisconnectAsync();
                return;
            }
            _ready = true;
            StateHasChanged();
        }
        catch (JSException)
        {
            // Unknown markup or an unavailable module must leave the input disabled.
            if (_disposed) return;
            _failed = true;
            StateHasChanged();
        }
    }

    private ValueTask<IJSObjectReference> AttachAsync(Func<ValueTask<IJSObjectReference>> invoke) =>
        Owner == null ? invoke() : Owner.Connection.InvokeAsync(invoke, _lifetime.Token, retryScriptFailure: false);

    private void EndAttachment()
    {
        _attachment?.Dispose();
        _attachment = null;
    }

    private async ValueTask DisconnectAsync()
    {
        if (_connection is not { } connection) return;
        _connection = null;
        await using (connection)
            await connection.InvokeVoidAsync("dispose");
    }

    public async ValueTask DisposeAsync()
    {
        _disposed = true;
        _lifetime.Cancel();
        _lifetime.Dispose();
        EndAttachment();
        try { await DisconnectAsync(); }
        catch (JSDisconnectedException) { }
    }
}
