using Sivas.Personalization.Blazor;
using Sivas.Personalization.Core;

namespace Sivas.Personalization.Configurator;

// One boundary per editable screen. A shared document alone cannot identify its owner.
internal sealed class ConfiguratorState
{
    private LayoutEditorView? _view;
    private long _generation;
    private LayoutSnapshot? _snapshot;
    internal long Version { get; private set; }
    internal string? Selected { get; private set; }
    private Dictionary<string, FieldOptions> _options = [];
    internal IEnumerable<FieldOptions> Fields => _options.Values;
    private GestureMetadata? _metadata;
    internal GestureMetadata Metadata => _metadata ??= new(Fields);
    internal bool Interacting => _gesture != null;
    internal string? GestureError { get; private set; }
    private object? _gesture;
    private string? _kind;
    internal FieldOptions? Selection { get; private set; }
    internal event Action? Changed;

    internal void Bind(LayoutEditorView view)
    {
        if (_view == view)
            return;
        Unbind();
        _view = view;
        view.Changed += Refresh;
        Refresh();
    }

    internal void Unbind()
    {
        if (_view != null)
            _view.Changed -= Refresh;
        _view = null;
        _snapshot = null;
        _gesture = null;
        Selected = null;
    }

    // Never carry a selection into a different record or a revoked field.
    private void Refresh()
    {
        var view = _view!;
        if (_generation != view.Generation || Selected != null && !view.IsVisible(Selected))
            Selected = null;
        _generation = view.Generation;
        _snapshot = view.Current;
        _gesture = null;
        GestureError = null;
        _metadata = null;
        _options = _snapshot?.Fields.ToDictionary(field => field.Id, StringComparer.Ordinal) ?? [];
        Selection = Selected == null ? null : _options.GetValueOrDefault(Selected);
        Version++;
        Changed?.Invoke();
    }

    internal string? UnnamedHomeGroupKey(string fieldId) =>
        _options.TryGetValue(fieldId, out var field) && field.DefaultGroup == null
            ? _snapshot?.HomeGroupKey(fieldId) : null;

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
        GestureError = null;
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

    // The target identifies a destination group for moves or the last crossed limit for resizes.
    internal async Task<bool> CompleteAsync(object owner, long version, int delta, int automaticStart,
        string? target, int? position)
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
                decimal minimum = field.Minimum == 0 ? Math.Min(1, field.Maximum) : field.Minimum;
                decimal? start = target switch
                {
                    null => field.Width ?? automaticStart,
                    "minimum" => minimum,
                    "maximum" => field.Maximum,
                    _ => null
                };
                if (start == null) return false;
                // Opposite keys can cancel before submission. A current, unchanged
                // batch completes successfully without publishing a layout.
                if (target == null && delta == 0) return true;
                decimal value = Math.Clamp(start.Value + delta, minimum, field.Maximum);
                if (value == field.Width)
                    return false;
                edit = new LayoutEdit.Width(value);
            }
            else if (target != null)
            {
                // Empty denotes the unnamed original group. Null is reserved for an in-place reorder.
                string? group = target.Length == 0 ? null : target;
                if (field.Group == group || !field.CanMove)
                    return false;
                edit = new LayoutEdit.Move(group, position);
            }
            else if (position != null && position != field.Order && field.Positions.Contains(position.Value))
                edit = new LayoutEdit.Position(position);
            else
                return false;
            var snapshot = _snapshot!;
            var generation = _generation;
            if (await snapshot.ApplyAsync(field.Id, edit) is { } error)
            {
                if (_gesture == owner && IsCurrent(version)) GestureError = error;
                return false;
            }
            await snapshot.WaitForPresentationAsync();
            return _view != null && generation == _generation;
        }
        finally
        {
            Cancel(owner);
        }
    }

    internal Task<string?> EditAsync(string id, long version, LayoutEdit edit) =>
        !Interacting && IsCurrent(version) && Selected == id && Selection != null
            ? _snapshot!.ApplyAsync(id, edit)
            : Task.FromResult<string?>("The layout changed. Select the field again.");

    internal bool IsCurrent(long version) => Version == version && _snapshot?.CanEdit == true;

    internal void Select(string id, long version)
    {
        if (Interacting || !IsCurrent(version) || !_options.TryGetValue(id, out var field) || Selected == id)
            return;
        GestureError = null;
        Selected = id;
        Selection = field;
        Version++;
        Changed?.Invoke();
    }
}
