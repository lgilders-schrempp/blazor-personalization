using MvpFixtures;
using System.ComponentModel.DataAnnotations;
using Microsoft.AspNetCore.Components;
using Microsoft.AspNetCore.Components.Forms;
using Sivas.Personalization.Blazor;
using Sivas.Personalization.Core;

namespace Experiment.Components;

public partial class ShipmentForm : IDisposable
{
    [Parameter] public string Prefix { get; set; } = "";
    [Parameter] public string? Mode { get; set; }
    [Parameter] public Action? OnRelease { get; set; }

    private sealed record Shipment
    {
        public DateTime? Date { get; set; } = new(2026, 12, 21);
        public string Carrier { get; set; } = "North";
        [Required(ErrorMessage = "Reference required")]
        public string Reference { get; set; } = "SH-100";
        public override string ToString() => $"{Date:yyyy-MM-dd} · {Carrier}";
    }

    private DocumentForm _form = default!;
    private ReviewReadiness _gate = default!;
    private EditContext _context = default!;
    private Shipment _draft = new(), _saved = new();
    private bool _editing = true, _stay, _pause, _disposed, _presented;
    private int _number = 1, _changes, _saves;
    private TaskCompletionSource? _pending;
    private string _status = "Editing";

    private string Strategy => Mode switch
    {
        "control" => "Unguarded",
        "editor" => "Editor readiness",
        "check" => "One-time check",
        _ => "Reservation"
    };

    private ILayoutReadiness? Policy => Mode is "control" or "editor" ? null : _gate;

    protected override void OnInitialized()
    {
        _context = new(_draft);
        _gate = new(Mode == "check", Refresh, OnRelease);
    }

    private void Refresh()
    {
        if (!_disposed) StateHasChanged();
    }

    protected override async Task OnAfterRenderAsync(bool firstRender)
    {
        // Do not announce review while a previous editor can still be active.
        if (_editing || _presented || _form.Screen is not { } screen) return;
        var draft = _draft;
        await screen.WaitForPresentationAsync();
        if (_disposed || _editing || _presented || !ReferenceEquals(draft, _draft) || screen != _form.Screen) return;
        _presented = true;
        _gate.Presented();
    }

    private void Edit()
    {
        if (_editing) return;
        if (!_gate.TryEdit())
        {
            _status = "Edit deferred";
            return;
        }
        _presented = false;
        _editing = true;
        _status = "Editing";
    }

    private void Wake()
    {
        if (_presented && !_editing) _gate.Presented();
    }

    private void Replace()
    {
        _gate.Invalidate();
        _number++;
        _draft = new();
        _saved = new();
        _context = new(_draft);
        _editing = true;
        _presented = false;
        _status = "Replaced";
    }

    private async Task Changed()
    {
        var draft = _draft;
        _changes++;
        _status = "Calculating";
        if (_pause)
        {
            var pending = _pending ??= new(TaskCreationOptions.RunContinuationsAsynchronously);
            await pending.Task;
            if (ReferenceEquals(_pending, pending)) _pending = null;
        }
        if (!_disposed && ReferenceEquals(draft, _draft))
            _status = "Changed";
    }

    private void TogglePause()
    {
        _pause = !_pause;
        if (!_pause) _pending?.TrySetResult();
    }

    private void Save(RecordOperation operation)
    {
        if (!_context.Validate()) return;
        _saved = _draft with { };
        _saves++;
        _status = "Saved";
        _context.MarkAsUnmodified();
        _editing = _stay;
        operation.Accept();
    }

    private void Discard(RecordOperation operation)
    {
        _draft = _saved with { };
        _context = new(_draft);
        _status = "Discarded";
        _editing = false;
        operation.Accept();
    }

    // Full snapshots share one revision sequence across shipment changes.
    private Task Receive(int revision)
    {
        var layout = PersonalizationJson.Read(System.Text.Json.JsonSerializer.Serialize(new
        {
            version = 1,
            components = new
            {
                deliveryDate = new { container = "dispatch", widthPercent = 45 - revision * 5 },
                carrier = new { widthPercent = 35 }
            }
        }));
        return _form.ReceiveAsync(layout, revision);
    }

    public void Dispose()
    {
        _disposed = true;
        _pending?.TrySetResult();
    }
}
