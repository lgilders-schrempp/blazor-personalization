namespace Sivas.Personalization.Blazor;

// A resolver can decline by returning, or run one guarded business operation.
// Retaining this object does not keep the originating entry request alive.
public sealed class DirtyResolution
{
    private Func<bool, Func<RecordOperation, Task>, Task>? _decide;

    internal DirtyResolution(Func<bool, Func<RecordOperation, Task>, Task> decide) => _decide = decide;

    public Task SaveAsync(Func<RecordOperation, Task> save) => RunAsync(true, save);
    public Task DiscardAsync(Func<RecordOperation, Task> discard) => RunAsync(false, discard);

    internal void Close() => _decide = null;

    private Task RunAsync(bool saving, Func<RecordOperation, Task> action)
    {
        ArgumentNullException.ThrowIfNull(action);
        var decide = _decide;
        Close();
        return decide?.Invoke(saving, action) ?? Task.CompletedTask;
    }
}
