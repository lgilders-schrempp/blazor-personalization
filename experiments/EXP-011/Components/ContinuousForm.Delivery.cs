using System.Diagnostics;
using Microsoft.AspNetCore.Components;
using Microsoft.JSInterop;
using Sivas.Personalization.Blazor;
using Preferences = Sivas.Personalization.Core.Personalization;

namespace Experiment.Components;

// Layer 4 offers a safe opportunity. The existing form retains the only
// preference queue and performs the final clean-record and browser checks.
public partial class ContinuousForm : ILayoutReadiness, IAsyncDisposable
{
    [Inject] private IJSRuntime JS { get; set; } = default!;
    private ElementReference _surface;
    private IJSObjectReference? _browser;
    private DotNetObjectReference<ContinuousForm>? _receiver;
    private Preferences? _latest;
    private long _received;
    private int _revision, _delivered, _grants, _releases;
    private string _latency = "—";
    private bool _pending, _bridge, _probe, _probing, _offered, _reserved, _disposed;
    public event Action? Ready;

    // A. A successful operation can retire the old inputs and detached panels.
    // Keep an outer inert surface across the business and layout leases.
    private void BusinessBoundary()
    {
        if (!_pending || _reserved) return;
        if (Policy == DeliveryPolicy.Interaction)
        {
            _probe = true;
            return;
        }
        if (Policy != DeliveryPolicy.Business) return;
        _context = new(_draft);
        _bridge = true;
        _offered = true;
        Ready?.Invoke();
    }

    private bool Unfinished => _pendingChange != null || _pendingSave != null ||
        _context.IsModified() || _context.GetValidationMessages().Any();

    // C. A click authorizes one delivery of the latest layout. A refusal
    // consumes the request, even if a later edit would allow delivery.
    private void RequestApply()
    {
        if (!_pending || _reserved || _probing) return;
        if (Unfinished || _form.IsBusy)
        {
            _status = "Finish editing before applying";
            return;
        }
        _probe = true;
    }

    IDisposable? ILayoutReadiness.TryReserve()
    {
        // Refusing a reservation must have no side effects. Probes originate
        // only from the application's own actions and interaction signals.
        if (_disposed || !_pending || _reserved || !_offered) return null;
        _offered = false;
        _reserved = true;
        _grants++;
        StateHasChanged();
        return new Reservation(Released);
    }

    private void Released()
    {
        _reserved = _bridge = false;
        _releases++;
        if (_disposed) return;
        if (ReferenceEquals(_form.Accepted, _latest))
        {
            _delivered = _revision;
            _pending = false;
            _probe = false;
            if (_status == "Finish editing before applying") _status = "Editing";
            _latency = $"{Stopwatch.GetElapsedTime(_received).TotalMilliseconds:F0} ms";
        }
        else if (Policy == DeliveryPolicy.Business)
        {
            // A refused lease consumes this opportunity. Wait for another boundary.
            _status = "Waiting for a business boundary";
        }
        StateHasChanged();
    }

    private sealed class Reservation(Action release) : IDisposable
    {
        private Action? _release = release;
        public void Dispose()
        {
            var end = _release;
            _release = null;
            end?.Invoke();
        }
    }

    [JSInvokable]
    public void InteractionEnded()
    {
        if (_disposed || !_pending || _reserved || Policy != DeliveryPolicy.Interaction) return;
        _probe = true;
        StateHasChanged();
    }

    private bool _browserHeld;
    protected override async Task OnAfterRenderAsync(bool firstRender)
    {
        if (_disposed || Policy == DeliveryPolicy.Business || _probing) return;
        _probing = true;
        var attempted = false;
        try
        {
            if (_browserHeld && !_reserved)
            {
                // A competing edit may have made the framework decline our offer.
                _offered = _browserHeld = false;
                await _browser!.InvokeVoidAsync("release");
            }
            if (!_probe || !_pending || _disposed || _reserved) return;
            _probe = false;
            if (Unfinished) return;
            attempted = true;
            var revision = _revision;
            var record = _number;
            if (_browser == null)
            {
                await using var module = await JS.InvokeAsync<IJSObjectReference>("import",
                    "./Components/ContinuousForm.razor.js");
                if (_disposed) return;
                _receiver ??= DotNetObjectReference.Create(this);
                _browser = await module.InvokeAsync<IJSObjectReference>("connect", _surface, _receiver,
                    Policy == DeliveryPolicy.Interaction);
                if (_disposed)
                {
                    await DisconnectAsync();
                    return;
                }
            }

            _browserHeld = await _browser.InvokeAsync<bool>("hold");
            if (_disposed) return;
            if (!_browserHeld || record != _number || (Policy == DeliveryPolicy.Explicit &&
                (revision != _revision || Unfinished || _form.IsBusy)))
            {
                if (Policy == DeliveryPolicy.Explicit || _status == "Editing")
                    _status = "Finish editing before applying";
                return;
            }
            _offered = true;
            Ready?.Invoke();
        }
        catch (JSDisconnectedException) { return; }
        catch (JSException)
        {
            _status = "Browser readiness unavailable";
        }
        finally
        {
            _probing = false;
            if (!_disposed && (attempted || (_probe && _pending && !_reserved))) StateHasChanged();
        }
    }

    private async ValueTask DisconnectAsync()
    {
        if (_browser is not { } browser) return;
        _browser = null;
        await using (browser)
            await browser.InvokeVoidAsync("dispose");
    }

    public async ValueTask DisposeAsync()
    {
        _disposed = true;
        _pendingSave?.TrySetResult();
        _pendingChange?.TrySetResult();
        try { await DisconnectAsync(); }
        catch (JSDisconnectedException) { }
        finally { _receiver?.Dispose(); }
    }
}
