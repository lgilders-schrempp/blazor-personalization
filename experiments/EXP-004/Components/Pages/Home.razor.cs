using Microsoft.AspNetCore.Components.Forms;

namespace Experiment.Components.Pages;

public partial class Home : IDisposable
{
    private Order _order = new();
    private EditContext _context = default!;
    private Order _saved = new();
    private bool _saving, _failSave, _pauseSave, _nextRecord, _disposed;
    private TaskCompletionSource? _pendingSave;
    private string _status = "Ready to edit";
    private bool Busy => _saving;
    private string Mode => _saving ? "Saving" : _nextRecord ? "Unsaved changes" : "Editing";
    private int _quantityChanges, _carrierChanges;
    private int _vendorChanges, _numberMounts;

    // Blazor captures a component reference only when a new number editor mounts.
    private InputNumber<int> NumberEditor
    {
        set
        {
            _numberMounts++;
            StateHasChanged();
        }
    }
    private int _submitted, _blocked, _record = 1;
    private bool _vendor, _hideCarrier, _denyCarrier;
    private bool _hidden, _hideCustomer, _revoked, _readOnly;
    private string RecordName => $"SO-{2047 + _record}";

    protected override void OnInitialized()
    {
        _context = new EditContext(_order);
        _saved = _order with { };
    }

    private bool Clean => !_saving && _order == _saved && !_context.IsModified() &&
        !_context.GetValidationMessages().Any();

    private void Stay() => _nextRecord = false;

    private void NextRecord()
    {
        if (Busy || _nextRecord)
            return;
        if (Clean)
            LoadNextRecord();
        else
            _nextRecord = true;
    }

    // Changing the editor or hiding a field must not discard unsaved input.
    private void ChangeFixture(Action change)
    {
        if (Busy || _nextRecord)
            return;
        if (Clean)
            change();
        else
            _status = "Finish editing the order before changing the example.";
    }

    private void LoadNextRecord()
    {
        _record++;
        _saved = new Order { Quantity = 7 + _record, Carrier = $"Carrier {_record}" };
        RestartEditing();
        _status = "New order";
    }

    private void RestartEditing()
    {
        _order = _saved with { };
        _context = new EditContext(_order);
        _numberMounts = 0;
        _quantityChanges = _carrierChanges = _vendorChanges = 0;
    }

    private void Discard()
    {
        if (Busy || !_nextRecord)
            return;
        ContinueAfterSaveOrDiscard();
    }

    // Only the explicit business Save path validates and commits an order.
    private async Task SaveAsync()
    {
        if (Busy)
            return;
        if (!_context.Validate())
        {
            Reject();
            return;
        }
        var context = _context;
        var candidate = _order with { };
        _saving = true;
        if (_pauseSave)
        {
            _pendingSave = new(TaskCreationOptions.RunContinuationsAsynchronously);
            StateHasChanged();
            await _pendingSave.Task;
            _pendingSave = null;
        }
        _saving = false;
        if (_disposed || context != _context)
            return;
        if (_failSave || candidate != _order || context.GetValidationMessages().Any())
        {
            _status = "Save failed. Your changes are still here.";
            Stay();
            return;
        }
        _saved = candidate;
        _context.MarkAsUnmodified();
        _submitted++;
        _status = $"Submitted {RecordName} · {_order.Quantity} units · {_order.Carrier}";
        ContinueAfterSaveOrDiscard();
    }

    private void Reject()
    {
        _blocked++;
        _status = "Correct the highlighted fields";
        Stay();
    }

    private void ContinueAfterSaveOrDiscard()
    {
        if (_nextRecord)
            LoadNextRecord();
        Stay();
    }

    public void Dispose()
    {
        _disposed = true;
        _pendingSave?.TrySetResult();
    }

    private void QuantityChanged() => _quantityChanges++;
    private void VendorChanged(string _) => _vendorChanges++;
    private void CarrierChanged() => _carrierChanges++;
}
