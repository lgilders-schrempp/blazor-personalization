using Sivas.Personalization.Core;

namespace Sivas.Personalization.Blazor;

// One boundary per editable screen. A shared document alone cannot identify its owner.
internal sealed class ConfiguratorState
{
    private PersonalizationSession? _session;
    private SivasScreen? _screen;
    private object? _record;
    private ResolutionResult? _result;
    private bool _preview;
    internal long Version { get; private set; }
    internal string? Selected { get; private set; }
    private Dictionary<string, FieldOptions> _options = [];
    internal IEnumerable<FieldOptions> Fields => _options.Values;
    internal bool Interacting => _gesture != null;
    private object? _gesture;
    private string? _kind;
    internal FieldOptions? Selection { get; private set; }
    internal event Action? Changed;

    internal void Bind(PersonalizationSession session)
    {
        if (_session == session && _preview == session.IsPreviewing)
            return;
        _session = session;
        _preview = session.IsPreviewing;
        Clear();
    }

    private void Clear()
    {
        _screen = null;
        _record = null;
        _result = null;
        _options.Clear();
        _gesture = null;
        Selected = null;
        Selection = null;
        Version++;
    }

    internal void Detach(SivasScreen screen)
    {
        if (_screen != screen)
            return;
        Clear();
        Changed?.Invoke();
    }

    // A replacement marker read may be in flight while an empty destination or field
    // disappears. Withdraw every old target until its permissions can be presented together.
    internal void Suspend(SivasScreen screen, IEnumerable<SivasSection> sections)
    {
        if (_screen != screen)
            return;
        if (Selected != null && !sections.Where(s => s.IsAuthorized && s.IsVisible).SelectMany(s => s.Groups)
            .Where(g => g.IsAuthorized && g.IsVisible).SelectMany(g => g.Items)
            .Any(i => i.Owner.Id == Selected && i.Owner.IsAuthorized && i.Owner.IsVisible))
            Selected = null;
        if (_result == null)
            return;
        _result = null;
        Selection = null;
        _gesture = null;
        _options.Clear();
        Version++;
        Changed?.Invoke();
    }

    internal string? UnnamedHomeGroupKey(string fieldId) =>
        _options.TryGetValue(fieldId, out var field) && field.DefaultGroup == null
            ? _screen?.HomeGroupKey(fieldId) : null;

    internal void Present(SivasScreen screen, ResolutionResult result)
    {
        if (!_preview || screen.LayoutSession != _session)
            return;
        if (_screen == screen && _record == screen.EditSession && _result == result)
            return;
        if (_screen != screen || _record != screen.EditSession)
            Selected = null;
        _screen = screen;
        _record = screen.EditSession;
        _result = result;
        _gesture = null;
        _options = result.Layout.Sections.SelectMany(s => s.Groups).SelectMany(g => g.Items)
            .Where(item => item.IsVisible && item.Id != null).Select(item => screen.Inspect(item.Id!))
            .OfType<FieldOptions>().ToDictionary(field => field.Id, StringComparer.Ordinal);
        Selection = Selected == null ? null : _options.GetValueOrDefault(Selected);
        Selected = Selection?.Id;
        Version++;
        Changed?.Invoke();
    }

    // Each interaction owns one token. A late cancellation cannot unlock a later gesture.
    internal bool Begin(object owner, string id, string kind, long version)
    {
        if (Interacting || !IsCurrent(version) || !_options.TryGetValue(id, out var field))
            return false;
        bool allowed = kind switch
        {
            "resize" => field.CanResize,
            "move" => field.CanMove || field.CanReorder && field.Positions.Length > 1,
            _ => false
        };
        if (!allowed)
            return false;
        _kind = kind;
        _gesture = owner;
        Selected = id;
        Selection = field;
        Changed?.Invoke();
        return true;
    }

    internal void Cancel(object owner)
    {
        if (_gesture != owner)
            return;
        _gesture = null;
        Changed?.Invoke();
    }

    internal async Task<bool> CompleteAsync(object owner, long version, int delta, int automaticStart,
        string? group, int? position)
    {
        if (_gesture != owner)
            return false;
        try
        {
            if (!IsCurrent(version) || Selection is not { } field)
                return false;
            LayoutEdit edit;
            if (_kind == "resize")
            {
                decimal start = field.Width ?? automaticStart;
                decimal minimum = field.Minimum == 0 ? Math.Min(1, field.Maximum) : field.Minimum;
                decimal value = Math.Clamp(start + delta, minimum, field.Maximum);
                if (delta == 0 || value == field.Width)
                    return false;
                edit = new LayoutEdit.Width(value);
            }
            else if (group != null)
            {
                // Empty denotes the unnamed original group. Null is reserved for an in-place reorder.
                string? target = group.Length == 0 ? null : group;
                if (field.Group == target || !field.CanMove)
                    return false;
                edit = new LayoutEdit.Move(target, position);
            }
            else if (position != null && position != field.Order && field.Positions.Contains(position.Value))
                edit = new LayoutEdit.Position(position);
            else
                return false;
            var screen = _screen!;
            if (await screen.ApplyAsync(field.Id, edit) != null)
                return false;
            await screen.WaitForPresentationAsync();
            return _screen == screen;
        }
        finally
        {
            Cancel(owner);
        }
    }

    internal Task<string?> EditAsync(string id, long version, LayoutEdit edit) =>
        !Interacting && IsCurrent(version) && Selected == id && Selection != null
            ? _screen!.ApplyAsync(id, edit)
            : Task.FromResult<string?>("The layout changed. Select the field again.");

    internal bool IsCurrent(long version) => Version == version && _session?.IsPreviewing == true &&
        _screen?.ReadyForInput == true && _record == _screen.EditSession;

    internal void Select(string id, long version)
    {
        if (Interacting || !IsCurrent(version) || !_options.TryGetValue(id, out var field) || Selected == id)
            return;
        Selected = id;
        Selection = field;
        Version++;
        Changed?.Invoke();
    }
}
