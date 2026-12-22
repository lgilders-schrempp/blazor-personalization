using MvpFixtures;
using System.ComponentModel.DataAnnotations;
using Microsoft.AspNetCore.Components;
using Microsoft.AspNetCore.Components.Forms;
using Microsoft.JSInterop;
using Sivas.Personalization.Blazor;
using Sivas.Personalization.Core;

namespace Experiment.Components;

public enum PopupPolicy { Replace, Refuse, Protect }

public partial class BusinessForm : IAsyncDisposable
{
    [Parameter] public string Prefix { get; set; } = "";
    [Parameter] public PopupPolicy Policy { get; set; }
    [Parameter] public bool Lazy { get; set; }
    [Inject] private IJSRuntime JS { get; set; } = default!;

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
    private ElementReference _surface;
    private IJSObjectReference? _browser;
    private TaskCompletionSource? _presented, _pending;
    private int _number = 1, _changes, _reselected, _attempts, _saves;
    private bool _ready, _failed, _retry, _hold, _readOnly, _disposed;
    private string _status = "Editing", _outcome = "Success";

    protected override void OnInitialized()
    {
        _context = new(_draft);
        _ready = Policy == PopupPolicy.Replace;
    }

    protected override async Task OnAfterRenderAsync(bool firstRender)
    {
        _presented?.TrySetResult();
        if ((!firstRender && !_retry) || _disposed || _ready) return;
        _retry = false;
        try
        {
            await using var module = await JS.InvokeAsync<IJSObjectReference>("import",
                "./Components/BusinessForm.razor.js");
            if (_disposed) return;
            _browser = await module.InvokeAsync<IJSObjectReference>("connect", _surface,
                Policy == PopupPolicy.Protect);
            if (_disposed)
            {
                await Disconnect();
                return;
            }
            _ready = true;
        }
        catch (JSDisconnectedException) { return; }
        catch (JSException) { _failed = true; }
        if (!_disposed) StateHasChanged();
    }

    private void Retry()
    {
        _failed = false;
        _retry = true;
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

    // All submit routes run under DocumentForm's business lock. Wait for A's
    // replacement view before starting work. B also checks explicit Discard,
    // which intentionally bypasses the normal unsettled-input veto.
    private async Task Execute(RecordOperation operation, bool saving)
    {
        if (!_ready || _disposed) return;
        var draft = _draft;
        if (Policy == PopupPolicy.Refuse && await _browser!.InvokeAsync<bool>("active"))
        {
            _status = "Close the popup first";
            return;
        }
        if (!Current(draft) || (saving && !_context.Validate())) return;
        var outcome = _outcome;
        var snapshot = draft with { };
        try
        {
            if (Policy == PopupPolicy.Replace)
            {
                _readOnly = true;
                _presented = new(TaskCreationOptions.RunContinuationsAsynchronously);
                StateHasChanged();
                await _presented.Task;
                // The screen can present its new registrations after its parent.
                if (!Current(draft) || _form.Screen is not { } screen) return;
                await screen.WaitForPresentationAsync();
                if (!Current(draft) || screen != _form.Screen) return;
            }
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
            _pending = _presented = null;
            _readOnly = false;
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

    private async ValueTask Disconnect()
    {
        if (_browser is not { } browser) return;
        _browser = null;
        await using (browser)
            await browser.InvokeVoidAsync("dispose");
    }

    public async ValueTask DisposeAsync()
    {
        _disposed = true;
        _presented?.TrySetResult();
        _pending?.TrySetResult();
        try { await Disconnect(); }
        catch (JSDisconnectedException) { }
    }
}
