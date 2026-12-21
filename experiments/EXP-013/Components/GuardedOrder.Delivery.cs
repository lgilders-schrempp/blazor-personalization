using Sivas.Personalization.Blazor;
using Sivas.Personalization.Core;

namespace Experiment.Components;

// This optional policy controls when an update is welcome, independently of popup safety.
// Use EXP-011's business boundary only after a successful operation.
public partial class GuardedOrder : ILayoutReadiness
{
    public event Action? Ready;
    private bool _waiting, _bridge, _offered;
    private long _revision;
    private Personalization? _requested;
    private static readonly Personalization DateLayout = PersonalizationJson.Read("""
        {"version":1,"components":{"deliveryDate":{"container":"dispatch","widthPercent":40}}}
        """);

    private static readonly Personalization CarrierLayout = PersonalizationJson.Read("""
        {"version":1,"components":{"carrier":{"container":"dispatch","widthPercent":35}}}
        """);

    private Task Receive(Personalization layout)
    {
        // An identical snapshot is already accepted. No reservation will follow.
        _waiting = Boundary && (_waiting || !ReferenceEquals(_form.Accepted, layout));
        _requested = layout;
        return _form.ReceiveAsync(layout, ++_revision);
    }

    private void BusinessBoundary()
    {
        // Save from a dirty-entry prompt continues straight into preview.
        // Leave the tools usable and wait for a separate business transition.
        if (!_waiting || _form.Pending) return;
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

    private sealed class Reservation(GuardedOrder owner) : IDisposable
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
