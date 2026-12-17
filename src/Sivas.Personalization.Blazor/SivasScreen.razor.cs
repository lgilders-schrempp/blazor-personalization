using Microsoft.AspNetCore.Components;
using Microsoft.AspNetCore.Components.Forms;
using Microsoft.JSInterop;
using Sivas.Personalization.Core;
using PreferencesDocument = Sivas.Personalization.Core.Personalization;

namespace Sivas.Personalization.Blazor;

// No registration, preferences or editor content is shared between screen instances.
public partial class SivasScreen : IAsyncDisposable
{
    [Parameter] public PreferencesDocument? Preferences { get; set; }
    [Parameter] public PersonalizationSession? LayoutSession { get; set; }
    internal PersonalizationSession? Session => Owner?.Session ?? LayoutSession;
    [CascadingParameter] internal ConfiguratorState? Configurator { get; set; }
    [CascadingParameter(Name = "BusinessRegion")] private SivasPersonalization? Owner { get; set; }
    [CascadingParameter] private EditContext? Form { get; set; }
    [Parameter] public object? EditSession { get; set; }
    [Parameter] public EventCallback<ResolutionResult> OnResolved { get; set; }
    [Parameter] public EventCallback<string?> OnExportChanged { get; set; }
    [Parameter, EditorRequired] public RenderFragment ChildContent { get; set; } = default!;

    // Empty preferences and an unreadable null document share the same source but
    // have different diagnostics. A repeated read of either should still be a no-op.
    public bool Displays(PreferencesDocument preferences) =>
        _applied != null && (_applied == preferences ||
            _applied.SourceJson == preferences.SourceJson && _applied.Diagnostics.SequenceEqual(preferences.Diagnostics) &&
            _applied.Components.SequenceEqual(preferences.Components));

    internal bool ReadyForInput => !_disposed && _presentedRevision == _registry.Revision &&
        Session != null && Displays(Session.Current);

    // Null withdraws a previous download while its declaration is being replaced.
    public string? ExportJson() => _disposed || _exportSuspended || _declaration == null || _applied == null
        ? null : PersonalizationJson.Write(_declaration, _applied);

    internal string? HomeGroupKey(string fieldId) =>
        _declaration?.Entries.FirstOrDefault(node => node.Id == fieldId)?.ParentKey;

    internal FieldOptions? Inspect(string id) =>
        LayoutEditor.Inspect(_declaration!, _applied!, id, _result);

    // Reuse the normal publication path. Candidate resolutions never trigger callbacks.
    internal async Task<string?> ApplyAsync(string id, LayoutEdit edit)
    {
        var outcome = LayoutEditor.Apply(_declaration!, _applied!, id, edit, _result);
        if (outcome.Error != null || Displays(outcome.Preferences))
            return outcome.Error;
        if (Session?.IsPreviewing != true || !await Session.TryPreviewAsync(outcome.Preferences))
            return "The layout is no longer being edited.";
        _registry.Invalidate();
        return null;
    }

    public int DeclarationCount { get; private set; }
    public int ResolutionCount { get; private set; }
    public int RegisteredItems { get; private set; }

    [Inject] private IJSRuntime JS { get; set; } = default!;

    private ScreenRegistry _registry = default!;
    private DotNetObjectReference<ScreenRegistry> _reference = default!;
    private Task<IJSObjectReference>? _reader;
    private Task<int[]>? _order;
    private long _orderRevision;
    private long _presentedRevision = -1;
    private TaskCompletionSource? _presentation;
    private readonly Queue<Func<Task>> _notifications = [];
    private bool _notifying;
    private bool _exportSuspended;
    private LayoutDeclaration? _declaration;
    private PreferencesDocument? _applied;
    private ResolutionResult? _result;
    private EditContext? _boundForm;
    private PersonalizationSession? _boundSession;
    private bool _disposed;

    protected override void OnInitialized()
    {
        _registry = new ScreenRegistry(Refresh);
        _reference = DotNetObjectReference.Create(_registry);
    }

