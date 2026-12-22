using Microsoft.AspNetCore.Components;

namespace Sivas.Personalization.Blazor;

// One per form. Register work synchronously on the renderer before the first
// await, including vendor events that originate outside the business region.
public sealed class EditorReadiness
{
    private readonly Action? _settled;
    private TaskCompletionSource? _attached;
    private int _attachments, _changes;
    private long _draft;

    internal EditorReadiness(Action? settled) => _settled = settled;

    public bool IsReady => _attachments == 0 && _changes == 0;

    // Hold until the editor has rendered either its usable state or a
    // persistent browser veto. Removal also ends the attachment.
    public IDisposable BeginAttachment()
    {
        _attachments++;
        _attached ??= new(TaskCreationOptions.RunContinuationsAsynchronously);
        return new Scope(() =>
        {
            if (--_attachments == 0)
            {
                _attached!.TrySetResult();
                _attached = null;
                if (IsReady) _settled?.Invoke();
            }
        });
    }

    // Always release in a using block around the complete callback. A late
    // result from an earlier draft cannot release a newer draft's work.
    public IDisposable BeginChange()
    {
        var draft = _draft;
        _changes++;
        return new Scope(() =>
        {
            if (draft == _draft && --_changes == 0 && IsReady)
                _settled?.Invoke();
        });
    }

    // Wrap an actual binding or change event without manufacturing a delegate
    // for an unbound input. Optional busy notifications belong to the mounted input.
    internal static EventCallback<T> Track<T>(object receiver, EditorReadiness? editors,
        EventCallback<T> callback, Func<bool> available, Action<int>? pending = null)
    {
        if (!callback.HasDelegate) return callback;
        return EventCallback.Factory.Create<T>(receiver, async (T value) =>
        {
            if (!available()) return;
            using var change = editors?.BeginChange();
            pending?.Invoke(1);
            try { await callback.InvokeAsync(value); }
            finally { pending?.Invoke(-1); }
        });
    }

    internal void ReplaceDraft()
    {
        _draft++;
        _changes = 0;
    }

    public async Task WaitForAttachmentsAsync()
    {
        while (_attached != null)
            await _attached.Task;
    }

    private sealed class Scope(Action release) : IDisposable
    {
        private Action? _release = release;

        public void Dispose()
        {
            var end = _release;
            _release = null;
            end?.Invoke();
        }
    }
}
