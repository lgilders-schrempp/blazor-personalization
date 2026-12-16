using Microsoft.AspNetCore.Components;
using Sivas.Personalization.Core;
using PreferencesDocument = Sivas.Personalization.Core.Personalization;

namespace Sivas.Personalization.Blazor;

// No registration, preferences or editor content is shared between screen instances.
public partial class SivasScreen : IDisposable
{
    [Parameter] public PreferencesDocument? Preferences { get; set; }
    [Parameter] public object? EditSession { get; set; }
    [Parameter] public EventCallback<ResolutionResult> OnResolved { get; set; }
    [Parameter, EditorRequired] public RenderFragment ChildContent { get; set; } = default!;

    public int DeclarationCount { get; private set; }
    public int ResolutionCount { get; private set; }
    public int RegisteredItems { get; private set; }

    private ScreenBatch _batch = default!;
    private LayoutDeclaration? _declaration;
    private PreferencesDocument? _applied;
    private ResolutionResult? _result;

    private bool _disposed;

    protected override void OnParametersSet() => _batch = new ScreenBatch(Refresh);

    private void Refresh(ScreenBatch sender)
    {
        if (_disposed || sender != _batch || !sender.Closed)
            return;

        _batch = new ScreenBatch(Refresh);
        StateHasChanged();
    }

    public void Dispose() => _disposed = true;

    protected override async Task OnAfterRenderAsync(bool firstRender)
    {
        // Only this pass can publish. Removed components have no entry in its fresh membership.
        var batch = _batch;
        if (batch.Closed)
            return;
        var nodes = batch.Close();
        bool changed = _declaration == null || !Matches(_declaration, nodes);
        if (changed)
        {
            _declaration = new LayoutDeclaration(nodes);
            RegisteredItems = nodes.Count(n => n.Kind == LayoutKind.Item);
            DeclarationCount++;
        }

        var preferences = Preferences ?? PreferencesDocument.Empty;
        bool resolve = changed || _result == null || preferences.SourceJson != _applied?.SourceJson;
        if (resolve)
        {
            _result = LayoutResolver.Resolve(_declaration!, preferences);
            _applied = preferences;
            ResolutionCount++;
        }

        var result = _result!;
        var layouts = result.Layout.Sections.ToDictionary(section => section.Key);
        foreach (var section in batch.Sections)
            section.Owner.Present(section, layouts.GetValueOrDefault(section.Node.Key), EditSession);

        if (!resolve)
            return;

        // Snapshot notifications before a callback can cause another render of the host.
        var notifications = batch.Sections.Select(section => (section.Owner.OnResolved, section.Node.Key)).ToArray();
        var notifyScreen = OnResolved;
        foreach (var (callback, key) in notifications)
        {
            if (callback.HasDelegate)
            {
                var layout = new ResolvedLayout(layouts.TryGetValue(key, out var local) ? [local] : []);
                await callback.InvokeAsync(new ResolutionResult(layout,
                    [.. result.Diagnostics.Where(diagnostic => diagnostic.SectionKey == key)]));
            }
        }
        await notifyScreen.InvokeAsync(result);
    }

    private static bool Matches(LayoutDeclaration previous, LayoutNode[] nodes)
    {
        if (previous.Entries.Length != nodes.Length)
            return false;
        for (int i = 0; i < nodes.Length; i++)
        {
            var a = previous.Entries[i];
            var b = nodes[i];
            if (a == b)
                continue;
            // An equivalent destination set may have been rebuilt during the parent's render.
            if (a.Layout?.AllowedContainers is not { } left || b.Layout?.AllowedContainers is not { } right ||
                !left.WithComparer(StringComparer.Ordinal).SetEquals(right) ||
                a != (b with { Layout = b.Layout with { AllowedContainers = left } }))
                return false;
        }
        return true;
    }
}