    protected override void OnParametersSet()
    {
        if (Session != null && Preferences != null)
            throw new InvalidOperationException("Supply either LayoutSession or Preferences on a screen.");
        // A replacement session would let an editable host bypass the clean-entry guard.
        if (Form != null && Form == _boundForm)
        {
            if (Session != _boundSession)
                throw new InvalidOperationException("Keep the same LayoutSession for the lifetime of an EditContext.");
            if (Session == null && _applied != null && !Displays(Preferences ?? PreferencesDocument.Empty))
                throw new InvalidOperationException("Use a guarded LayoutSession to change preferences in an EditForm.");
        }
        if (Owner != null)
            Owner.Screen = this;
        _boundForm = Form;
        _boundSession = Session;
        _registry.Begin();
    }

    // A structural change can replace editors without changing JSON or raising OnResolved.
    // Wait for the latest registration pass, including any pass that supersedes a pending read.
    public async Task WaitForPresentationAsync()
    {
        while (!_disposed && _presentedRevision != _registry.Revision)
            await (_presentation ??= new(TaskCreationOptions.RunContinuationsAsynchronously)).Task;
    }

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
        if (Owner?.Screen == this)
            Owner.Screen = null;
        Configurator?.Detach(this);
        _presentation?.TrySetResult();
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

    private async Task<int[]> ReadOrderAsync(ElementReference[] markers, long version)
    {
        _reader ??= CreateReaderAsync();
        var reader = await _reader;
        if (_disposed || version != _registry.OrderRevision)
            return [];

        var order = await reader.InvokeAsync<int[]>("read", markers, version);
        if (_disposed || version != _registry.OrderRevision)
            return [];
        if (!order.Order().SequenceEqual(Enumerable.Range(0, markers.Length)))
            throw new InvalidOperationException("The screen did not return every declaration marker exactly once.");
        return order;
    }

    protected override async Task OnAfterRenderAsync(bool firstRender)
    {
        if (_disposed || !_registry.Collecting)
            return;
        var revision = _registry.Revision;
        var entries = _registry.Close();
        // The registry lists keep their positions until membership changes. Cache the
        // permutation only, sharing an in-flight read across ordinary parameter updates.
        if (_order == null || _orderRevision != _registry.OrderRevision)
        {
            _orderRevision = _registry.OrderRevision;
            _order = ReadOrderAsync(entries.Select(entry => entry.Marker).ToArray(), _orderRevision);
        }

        var pending = _order;
        if (!pending.IsCompletedSuccessfully && _declaration != null)
        {
            Configurator?.Suspend(this, _registry.Sections);
            if (!_exportSuspended)
            {
                _exportSuspended = true;
                await OnExportChanged.InvokeAsync(null);
            }
        }
        int[] order;
        try
        {
            order = await pending;
        }
        catch (JSDisconnectedException)
        {
            if (_order == pending)
            {
                _order = null;
                if (_reader?.IsFaulted == true)
                    _reader = null;
            }
            return;
        }

        // Only the latest pass can publish, always using its own current metadata.
        if (_disposed || revision != _registry.Revision || pending != _order)
            return;
        await PublishAsync(order.Select(index => entries[index].Node).ToArray(), revision);
    }

    private async Task PublishAsync(LayoutNode[] nodes, long revision)
    {
        bool changed = _declaration == null || !Matches(_declaration, nodes);
        if (changed)
        {
            _declaration = new LayoutDeclaration(nodes);
            RegisteredItems = nodes.Count(n => n.Kind == LayoutKind.Item);
            DeclarationCount++;
        }

        var preferences = Session?.Current ?? Preferences ?? PreferencesDocument.Empty;
        bool resolve = changed || _result == null || !Displays(preferences);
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

        // Queue all outlet updates before allowing the host to send its browser unlock.
        _presentedRevision = revision;
        Configurator?.Present(this, result);
        _presentation?.TrySetResult();
        _presentation = null;

        // A remount may restore the same declaration without another resolution callback.
        bool publishExport = _exportSuspended || resolve;
        _exportSuspended = false;
        var export = publishExport && OnExportChanged.HasDelegate
            ? OnExportChanged.InvokeAsync(ExportJson()) : Task.CompletedTask;
        // Enqueue the resolution before awaiting a potentially asynchronous export consumer.
        var notification = resolve ? NotifyAsync(sections, layouts, result) : Task.CompletedTask;
        await Task.WhenAll(export, notification);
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
