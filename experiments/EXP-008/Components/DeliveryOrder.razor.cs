using MvpFixtures;
using Microsoft.AspNetCore.Components;
using Microsoft.AspNetCore.Components.Forms;
using Sivas.Personalization.Blazor;
using Sivas.Personalization.Core;
using System.ComponentModel.DataAnnotations;
using System.Globalization;

namespace Experiment.Components;

public partial class DeliveryOrder
{
    // Keep an empty date in the draft until application validation accepts it.
    private sealed record Draft(Order Data)
    {
        [Required(ErrorMessage = "Choose a delivery date.")]
        public DateTime? DeliveryDate { get; set; } = Data.DeliveryDate;
        public string FixedText { get; set; } = "";
        public DateTime? FixedDate { get; set; }
    }

    [Parameter, EditorRequired] public string Prefix { get; set; } = "";
    [Parameter] public string? Mode { get; set; }
    private string EditorName => Mode switch
    {
        "native" => "Native date",
        "control" => "Unadapted Radzen control",
        _ => "Radzen date picker"
    };
    private static readonly LayoutOptions DateLayout = new(50, 25, 75, CanMove: true);
    private Order _saved = new();
    private (string Text, DateTime? Date) _fixed = ("", null);
    private Draft _draft = default!;
    private EditContext _context = default!;
    private DocumentForm _form = default!;
    private bool _enabled = true, _disabled, _readOnly, _pause;
    private int _completed;
    private TaskCompletionSource? _completion, _textCompletion;
    private bool _showFixed;
    private string _textPause = "";
    private int _bindings, _vendorChanges;
    private int _record = 42, _changes, _submits, _saves, _writes, _revision;
    private string _status = "";
    private string? _json;
    private string _import = "";

    protected override void OnInitialized() => Restore();
    private bool HasChanges() => _draft.Data != _saved || _draft.DeliveryDate != _saved.DeliveryDate ||
        (_draft.FixedText, _draft.FixedDate) != _fixed;
    private static string Date(DateTime? date) => date?.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture) ?? "Empty";

    private int _reselected;

    // Correcting text by choosing the same date must not repeat the order calculation.
    private Task SetDeliveryDate(DateTime? date)
    {
        if (Mode != "default" && date == _draft.DeliveryDate)
        {
            _reselected++;
            return Task.CompletedTask;
        }
        _draft.DeliveryDate = date;
        return DateChanged();
    }

    // Simulate a delayed business calculation without applying its result to a new order.
    private async Task DateChanged()
    {
        _changes++;
        var draft = _draft;
        if (_pause)
        {
            _completion ??= new(TaskCreationOptions.RunContinuationsAsynchronously);
            await _completion.Task;
        }
        if (ReferenceEquals(_draft, draft))
            _completed++;
    }

    private void Finish()
    {
        _completion?.TrySetResult();
        _completion = null;
        _pause = false;
    }

    // Hold each vendor event separately to exercise the two callback paths.
    private Task CarrierBound()
    {
        _bindings++;
        return PauseText("binding");
    }

    private Task CarrierChanged(string value)
    {
        _vendorChanges++;
        return PauseText("change");
    }

    private Task PauseText(string stage)
    {
        if (_textPause != stage) return Task.CompletedTask;
        _textPause = "";
        _textCompletion = new(TaskCreationOptions.RunContinuationsAsynchronously);
        return _textCompletion.Task;
    }

    private void FinishText()
    {
        _textCompletion?.TrySetResult();
        _textCompletion = null;
    }

    private void Restore()
    {
        _draft = new(_saved with { }) { FixedText = _fixed.Text, FixedDate = _fixed.Date };
        _context = new(_draft);
        _status = "";
    }

    private void Replace()
    {
        _record++;
        _fixed = ("", null);
        _saved = new Order { DeliveryDate = _saved.DeliveryDate.AddDays(1) };
        Restore();
    }

    private void Submit(RecordOperation operation)
    {
        _submits++;
        Save(operation);
    }

    private void Save(RecordOperation operation)
    {
        if (!_context.Validate() || _draft.DeliveryDate is not { } date)
        {
            _status = "Correct the delivery date.";
            return;
        }
        // DataAnnotationsValidator validates the root draft on submit. Check
        // the nested EXP-005 order as well, including its quantity range.
        var errors = new List<ValidationResult>();
        if (!Validator.TryValidateObject(_draft.Data, new ValidationContext(_draft.Data), errors, true))
        {
            _status = errors[0].ErrorMessage ?? "Correct the order.";
            return;
        }
        _draft.Data.DeliveryDate = date;
        _saved = _draft.Data with { };
        _fixed = (_draft.FixedText, _draft.FixedDate);
        _saves++;
        _status = "Order saved.";
        _context.MarkAsUnmodified();
        operation.Accept();
    }

    private void Discard(RecordOperation operation)
    {
        Restore();
        operation.Accept();
    }

    private void Capture(string json)
    {
        _json = json;
        _writes++;
    }

    private Task Import() => _form.ReceiveAsync(PersonalizationJson.Read(_import), ++_revision);
    private Task Replay() => _form.ReceiveAsync(PersonalizationJson.Read(_json!), ++_revision);
    private Task Receive() => _form.ReceiveAsync(PersonalizationJson.Read("""
        {"version":1,"components":{"deliveryDate":{"widthPercent":40}}}
        """), ++_revision);
}
