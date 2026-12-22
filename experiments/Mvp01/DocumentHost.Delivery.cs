using Microsoft.AspNetCore.Components;

using Sivas.Personalization.Blazor;
namespace MvpFixtures;

public partial class DocumentHost
{
    [Parameter] public ILayoutReadiness? LayoutReadiness { get; set; }

    private ILayoutReadiness? _readiness;
    private sealed record Reservation(long PolicyVersion, long Generation, IDisposable Handle);
    private Reservation? _reservation;
    private long _policyVersion;
    internal bool NavigationDeferred { get; private set; }

    private void BindReadiness()
    {
        if (ReferenceEquals(_readiness, LayoutReadiness)) return;
        if (_readiness != null)
            _readiness.Ready -= EditorsSettled;
        _readiness = LayoutReadiness;
        _policyVersion++;
        if (_readiness != null)
            _readiness.Ready += EditorsSettled;
        if (Deferred != null) _waitingForReadiness = true;
    }

    // Save, preview exit and record navigation can also reach the session's
    // queue. A business lock alone cannot grant application readiness.
    private bool CanDeliver() => !_disposed && (_reservation == null
        ? _readiness == null
        : _reservation.PolicyVersion == _policyVersion && _reservation.Generation == Generation);

    // Normal delivery reserves before acquiring the browser lock. A confirmed
    // navigation already holds it and must settle the queue before unmounting.
    private bool TryReserveDelivery()
    {
        if (_reservation != null || _readiness == null) return CanDeliver();
        var version = _policyVersion;
        var generation = Generation;
        var handle = _readiness.TryReserve();
        if (handle == null) return false;
        _reservation = new(version, generation, handle);
        return CanDeliver();
    }

    private async Task<bool> PrepareDepartureAsync()
    {
        if (Deferred == null) return true;
        if (CanCheckRecord && TryReserveDelivery())
        {
            _committed = true;
            await Session.RetryDeferredAsync();
        }
        NavigationDeferred = Deferred != null;
        return !NavigationDeferred;
    }

    private async Task RetryDeliveryAsync()
    {
        if (_disposed || Deferred == null || _reservation != null) return;
        if (_release || !CanStart(Transition.Delivery) || !CanCheckRecord)
        {
            _waitingForReadiness = true;
            return;
        }

        _waitingForReadiness = false;
        if (!TryReserveDelivery())
        {
            ReleaseReservation();
            return;
        }

        try
        {
            // Reserve before the browser round trip. A newer revision can
            // replace the queued snapshot while this request is in flight.
            await Session.RetryDeferredAsync();
        }
        finally
        {
            // A successful lease is released after presentation in OnAfterRender.
            if (_lease == 0 || _disposed)
                ReleaseReservation();
        }
    }

    private void ReleaseReservation()
    {
        var reservation = _reservation;
        _reservation = null;
        reservation?.Handle.Dispose();
    }
}
