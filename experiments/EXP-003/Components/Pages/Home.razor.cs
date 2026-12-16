using Microsoft.AspNetCore.Components;
using Microsoft.AspNetCore.Components.Forms;
using Microsoft.JSInterop;

namespace Experiment.Components.Pages;

public partial class Home : IAsyncDisposable
{
    private Order _order = new();
    private EditContext _context = default!;
    [Inject] private IJSRuntime JS { get; set; } = default!;
    private ElementReference _fields;
    private bool _ready;
    private IJSObjectReference? _guard;
    private Order _saved = new();
    private bool _saving, _checking, _busy, _failSave, _pauseSave, _unlock, _nextRecord, _disposed;
    private TaskCompletionSource? _pendingSave;
    private string _status = "Ready to edit";
    private bool Busy => !_ready || _checking || _busy || _saving;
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

    protected override async Task OnAfterRenderAsync(bool firstRender)
    {
        if (firstRender)
        {
            _guard = await JS.InvokeAsync<IJSObjectReference>("import", "./Components/Pages/Home.razor.js");
            if (_disposed)
            {
                await _guard.DisposeAsync();
                return;
            }
            await _guard.InvokeVoidAsync("watch", _fields);
            _ready = true;
            StateHasChanged();
        }
        if (_resumeAfterRender)
        {
            _resumeAfterRender = false;
            await _guard!.InvokeVoidAsync("release", _fields, true);
            _busy = false;
            StateHasChanged();
            return;
        }
        if (_unlock && !Busy)
        {
            _unlock = false;
            await _guard!.InvokeVoidAsync("release", _fields, false);
        }
    }

    private bool Clean => _ready && !_disposed && !_saving && _order == _saved &&
        !_context.IsModified() && !_context.GetValidationMessages().Any();

    private async Task<bool> TryLockCleanAsync()
    {
        if (!Clean || _guard == null || _busy || _checking)
            return false;
        var context = _context;
        _checking = true;
        try
        {
            if (!await _guard.InvokeAsync<bool>("tryLock", _fields, false))
                return false;
            _unlock = true;
            return Clean && context == _context;
        }
        finally
        {
            _checking = false;
        }
    }

    private void Stay() => _nextRecord = false;

    private async Task NextRecord()
    {
        if (Busy || _nextRecord)
            return;
        if (await TryLockCleanAsync())
            LoadNextRecord();
        else
            _nextRecord = true;
    }

    // Changing the editor or hiding a field must not discard unsaved input.
    private async Task ChangeFixtureAsync(Action change)
    {
        if (Busy || _nextRecord)
            return;
        if (await TryLockCleanAsync())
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
        _busy = true;
        ContinueAfterSaveOrDiscard();
    }

    // Only the explicit business Save path validates and commits an order.
    private async Task SaveAsync()
    {
        if (Busy || _guard == null)
            return;
        if (!_context.Validate())
        {
            Reject();
            return;
        }
        _busy = true;
        var context = _context;
        var candidate = _order with { };
        if (!await _guard.InvokeAsync<bool>("tryLock", _fields, true))
        {
            _busy = false;
            Reject();
            return;
        }
        // Input can change while the browser is acquiring the lock. A failed parse
        // leaves the model unchanged, so checking the model alone would admit it.
        if (_disposed || context != _context || candidate != _order || context.GetValidationMessages().Any())
        {
            _busy = false;
            _unlock = true;
            Reject();
            return;
        }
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
            _busy = false;
            _unlock = true;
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
        // Clear the browser flags after any replacement record has mounted.
        _resumeAfterRender = true;
    }

    private bool _resumeAfterRender;

    public async ValueTask DisposeAsync()
    {
        _disposed = true;
        _pendingSave?.TrySetResult();
        if (_guard != null)
        {
            try { await _guard.DisposeAsync(); }
            catch (JSDisconnectedException) { }
        }
    }

    private void QuantityChanged() => _quantityChanges++;
    private void VendorChanged(string _) => _vendorChanges++;
    private void CarrierChanged() => _carrierChanges++;
}
