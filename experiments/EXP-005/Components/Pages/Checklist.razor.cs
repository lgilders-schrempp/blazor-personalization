using MvpFixtures;
using Microsoft.AspNetCore.Components;
using Microsoft.AspNetCore.Components.Forms;
using Sivas.Personalization.Blazor;
using Sivas.Personalization.Core;

namespace Experiment.Components.Pages;

public partial class Checklist : IAsyncDisposable
{
    [Parameter] public string? Workflow { get; set; }
    private bool Independent => Workflow is "block" or "custom";
    private const string RecordId = "RC-1042";
    private DocumentForm _form = default!;

    // Distinct snapshots let the checks detect a replay of an older delivery.
    private int _delivery;
    private static readonly Personalization NarrowerNote = PersonalizationJson.Read("""
        {"version":1,"components":{"checklist-note-1":{"widthPercent":25}}}
        """);
    private static readonly Personalization WiderNote = PersonalizationJson.Read("""
        {"version":1,"components":{"checklist-note-1":{"widthPercent":75}}}
        """);

    private ChecklistItem[] _saved =
    [
        new(1, "Packaging condition") { Note = "Outer cartons intact", Quantity = 12, DueDate = new DateOnly(2026, 12, 21) },
        new(2, "Delivery labels")
    ];
    private ChecklistItem[] _workingCopy = [];
    private EditContext _context = default!;
    private ValidationMessageStore _validation = default!;
    private TaskCompletionSource? _pendingSave;
    private enum Choice { Keep, Save, Discard }
    private TaskCompletionSource<Choice>? _review;
    private int _reviews;
    private bool _editorEnabled = true;

    // The parent decides how to settle the batch. The form still guards the operation.
    private EventCallback<DirtyResolution> Resolver => Workflow == "custom"
        ? EventCallback.Factory.Create<DirtyResolution>(this, ReviewAsync) : default;

    private async Task ReviewAsync(DirtyResolution request)
    {
        var review = new TaskCompletionSource<Choice>(TaskCreationOptions.RunContinuationsAsynchronously);
        _review = review;
        _reviews++;
        Choice choice;
        try
        {
            choice = await review.Task.WaitAsync(request.CancellationToken);
        }
        catch (OperationCanceledException) when (request.CancellationToken.IsCancellationRequested)
        {
            return;
        }
        finally
        {
            if (_review == review)
                _review = null;
        }
        if (choice == Choice.Save)
            await request.SaveAsync(EventCallback.Factory.Create<RecordOperation>(this, SaveAsync).InvokeAsync);
        else if (choice == Choice.Discard)
            await request.DiscardAsync(EventCallback.Factory.Create<RecordOperation>(this, Discard).InvokeAsync);
    }

    // Simulate a change from the parent after the working copy was submitted.
    private void StageNewerEdit()
    {
        _workingCopy[0].Note = "Late inspection";
        _context.NotifyFieldChanged(new FieldIdentifier(_workingCopy[0], nameof(ChecklistItem.Note)));
    }

    private string _status = "Ready to edit";
    private bool _saving;
    private bool _pauseSave;
    private bool _failSave;
    private int _attempts;
    private int _acceptedBatches;
    private int _lastBatchSize;

    private IEnumerable<ChecklistItem> ChangedItems => _workingCopy.Where((item, index) => item != _saved[index]);

    protected override void OnInitialized() => ResetWorkingCopy();

    private void ResetWorkingCopy()
    {
        if (_context is not null)
        {
            _context.OnFieldChanged -= ClearFieldError;
        }

        _workingCopy = _saved.Select(item => item with { }).ToArray();
        _context = new EditContext(_workingCopy);
        _validation = new ValidationMessageStore(_context);
        _context.OnFieldChanged += ClearFieldError;
    }

    private void ClearFieldError(object? sender, FieldChangedEventArgs args)
    {
        _validation.Clear(args.FieldIdentifier);
        if (args.FieldIdentifier.FieldName == nameof(ChecklistItem.Done))
        {
            _validation.Clear(new FieldIdentifier(args.FieldIdentifier.Model, nameof(ChecklistItem.Note)));
        }

        _context.NotifyValidationStateChanged();
    }

    private bool Validate()
    {
        _validation.Clear();
        foreach (var item in _workingCopy)
        {
            if (item.Done && string.IsNullOrWhiteSpace(item.Note))
            {
                _validation.Add(new FieldIdentifier(item, nameof(item.Note)), "Enter an inspection note before completing this item.");
            }

            if (item.Quantity < 0)
            {
                _validation.Add(new FieldIdentifier(item, nameof(item.Quantity)), "Enter zero or more units.");
            }
        }

        _context.NotifyValidationStateChanged();
        return !_context.GetValidationMessages().Any();
    }

    private async Task SaveAsync(RecordOperation operation)
    {
        if (_saving)
        {
            return;
        }

        if (!Validate())
        {
            _status = "Correct the highlighted items before saving.";
            return;
        }

        // Snapshot staged rows before starting the parent commit.
        var batch = ChangedItems.Select(item => item with { }).ToArray();
        if (batch.Length == 0)
        {
            _context.MarkAsUnmodified();
            _status = "No changes to save.";
            operation.Accept();
            return;
        }

        _saving = true;
        _status = "Saving checklist…";
        try
        {
            if (await CommitBatchAsync(batch))
            {
                if (ChangedItems.Any())
                {
                    _status = "Checklist saved. Newer edits are still staged.";
                }
                else
                {
                    _context.MarkAsUnmodified();
                    _status = "Checklist saved.";
                    operation.Accept();
                }
            }
            else
            {
                _status = "The save was rejected. Your changes are still staged.";
            }
        }
        catch (OperationCanceledException) when (_pendingSave?.Task.IsCanceled == true)
        {
            // The screen closed while the simulated commit was paused.
        }
        finally
        {
            _pendingSave = null;
            _saving = false;
        }
    }

    private async Task<bool> CommitBatchAsync(ChecklistItem[] batch)
    {
        _attempts++;
        var reject = _failSave;
        if (_pauseSave)
        {
            _pendingSave = new(TaskCreationOptions.RunContinuationsAsynchronously);
            await _pendingSave.Task;
        }

        if (reject)
        {
            return false;
        }

        var replacements = batch.ToDictionary(item => item.Id);
        _saved = _saved.Select(item => replacements.GetValueOrDefault(item.Id, item)).ToArray();
        _acceptedBatches++;
        _lastBatchSize = batch.Length;
        return true;
    }

    private void CompleteSave() => _pendingSave?.TrySetResult();

    private void Discard(RecordOperation operation)
    {
        if (_saving)
        {
            return;
        }

        ResetWorkingCopy();
        _status = "Checklist changes discarded.";
        operation.Accept();
    }

    public ValueTask DisposeAsync()
    {
        _context.OnFieldChanged -= ClearFieldError;
        _review?.TrySetResult(Choice.Keep);
        _pendingSave?.TrySetCanceled();
        return ValueTask.CompletedTask;
    }

    private sealed record ChecklistItem(int Id, string Name)
    {
        public string Note { get; set; } = string.Empty;
        public int? Quantity { get; set; }
        public DateOnly? DueDate { get; set; }
        public bool Done { get; set; }
    }
}
