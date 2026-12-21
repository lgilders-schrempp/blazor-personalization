using Microsoft.JSInterop;

namespace Sivas.Personalization.Blazor;

// Suspend only an idempotent browser operation. Keep its original lease, caller
// and revision checks alive. A retry never invokes a business callback again.
internal sealed class BrowserConnection(Action render) : IDisposable
{
    private TaskCompletionSource? _retry;
    private bool _disposed;
    public bool Interrupted => _retry != null;

    public void Retry()
    {
        var waiting = _retry;
        _retry = null;
        waiting?.TrySetResult();
    }

    // Failed module evaluations can be cached by URL. Retrying a failed import
    // must not reload an already mounted guard after a later operation fails.
    public ValueTask<IJSObjectReference> ImportAsync(IJSRuntime js, string path, CancellationToken lifetime = default)
    {
        string url = path;
        return InvokeAsync(async () =>
        {
            try { return await js.InvokeAsync<IJSObjectReference>("import", url); }
            catch (JSException)
            {
                url = $"{path}?retry={Guid.NewGuid():N}";
                throw;
            }
        }, lifetime);
    }

    public async ValueTask<T> InvokeAsync<T>(Func<ValueTask<T>> operation, CancellationToken lifetime = default,
        bool retryScriptFailure = true)
    {
        while (!_disposed)
        {
            lifetime.ThrowIfCancellationRequested();
            try
            {
                return await operation();
            }
            catch (Exception error) when (error is JSDisconnectedException or TaskCanceledException ||
                retryScriptFailure && error is JSException)
            {
                if (_disposed) break;
                lifetime.ThrowIfCancellationRequested();
                if (_retry == null)
                {
                    _retry = new(TaskCreationOptions.RunContinuationsAsynchronously);
                    render();
                }
                await _retry.Task.WaitAsync(lifetime);
            }
        }
        throw new OperationCanceledException();
    }

    public ValueTask<bool> InvokeAsync(Func<ValueTask> operation) =>
        InvokeAsync(async () => { await operation(); return true; });

    public void Dispose()
    {
        _disposed = true;
        _retry?.TrySetCanceled();
        _retry = null;
    }
}
