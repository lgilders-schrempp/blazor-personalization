namespace Sivas.Personalization.Blazor;

// Optional application policy for every runtime layout change. Calls and notifications
// run on the form's renderer. A reservation must be exclusive for this form.
public interface ILayoutReadiness
{
    // Retry only waiting incoming preferences. Interactive requests are never replayed.
    event Action? Ready;

    // Return null to refuse entry or defer delivery. Until disposal, keep the application safe for
    // relayout, including while Blazor awaits browser work and presentation.
    IDisposable? TryReserve();
}
