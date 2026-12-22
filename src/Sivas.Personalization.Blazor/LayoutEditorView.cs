using System.Collections.Immutable;
using Sivas.Personalization.Core;

namespace Sivas.Personalization.Blazor;

// Published after resolution. A standalone host can bind its own guarded session.
public sealed class LayoutEditorView(PersonalizationSession session)
{
    private SivasScreen? _screen;
    private object? _record;
    private ResolutionResult? _result;
    private bool _preview;
    private HashSet<string>? _remaining;

    // Standalone hosts control their own session. Integrated tools share the toolbar's gate.
    internal LayoutCommands? Commands { get; init; }
    public event Action? Changed;
    public LayoutSnapshot? Current { get; private set; }
    public long Generation { get; private set; }

    public bool IsVisible(string id) => Current?.Layout.Sections.Any(s =>
        s.Groups.Any(g => g.Items.Any(i => i.Id == id && i.IsVisible))) ?? _remaining?.Contains(id) == true;

    internal void Present(SivasScreen screen, ResolutionResult result)
    {
        if (screen.Session != session)
            return;
        if (_screen != screen || _record != screen.EditSession)
            Generation++;
        else if (_result == result && _preview == session.IsPreviewing)
            return;
        _screen = screen;
        _record = screen.EditSession;
        _result = result;
        _preview = session.IsPreviewing;
        _remaining = null;
        Current = new(this, screen, result.Layout);
        Changed?.Invoke();
    }

    // Withdraw targets during asynchronous registration. Retain selection only
    // for fields still present, visible and authorized in the new declaration.
    internal void Suspend(SivasScreen screen, IEnumerable<SivasSection> sections)
    {
        if (_screen != screen)
            return;
        _remaining = sections.Where(s => s.IsAuthorized && s.IsVisible).SelectMany(s => s.Groups)
            .Where(g => g.IsAuthorized && g.IsVisible).SelectMany(g => g.Items)
            .Where(i => i.Owner.Id != null && i.Owner.IsAuthorized && i.Owner.IsVisible)
            .Select(i => i.Owner.Id!).ToHashSet(StringComparer.Ordinal);
        Withdraw();
    }

    internal void Detach(SivasScreen? screen)
    {
        if (_screen != screen)
            return;
        _screen = null;
        _record = null;
        _remaining = null;
        Generation++;
        Withdraw();
    }

    private void Withdraw()
    {
        _result = null;
        Current = null;
        Changed?.Invoke();
    }
}

// A command against a previous publication can never affect a newer one.
public sealed class LayoutSnapshot
{
    private readonly LayoutEditorView _view;
    private readonly SivasScreen _screen;
    private readonly object? _record;
    private readonly bool _preview;

    internal LayoutSnapshot(LayoutEditorView view, SivasScreen screen, ResolvedLayout layout)
    {
        _view = view;
        _screen = screen;
        _record = screen.EditSession;
        _preview = screen.Session!.IsPreviewing;
        Layout = layout;
        _fields = screen.FieldOptions();
    }

    public ResolvedLayout Layout { get; }
    private readonly Lazy<ImmutableArray<FieldOptions>> _fields;
    public ImmutableArray<FieldOptions> Fields => _fields.Value;
    public bool CanEdit => _preview && _view.Current == this && _view.Commands?.Busy != true &&
        _screen.ReadyForInput &&
        _screen.Session?.IsPreviewing == true && _record == _screen.EditSession;

    public string? HomeGroupKey(string id) => _view.Current == this && _view.IsVisible(id) ? _screen.HomeGroupKey(id) : null;

    public Task<string?> ApplyAsync(string id, LayoutEdit edit) =>
        CanEdit && _view.IsVisible(id) ? _screen.ApplyAsync(id, edit)
            : Task.FromResult<string?>("The layout changed. Select the field again.");

    public Task WaitForPresentationAsync() => _screen.WaitForPresentationAsync();
}
