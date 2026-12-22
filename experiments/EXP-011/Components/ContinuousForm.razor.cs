using MvpFixtures;
using System.ComponentModel.DataAnnotations;
using System.Diagnostics;
using System.Text.Json;
using Microsoft.AspNetCore.Components;
using Microsoft.AspNetCore.Components.Forms;
using Sivas.Personalization.Blazor;
using Sivas.Personalization.Core;

namespace Experiment.Components;

public enum DeliveryPolicy { Business, Interaction, Explicit }

public partial class ContinuousForm
{
    [Parameter] public string Prefix { get; set; } = "";
    [Parameter] public DeliveryPolicy Policy { get; set; }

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
    private int _number = 1, _changes, _saves, _reselected;
    private bool _pause, _hold;
    private TaskCompletionSource? _pendingChange, _pendingSave;
    private string _status = "Editing";

    protected override void OnInitialized() => _context = new(_draft);

    private Task SetDate(DateTime? date)
    {
        if (_draft.Date == date)
        {
            _reselected++;
            return Task.CompletedTask;
        }
        _draft.Date = date;
        return Changed();
    }

    private async Task Changed()
    {
        var draft = _draft;
        _changes++;
        _status = "Calculating";
        if (_pause)
        {
            var pending = _pendingChange ??= new(TaskCreationOptions.RunContinuationsAsynchronously);
            await pending.Task;
            if (ReferenceEquals(_pendingChange, pending)) _pendingChange = null;
        }
        if (IsCurrent(draft)) _status = "Changed";
    }

    // A replacement may have been waiting for the previous record's work.
    // Recheck the new form without writing the old callback's result into it.
    private bool IsCurrent(Shipment draft)
    {
        if (_disposed) return false;
        if (ReferenceEquals(draft, _draft)) return true;
        InteractionEnded();
        return false;
    }

    private void ToggleChange()
    {
        _pause = !_pause;
        if (!_pause) _pendingChange?.TrySetResult();
    }

    private void ToggleSave()
    {
        _hold = !_hold;
        if (!_hold) _pendingSave?.TrySetResult();
    }

    private async Task Save(RecordOperation operation)
    {
        if (!_context.Validate()) return;
        var draft = _draft;
        _status = "Saving";
        if (_hold)
        {
            var pending = _pendingSave ??= new(TaskCreationOptions.RunContinuationsAsynchronously);
            await pending.Task;
            if (ReferenceEquals(_pendingSave, pending)) _pendingSave = null;
        }
        if (!IsCurrent(draft)) return;
        _saved = draft with { };
        _saves++;
        _status = "Saved";
        _context.MarkAsUnmodified();
        operation.Accept();
        BusinessBoundary();
    }

    private void Discard(RecordOperation operation)
    {
        _draft = _saved with { };
        _context = new(_draft);
        _status = "Discarded";
        operation.Accept();
        BusinessBoundary();
    }

    private async Task Next()
    {
        if (!await _form.TryRebindRecordAsync(Replace))
            _status = "Save or discard before navigating";
    }

    // The test control can also replace a record while an old callback is pending.
    private void Replace()
    {
        _number++;
        _draft = new() { Reference = $"SH-{99 + _number}" };
        _saved = _draft with { };
        _context = new(_draft);
        _status = "Replaced";
        BusinessBoundary();
    }

    private async Task Receive(int revision)
    {
        if (revision <= _revision) return;
        _revision = revision;
        _received = Stopwatch.GetTimestamp();
        _pending = true;
        _probe = Policy == DeliveryPolicy.Interaction;
        _latest = PersonalizationJson.Read(JsonSerializer.Serialize(new
        {
            version = 1,
            components = new
            {
                deliveryDate = new { container = "dispatch", widthPercent = 45 - revision * 5 },
                carrier = new { widthPercent = 35 }
            }
        }));
        await _form.ReceiveAsync(_latest, revision);
    }
}
