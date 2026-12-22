using MvpFixtures;
using Microsoft.AspNetCore.Components;
using Microsoft.AspNetCore.Components.Forms;
using Sivas.Personalization.Blazor;
using Sivas.Personalization.Core;
using System.ComponentModel.DataAnnotations;

namespace Experiment.Components;

// One Layer 4 model and workflow for the manual, native, vendor and mixed screens.
public partial class OrderForm : IDisposable
{
    [Parameter] public string Prefix { get; set; } = "first-";
    [Parameter] public string Mode { get; set; } = "native";
    [Parameter] public LayoutConfigurator? Editor { get; set; }
    [Parameter] public RenderFragment<OrderForm>? VendorText { get; set; }
    [Parameter] public RenderFragment<OrderForm>? VendorDate { get; set; }

    public sealed record Order
    {
        [Required(ErrorMessage = "Enter a customer.")]
        public string? Customer { get; set; } = "Northwind";
        [Required(ErrorMessage = "Choose a delivery date.")]
        public DateTime? DeliveryDate { get; set; } = new DateTime(2026, 12, 21);
    }

    public Order Draft { get; private set; } = default!;
    public bool Disabled { get; set; }
    public bool ReadOnly { get; set; }
    private Order _saved = new();
    private DocumentForm _form = default!;
    private EditContext _context = default!;
    private Personalization? _initial;
    private readonly Dictionary<string, Queue<TaskCompletionSource>> _pending = [];
    private bool _pause, _disposed;
    private int _record = 42, _changes, _completed, _saves, _attempts, _writes, _revision;
    private string _implementation = "", _message = "Editing", _json = "", _import = "";
    private static readonly LayoutOptions FieldLayout = new(50, 25, 75, CanMove: true);

    protected override void OnInitialized()
    {
        _implementation = Mode;
        Restore();
    }

    private void Restore()
    {
        Draft = _saved with { };
        _context = new(Draft);
    }

    private bool Dirty() => Draft != _saved;
    public Task CustomerChanged() => Changed("customer");
    public Task DateChanged() => Changed("deliveryDate");

    // Delay the application work independently of the editor binding.
    private async Task Changed(string field)
    {
        var current = Draft;
        _changes++;
        if (_pause)
        {
            // A replacement may edit the same field before the previous task finishes.
            if (!_pending.TryGetValue(field, out var queue))
                _pending[field] = queue = new();
            var work = new TaskCompletionSource(TaskCreationOptions.RunContinuationsAsynchronously);
            queue.Enqueue(work);
            StateHasChanged();
            await work.Task;
        }
        if (!_disposed && ReferenceEquals(current, Draft)) _completed++;
    }

    private void Finish(string field)
    {
        if (!_pending.TryGetValue(field, out var queue)) return;
        var work = queue.Dequeue();
        if (queue.Count == 0) _pending.Remove(field);
        work.TrySetResult();
    }

    private void Save(RecordOperation operation)
    {
        _attempts++;
        if (!_context.Validate())
        {
            _message = "Correct the highlighted fields.";
            return;
        }
        _saved = Draft with { };
        _context.MarkAsUnmodified();
        _saves++;
        _message = "Saved";
        operation.Accept();
    }

    private void Discard(RecordOperation operation)
    {
        Restore();
        _message = "Discarded";
        operation.Accept();
    }

    // Simulate an external replacement even if old work is still completing.
    private void Replace()
    {
        _record++;
        _saved = new() { Customer = "Contoso", DeliveryDate = new DateTime(2026, 12, 22) };
        Restore();
        _message = "Replaced";
    }

    private void Capture(string json)
    {
        _writes++;
        _json = _import = json;
    }

    private Task Apply(string json) => _form.ReceiveAsync(PersonalizationJson.Read(json), ++_revision);

    private Task Receive() => Apply("""
        {"version":1,"components":{"deliveryDate":{"widthPercent":40}}}
        """);

    // Reopen the accepted layout on a clean record. A preview is never a source.
    private async Task Switch(string implementation)
    {
        if (_implementation == implementation) return;
        if (_form.IsPreviewing || Dirty() || !await _form.TryChangeAsync(() =>
        {
            _initial = _form.Accepted;
            _implementation = implementation;
            _message = "Reopened";
        })) _message = "Finish editing before switching.";
    }

    public void Dispose()
    {
        _disposed = true;
        foreach (var queue in _pending.Values)
            while (queue.TryDequeue(out var work)) work.TrySetResult();
    }
}
