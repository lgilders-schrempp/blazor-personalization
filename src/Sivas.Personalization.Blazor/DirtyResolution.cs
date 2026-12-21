namespace Sivas.Personalization.Blazor;

// A resolver can decline by returning, or run one guarded business operation.
// Retaining this object does not keep the originating entry request alive.
public sealed class DirtyResolution
{
    private readonly CancellationTokenSource _retired = new();
    private Func<bool, Func<RecordOperation, Task>, Task>? _decide;

    internal DirtyResolution(Func<bool, Func<RecordOperation, Task>, Task> decide)
    {
        _decide = decide;
        CancellationToken = _retired.Token;
    }

    // Stop waiting for the application dialog if the owner withdraws this request.
    public CancellationToken CancellationToken { get; }

    public Task SaveAsync(Func<RecordOperation, Task> save) => RunAsync(true, save);
    public Task DiscardAsync(Func<RecordOperation, Task> discard) => RunAsync(false, discard);

    internal void Close(bool withdrawn)
    {
        var waiting = _decide != null;
        _decide = null;
        using (_retired)
        {
            if (waiting && withdrawn)
                _retired.Cancel();
        }
    }

    private Task RunAsync(bool saving, Func<RecordOperation, Task> action)
    {
        ArgumentNullException.ThrowIfNull(action);
        var decide = _decide;
        _decide = null;
        return decide?.Invoke(saving, action) ?? Task.CompletedTask;
    }
}
