using Sivas.Personalization.Blazor;
using Sivas.Personalization.Core;

namespace Experiment.Components;

// Keep incoming delivery independent of the three business policies.
// Use EXP-011's business boundary only after a successful operation.
public partial class BusinessForm : ILayoutReadiness
{
    public event Action? Ready;
    private bool _waiting, _bridge, _offered;
    private long _revision;
    private Personalization? _requested;

    private Task Receive()
    {
        _waiting = true;
        _requested = PersonalizationJson.Read("""
            {"version":1,"components":{"deliveryDate":{"container":"dispatch","widthPercent":40}}}
            """);
        return _form.ReceiveAsync(_requested, ++_revision);
    }

    private void BusinessBoundary()
    {
        if (!_waiting) return;
        _context = new(_draft);
        _bridge = _offered = true;
        Ready?.Invoke();
    }

    IDisposable? ILayoutReadiness.TryReserve()
    {
        if (!_offered || _disposed) return null;
        _offered = false;
        return new Reservation(this);
    }

    private sealed class Reservation(BusinessForm owner) : IDisposable
    {
        public void Dispose()
        {
            owner._bridge = false;
            if (owner._disposed) return;
            owner._waiting = !ReferenceEquals(owner._form.Accepted, owner._requested);
            owner.StateHasChanged();
        }
    }
}
