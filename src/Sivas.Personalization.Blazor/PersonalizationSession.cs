using PreferencesDocument = Sivas.Personalization.Core.Personalization;

namespace Sivas.Personalization.Blazor;

// One mounted preference scope. The caller schedules changes and owns business readiness.
public sealed class PersonalizationSession(PreferencesDocument initial, Func<bool>? canPersonalize = null)
{
    private PreferencesDocument? _preview;
    private (SivasScreen Target, PreferencesDocument Layout)? _applying;
    internal SivasScreen? Screen { get; set; }
    public PreferencesDocument Accepted { get; private set; } = initial;
    public PreferencesDocument Current => _preview ??
        (_applying is { } change && change.Target == Screen ? change.Layout : Accepted);
    public bool IsPreviewing => _preview != null;

    // A standalone host supplies its own interaction boundary before requesting preview.
    public Task<bool> TryPreviewAsync(PreferencesDocument layout)
    {
        ArgumentNullException.ThrowIfNull(layout);
        if (_applying != null || (!IsPreviewing && canPersonalize?.Invoke() == false))
            return Task.FromResult(false);
        _preview = layout;
        return Task.FromResult(true);
    }

    public void FinishPreview(bool save)
    {
        if (save && _preview != null)
            Accepted = _preview;
        _preview = null;
    }

    // Reject competing changes immediately. Nothing is retained for a later exit.
    public async Task<bool> TryApplyLayoutAsync(PreferencesDocument layout)
    {
        ArgumentNullException.ThrowIfNull(layout);
        if (_applying != null || IsPreviewing || Screen is not { } screen)
            return false;
        // Keep the candidate local to this screen until it has actually been presented.
        _applying = (screen, layout);
        try
        {
            await screen.PresentLayoutAsync();
            if (Screen != screen || !screen.ReadyForInput) return false;
            Accepted = layout;
            return true;
        }
        finally { _applying = null; }
    }
}
