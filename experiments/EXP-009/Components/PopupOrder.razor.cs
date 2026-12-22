using MvpFixtures;
using Microsoft.AspNetCore.Components;
using Microsoft.AspNetCore.Components.Forms;
using Sivas.Personalization.Blazor;
using Sivas.Personalization.Configurator;
using Sivas.Personalization.Core;
using Experiment.Configurator;

namespace Experiment.Components;

public partial class PopupOrder : IDisposable
{
    [Parameter] public string Prefix { get; set; } = "";
    [Parameter] public string? Mode { get; set; }

    private sealed record Shipment
    {
        public DateTime? Date { get; set; } = new(2026, 12, 21);
        public string Carrier { get; set; } = "North";
        public override string ToString() => $"{Date:yyyy-MM-dd} · {Carrier}";
    }

    private DocumentForm _form = default!;
    private EditContext _context = default!;
    private Shipment _draft = new(), _saved = new();
    private bool _enabled, _hold;
    private int _number = 1, _changes, _submits;
    private long _revision;
    private string? _json;
    private TaskCompletionSource? _release;

    private LayoutConfigurator? Editor => !_enabled ? null :
        Mode is "baseline" or "control" ? SivasConfigurator.Default : PopupActions.Editor;

    protected override void OnInitialized()
    {
        _enabled = Mode != "plain";
        _context = new(_draft);
    }

    private void Changed() => _changes++;

    private void Replace()
    {
        _number++;
        _draft = new();
        _saved = new();
        _context = new(_draft);
    }

    private void ToggleSave()
    {
        _hold = !_hold;
        if (!_hold) _release?.TrySetResult();
    }

    private Task Submit(RecordOperation operation)
    {
        _submits++;
        return Save(operation);
    }

    // Keep an ordinary business Save in flight to exercise the editor-free path.
    private async Task Save(RecordOperation operation)
    {
        var draft = _draft;
        if (_hold)
        {
            _release = new(TaskCreationOptions.RunContinuationsAsynchronously);
            await _release.Task;
            _release = null;
        }
        if (!ReferenceEquals(draft, _draft)) return;
        _saved = draft with { };
        _context.MarkAsUnmodified();
        operation.Accept();
    }

    private void Discard(RecordOperation operation)
    {
        _draft = _saved with { };
        _context = new(_draft);
        operation.Accept();
    }

    // Do not retain a paused operation after the user removes the form.
    public void Dispose() => _release?.TrySetResult();

    private Task Receive() => _form.ReceiveAsync(PersonalizationJson.Read("""
        {"version":1,"components":{"deliveryDate":{"container":"dispatch","widthPercent":40},"carrier":{"widthPercent":35}}}
        """), ++_revision);
}
