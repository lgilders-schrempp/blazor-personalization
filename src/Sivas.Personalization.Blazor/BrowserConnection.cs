using Microsoft.JSInterop;

namespace Sivas.Personalization.Blazor;

// Suspend only an idempotent browser operation. Keep its original lease, caller
// and revision checks alive. A retry never invokes a business callback again.
internal sealed class BrowserConnection(Action render) : IDisposable
{
    private sealed class Interruption
    {
        public TaskCompletionSource Retry { get; } = new(TaskCreationOptions.RunContinuationsAsynchronously);
        public int Waiters;
    }

    private Interruption? _interruption;
    private bool _disposed;
    public bool Interrupted => _interruption != null;

    public void Retry()
    {
        var waiting = _interruption;
        _interruption = null;
        waiting?.Retry.TrySetResult();
    }

    // A screen can be replaced while another operation on the same form still needs Retry.
    private async Task WaitForRetryAsync(CancellationToken lifetime)
    {
        var waiting = _interruption ??= new();
        waiting.Waiters++;
        try
        {
            if (waiting.Waiters == 1) render();
            await waiting.Retry.Task.WaitAsync(lifetime);
        }
        finally
        {
            waiting.Waiters--;
            if (waiting.Waiters == 0 && _interruption == waiting)
            {
                _interruption = null;
                render();
            }
        }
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
                await WaitForRetryAsync(lifetime);
            }
        }
        throw new OperationCanceledException();
    }

    public ValueTask<bool> InvokeAsync(Func<ValueTask> operation) =>
        InvokeAsync(async () => { await operation(); return true; });

    public void Dispose()
    {
        _disposed = true;
        var waiting = _interruption;
        _interruption = null;
        waiting?.Retry.TrySetCanceled();
    }
}
