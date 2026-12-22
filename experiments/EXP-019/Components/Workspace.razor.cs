using System.ComponentModel.DataAnnotations;
using Microsoft.AspNetCore.Components;
using Microsoft.AspNetCore.Components.Forms;
using Sivas.Personalization.Blazor;
using Sivas.Personalization.Core;
using Preferences = Sivas.Personalization.Core.Personalization;

namespace Experiment.Components;

// Isolate rendering from the MVP clean-record policy. This is a measurement
// fixture, not a substitute for the business guard on an application screen.
public partial class Workspace
{
    [Parameter] public string Mode { get; set; } = "nested";
    [Parameter] public bool Native { get; set; }
    private static readonly LayoutOptions Wide = new(100, 25, 100, CanMove: true);
    private static readonly LayoutOptions Half = new(50, 25, 100, CanMove: true);
    private static readonly Preferences Cross = PersonalizationJson.Read("""
        {"version":1,"components":{
            "customer":{"container":"shipping","order":1},
            "quantity":{"container":"shipping","order":2},
            "memo":{"container":"shipping","order":3},
            "arrival":{"container":"details","order":1}}}
        """);

    private sealed class Order
    {
        public Guid Key { get; } = Guid.NewGuid();
        [Required(ErrorMessage = "Customer required")]
        public string? Customer { get; set; } = "Atlas";
        public string? Carrier { get; set; } = "Express";
        public string? Route { get; set; } = "North";
        public int Quantity { get; set; } = 7;
        public DateTime? Arrival { get; set; } = new DateTime(2026, 12, 23);
    }

    private readonly PersonalizationSession _session = new(Preferences.Empty, () => Task.FromResult(true));
    private Order _order = default!;
    private EditContext _context = default!;
    private Guid _identity;
    private TaskCompletionSource? _pending;
    private bool _third, _hold, _native;
    private bool _allowed = true;
    private string? _json;
    private string _status = "ready";
    private int _changes, _saves;

    protected override void OnInitialized()
    {
        _native = Native;
        Replace();
    }

    private void Replace()
    {
        _session.ReplaceDraft();
        _order = new();
        _context = new(_order);
        _identity = Guid.NewGuid();
    }

    private async Task Changed()
    {
        _changes++;
        await HoldAsync();
    }

    private async Task HoldAsync()
    {
        if (!_hold) return;
        _hold = false;
        _pending = new(TaskCreationOptions.RunContinuationsAsynchronously);
        _status = "held";
        await _pending.Task;
        _status = "completed";
    }

    private async Task Preview(Preferences layout) =>
        _status = await _session.TryPreviewAsync(layout) ? "preview" : "blocked";

    private async Task Deliver()
    {
        await _session.ReceiveAsync(_session.Accepted == Cross ? Preferences.Empty : Cross);
        _status = _session.HasDeferredUpdate ? "waiting" : "delivered";
    }

    private void Save() => _saves++;
}
