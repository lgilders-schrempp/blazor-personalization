using MvpFixtures;
using Microsoft.AspNetCore.Components.Forms;
using Sivas.Personalization.Blazor;

namespace Experiment.Components.Pages;

public partial class DecisionChecks : IAsyncDisposable
{
    private readonly Dictionary<string, OrderDraft> _saved = new()
    {
        ["A"] = new() { Reference = "Dock 3", Units = 12 },
        ["B"] = new() { Reference = "Dock 7", Units = 24 }
    };
    private DocumentHost _owner = default!;
    private EditContext _context = default!;
    private OrderDraft _order = default!;
    private string _record = "A";
    private bool _mounted = true;
    private bool _standard;
    private TaskCompletionSource<Choice>? _choice;
    private DirtyResolution? _lastRequest;
    private int _requests, _completed, _saveCalls, _discardCalls, _retries;

    protected override void OnInitialized() => RestoreOrder();

    private void RestoreOrder()
    {
        _order = _saved[_record] with { };
        _context = new EditContext(_order);
    }

    // A parent may supply a new draft without a field event or a new record key.
    private void RefreshDraft()
    {
        _order = _saved[_record] with { Reference = "Refreshed draft" };
        _context = new EditContext(_order);
    }

    // Application-driven replacement deliberately bypasses the navigation guard.
    private void ReplaceRecord()
    {
        _record = _record == "A" ? "B" : "A";
        RestoreOrder();
    }

    // Intentionally keep this test dialog alive to deliver obsolete decisions.
    // The application example in Checklist observes the cancellation token.
    private async Task ResolveAsync(DirtyResolution request)
    {
        var choice = new TaskCompletionSource<Choice>(TaskCreationOptions.RunContinuationsAsynchronously);
        _lastRequest = request;
        _choice = choice;
        _requests++;

        try
        {
            switch (await choice.Task)
            {
                case Choice.Save:
                    await request.SaveAsync(SaveAsync);
                    break;
                case Choice.Stage:
                    await request.SaveAsync(operation => SaveAsync(operation, accept: false));
                    break;
                case Choice.Unrestored:
                    // A parent reports success despite an unresolved native input.
                    await request.DiscardAsync(operation =>
                    {
                        operation.Accept();
                        return Task.CompletedTask;
                    });
                    break;
                case Choice.Discard:
                    await request.DiscardAsync(DiscardAsync);
                    break;
            }
        }
        catch (OperationCanceledException) when (choice.Task.IsCanceled)
        {
            // The page closed before its dialog was answered.
        }
        finally
        {
            if (_choice == choice)
                _choice = null;
            _completed++;
        }
    }

    private void Choose(Choice choice) => _choice?.TrySetResult(choice);

    private Task SaveAsync(RecordOperation operation) => SaveAsync(operation, accept: true);

    private Task SaveAsync(RecordOperation operation, bool accept)
    {
        _saveCalls++;
        if (accept)
        {
            _saved[_record] = _order with { };
            _context.MarkAsUnmodified();
            operation.Accept();
        }
        return Task.CompletedTask;
    }

    private Task DiscardAsync(RecordOperation operation)
    {
        _discardCalls++;
        RestoreOrder();
        operation.Accept();
        return Task.CompletedTask;
    }

    private async Task RetryAsync()
    {
        await _lastRequest!.DiscardAsync(DiscardAsync);
        _retries++;
    }

    public ValueTask DisposeAsync()
    {
        _choice?.TrySetCanceled();
        return ValueTask.CompletedTask;
    }

    private enum Choice { Decline, Save, Stage, Discard, Unrestored }

    private sealed record OrderDraft
    {
        public string Reference { get; set; } = "";
        public int? Units { get; set; }
    }
}
