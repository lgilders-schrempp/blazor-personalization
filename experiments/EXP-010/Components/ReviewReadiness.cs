using Sivas.Personalization.Blazor;

namespace Experiment.Components;

// Layer 4 owns the safe point. The check-only variant deliberately leaves
// a window for a second Edit request while the browser is acquiring the lock.
public sealed class ReviewReadiness(bool checkOnly, Action changed, Action? released) : ILayoutReadiness
{
    private bool _review;
    public bool Reserved { get; private set; }
    public int Grants { get; private set; }
    public int Releases { get; private set; }
    public event Action? Ready;

    public void Presented()
    {
        _review = true;
        Ready?.Invoke();
    }

    public bool TryEdit()
    {
        if (Reserved) return false;
        _review = false;
        return true;
    }

    public void Invalidate() => _review = false;

    public IDisposable? TryReserve()
    {
        if (!_review || Reserved) return null;
        Reserved = !checkOnly;
        Grants++;
        changed();
        return new Reservation(() =>
        {
            Reserved = false;
            Releases++;
            released?.Invoke();
            changed();
        });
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
}
