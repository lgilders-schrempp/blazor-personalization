using MvpFixtures;
using System.ComponentModel.DataAnnotations;
using Microsoft.AspNetCore.Components;
using Microsoft.AspNetCore.Components.Forms;
using Sivas.Personalization.Blazor;
using Sivas.Personalization.Core;

namespace Experiment.Components;

public partial class GuardedOrder : IDisposable
{
    [Parameter] public string Prefix { get; set; } = "";
    [Parameter] public LayoutConfigurator? Editor { get; set; }
    [Parameter] public bool ApplicationPolicy { get; set; }
    [Parameter] public bool Dynamic { get; set; }
    [Parameter] public bool Boundary { get; set; }
    [Parameter] public bool Lazy { get; set; }

    private sealed record Shipment
    {
        public DateTime? Date { get; set; } = new(2026, 12, 21);
        public string Carrier { get; set; } = "North";
        [Required(ErrorMessage = "Reference required")]
        public string Reference { get; set; } = "SH-100";
        public override string ToString() => $"{Date:yyyy-MM-dd} · {Carrier} · {Reference}";
    }

    private DocumentForm _form = default!;
    private EditContext _context = default!;
    private Shipment _draft = new(), _saved = new();
    private TaskCompletionSource? _pending;
    private string? _json;
    private int _writes;
    private int _number = 1, _changes, _reselected, _attempts, _saves;
    private bool _enabled, _hold, _disposed;
    private string _status = "Editing", _outcome = "Success";

    protected override void OnInitialized()
    {
        _context = new(_draft);
        _enabled = Editor != null;
    }

    private void WriteLayout(string json)
    {
        _json = json;
        _writes++;
    }

    private void SetDate(DateTime? date)
    {
        if (_draft.Date == date)
        {
            _reselected++;
            return;
        }
        _draft.Date = date;
        Changed();
    }

    private void Changed()
    {
        _changes++;
        _status = "Changed";
    }

    private void ToggleHold()
    {
        _hold = !_hold;
        if (!_hold) _pending?.TrySetResult();
    }

    private Task Save(RecordOperation operation) => Execute(operation, true);
    private Task Discard(RecordOperation operation) => Execute(operation, false);

    // Business state never controls popup ownership or configurator lifetime.
    private async Task Execute(RecordOperation operation, bool saving)
    {
        var draft = _draft;
        if (_disposed || (saving && !_context.Validate())) return;
        var outcome = _outcome;
        var snapshot = draft with { };
        try
        {
            _attempts++;
            _status = saving ? "Saving" : "Discarding";
            StateHasChanged();
            if (_hold)
            {
                _pending = new(TaskCreationOptions.RunContinuationsAsynchronously);
                await _pending.Task;
            }
            if (!Current(draft)) return;
            if (outcome == "Cancel")
            {
                _status = "Cancelled";
                throw new OperationCanceledException();
            }
            if (outcome == "Failure" || snapshot != draft)
            {
                _status = "Rejected";
                return;
            }
            if (saving)
            {
                _saved = snapshot;
                _saves++;
                _context.MarkAsUnmodified();
                _status = "Saved";
            }
            else
            {
                _draft = _saved with { };
                _context = new(_draft);
                _status = "Discarded";
            }
            operation.Accept();
            BusinessBoundary();
        }
        finally
        {
            _pending = null;
            if (!_disposed) StateHasChanged();
        }
    }

    private bool Current(Shipment draft) => !_disposed && ReferenceEquals(draft, _draft);

    private async Task Next()
    {
        if (!await _form.TryRebindRecordAsync(Replace)) _status = "Navigation blocked";
    }

    private void Replace()
    {
        _number++;
        _draft = new() { Reference = $"SH-{99 + _number}" };
        _saved = _draft with { };
        _context = new(_draft);
        _status = "Replaced";
        BusinessBoundary();
    }

    public void Dispose()
    {
        _disposed = true;
        _pending?.TrySetResult();
    }
}
