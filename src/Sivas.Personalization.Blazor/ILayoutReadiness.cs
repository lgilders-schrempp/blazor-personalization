namespace Sivas.Personalization.Blazor;

// Optional application policy for incoming preferences. Calls and notifications
// run on the form's renderer. A reservation must be exclusive for this form.
public interface ILayoutReadiness
{
    // Signal a new opportunity after refusing a reservation.
    event Action? Ready;

    // Return null to defer. Until disposal, keep the application safe for
    // relayout, including while Blazor awaits browser work and presentation.
    IDisposable? TryReserve();
}
