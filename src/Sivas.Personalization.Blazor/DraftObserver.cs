using Microsoft.AspNetCore.Components;
using Microsoft.JSInterop;

namespace Sivas.Personalization.Blazor;

// Imports and listener attachment both cross the server circuit. A replacement or disposal
// must wait for the previous call to hand back its JS reference before disconnecting it.
internal sealed class DraftObserver(IJSRuntime js) : IAsyncDisposable
{
    private readonly SemaphoreSlim _gate = new(1, 1);
    private IJSObjectReference? _module;
    private IJSObjectReference? _watch;
    private string? _elementId;
    private bool _disposed;

    internal async ValueTask WatchAsync(ElementReference element)
    {
        await _gate.WaitAsync();
        try
        {
            if (_disposed || _elementId == element.Id)
                return;
            _elementId = element.Id;
            await DisconnectAsync();
            if (_disposed || element.Id == null)
                return;

            _module ??= await js.InvokeAsync<IJSObjectReference>("import",
                "./_content/Sivas.Personalization.Blazor/SectionOutlet.razor.js");
            if (!_disposed)
                _watch = await _module.InvokeAsync<IJSObjectReference>("watch", element);
        }
        catch (JSDisconnectedException)
        {
            _elementId = null;
        }
        finally
        {
            _gate.Release();
        }
    }

    private async ValueTask DisconnectAsync()
    {
        if (_watch == null)
            return;
        await _watch.InvokeVoidAsync("disconnect");
        await _watch.DisposeAsync();
        _watch = null;
    }

    public async ValueTask DisposeAsync()
    {
        _disposed = true;
        await _gate.WaitAsync();
        try
        {
            await DisconnectAsync();
            if (_module != null)
                await _module.DisposeAsync();
        }
        catch (JSDisconnectedException)
        {
            // A disconnected server circuit no longer has a browser to clean up.
        }
        finally
        {
            _gate.Release();
        }
    }
}
