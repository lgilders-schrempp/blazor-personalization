using Microsoft.AspNetCore.Components;
using Microsoft.JSInterop;
using Sivas.Personalization.Core;
using PreferencesDocument = Sivas.Personalization.Core.Personalization;

namespace Sivas.Personalization.Blazor;

// No registration, preferences or editor content is shared between screen instances.
public partial class SivasScreen : IAsyncDisposable
{
    [Parameter] public PreferencesDocument? Preferences { get; set; }
    [Parameter] public object? EditSession { get; set; }
    [Parameter] public EventCallback<ResolutionResult> OnResolved { get; set; }
    [Parameter, EditorRequired] public RenderFragment ChildContent { get; set; } = default!;

    public int DeclarationCount { get; private set; }
    public int ResolutionCount { get; private set; }
    public int RegisteredItems { get; private set; }

    [Inject] private IJSRuntime JS { get; set; } = default!;

    private ScreenRegistry _registry = default!;
    private DotNetObjectReference<ScreenRegistry> _reference = default!;
    private Task<IJSObjectReference>? _reader;
    private readonly Queue<Func<Task>> _notifications = [];
    private bool _notifying;
    private LayoutDeclaration? _declaration;
    private PreferencesDocument? _applied;
    private ResolutionResult? _result;
    private bool _disposed;

    protected override void OnInitialized()
    {
        _registry = new ScreenRegistry(Refresh);
        _reference = DotNetObjectReference.Create(_registry);
    }

    protected override void OnParametersSet() => _registry.Begin();

    private void Refresh()
    {
        if (!_disposed)
            StateHasChanged();
    }

    private async Task<IJSObjectReference> CreateReaderAsync()
    {
        await using var module = await JS.InvokeAsync<IJSObjectReference>("import",
            "./_content/Sivas.Personalization.Blazor/SivasScreen.razor.js");
        return await module.InvokeAsync<IJSObjectReference>("createReader", _reference);
    }

    public async ValueTask DisposeAsync()
    {
        _disposed = true;
        _notifications.Clear();
        try
        {
            if (_reader == null)
                return;
            await using var reader = await _reader;
            await reader.InvokeVoidAsync("disconnect");
        }
        catch (JSDisconnectedException)
        {
            // The browser has already gone away.
        }
        finally
        {
            _reference.Dispose();
        }
    }

    protected override async Task OnAfterRenderAsync(bool firstRender)
    {
        if (_disposed || !_registry.Collecting)
            return;
        var revision = _registry.Revision;
        var entries = _registry.Close();
        int[] order;
        try
        {
            _reader ??= CreateReaderAsync();
            var reader = await _reader;
            if (_disposed || revision != _registry.Revision)
                return;
            order = await reader.InvokeAsync<int[]>("read", entries.Select(e => e.Marker).ToArray());
        }
        catch (JSDisconnectedException)
        {
            return;
        }

        // A newer render may have replaced or removed a declaration during either browser call.
        if (_disposed || revision != _registry.Revision)
            return;
        if (!order.Order().SequenceEqual(Enumerable.Range(0, entries.Length)))
            throw new InvalidOperationException("The screen did not return every declaration marker exactly once.");
        await PublishAsync(order.Select(index => entries[index].Node).ToArray());
    }

    private async Task PublishAsync(LayoutNode[] nodes)
    {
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
        var owners = _registry.Sections.ToDictionary(section => section.Key);
        var sections = nodes.Where(n => n.Kind == LayoutKind.Section).Select(n => owners[n.Key]).ToArray();
        foreach (var section in sections)
            section.Present(layouts.GetValueOrDefault(section.Key), EditSession);

        if (resolve)
            await NotifyAsync(sections, layouts, result);
    }

    // Present new layouts immediately. Deliver complete callback sets in resolution order,
    // even when an earlier section awaits application code that causes another render.
    private async Task NotifyAsync(SivasSection[] sections, Dictionary<string, ResolvedSection> layouts,
        ResolutionResult result)
    {
        var notifications = sections.Select(section => (section, section.OnResolved, section.Key)).ToArray();
        var notifyScreen = OnResolved;
        _notifications.Enqueue(async () =>
        {
            foreach (var (section, callback, key) in notifications)
            {
                if (!callback.HasDelegate || !_registry.Sections.Contains(section))
                    continue;
                var layout = new ResolvedLayout(layouts.TryGetValue(key, out var local) ? [local] : []);
                await callback.InvokeAsync(new ResolutionResult(layout,
                    [.. result.Diagnostics.Where(diagnostic => diagnostic.SectionKey == key)]));
                if (_disposed)
                    return;
            }
            await notifyScreen.InvokeAsync(result);
        });
        if (_notifying)
            return;
        _notifying = true;
        try
        {
            while (_notifications.TryDequeue(out var notify))
                await notify();
        }
        finally
        {
            _notifying = false;
        }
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
