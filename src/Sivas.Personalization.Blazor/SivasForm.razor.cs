using Microsoft.AspNetCore.Components;
using Microsoft.AspNetCore.Components.Forms;
using Sivas.Personalization.Core;
using PreferencesDocument = Sivas.Personalization.Core.Personalization;

namespace Sivas.Personalization.Blazor;

// One mounted preference scope. Only layout operations enter the coordinator.
public partial class SivasForm
{
    [Parameter, EditorRequired] public EditContext EditContext { get; set; } = default!;
    [Parameter] public Func<bool>? CanPersonalize { get; set; }
    [Parameter] public EventCallback<PreferencesDocument> OnPreviewRefused { get; set; }
    [Parameter] public EventCallback<string> OnLayoutChanged { get; set; }
    [Parameter] public EventCallback<EditContext> OnSubmit { get; set; }
    [Parameter] public EventCallback<EditContext> OnValidSubmit { get; set; }
    [Parameter] public EventCallback<EditContext> OnInvalidSubmit { get; set; }
    [Parameter] public bool NoValidate { get; set; }
    [Parameter] public string? Label { get; set; }

    // Optional application content stays outside the locked business fields.
    [Parameter] public RenderFragment? Header { get; set; }
    [Parameter] public RenderFragment? Actions { get; set; }
    [Parameter] public RenderFragment? Presets { get; set; }
    [Parameter] public RenderFragment? Feedback { get; set; }
    [Parameter] public RenderFragment? Sidebar { get; set; }
    [Parameter] public EventCallback<ResolutionResult> OnResolved { get; set; }
    [Parameter] public EventCallback<string?> OnExportChanged { get; set; }

    private LayoutConfigurator? _editor;
    private EditContext? _context;
    private object? _save;
    private long _sequence, _lease;
    private bool _entering, _applying, _releasing, _unavailable;
    public override bool IsPersonalizing => !Disposed && (_entering || _lease != 0);
    public override bool IsBusy => !Ready || _entering || _applying || _releasing || (_lease != 0 && !IsPreviewing);
    protected internal override bool SavingLayout => _save != null;

    protected override void OnInitialized()
    {
        base.OnInitialized();
        Session = new(Initial ?? Defaults);
    }

    protected override void OnParametersSet()
    {
        if (_context == EditContext && _editor == Configurator) return;
        Generation++;
        _context = EditContext;
        _editor = Configurator;
        _save = null;
        _unavailable = false;
        if (IsPreviewing) EndPreview(false);
        ReplaceCommands(_editor != null);
    }

    public override async Task PreviewAsync(PreferencesDocument layout)
    {
        ArgumentNullException.ThrowIfNull(layout);
        if (Disposed || Commands == null || SavingLayout) return;
        if (IsBusy)
        {
            if (!Ready) Unavailable();
            return;
        }

        _unavailable = false;
        if (!IsPreviewing)
        {
            if (CanPersonalize?.Invoke() == false)
            {
                await OnPreviewRefused.InvokeAsync(layout);
                return;
            }

            // Mark entry synchronously, including the trip to the browser. The host
            // remains responsible for application work already in flight.
            var generation = Generation;
            var lease = ++_sequence;
            _entering = true;
            int result;
            try
            {
                result = await TryIsolateAsync(lease);
                if (result == 1) _lease = lease;
            }
            finally { _entering = false; }

            if (Disposed) return;
            if (generation != Generation)
            {
                StateHasChanged();
                return;
            }
            if (result == 2)
            {
                await OnPreviewRefused.InvokeAsync(layout);
                return;
            }
            if (result != 1)
            {
                Unavailable();
                return;
            }
        }
        await Session.TryPreviewAsync(layout);
        StateHasChanged();
    }

    private void Unavailable()
    {
        _unavailable = true;
        StateHasChanged();
    }

    protected internal override async Task FinishAsync(bool save)
    {
        if (!IsPreviewing || IsBusy || (save && SavingLayout)) return;
        string? json = null;
        if (save && OnLayoutChanged.HasDelegate)
        {
            if (Screen is not { } screen) return;
            var pending = _save = new object();
            var layout = Current;
            if (!Presented)
            {
                StateHasChanged();
                await screen.WaitForPresentationAsync();
            }
            if (_save != pending || Disposed) return;
            _save = null;
            if (!Presented || Screen != screen || Current != layout || (json = screen.ExportJson()) == null)
                return;
        }

        _save = null;
        EndPreview(save);
        ReplaceCommands(_editor != null);
        StateHasChanged();
        if (json != null) await OnLayoutChanged.InvokeAsync(json);
    }

    public override async ValueTask DisposeAsync()
    {
        _save = null;
        if (IsPreviewing) EndPreview(false);
        await base.DisposeAsync();
    }
}
