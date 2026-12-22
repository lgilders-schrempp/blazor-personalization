using Microsoft.AspNetCore.Components;
using Microsoft.AspNetCore.Components.Forms;
using Sivas.Personalization.Core;
using PreferencesDocument = Sivas.Personalization.Core.Personalization;

using Sivas.Personalization.Blazor;
namespace MvpFixtures;

// One form, with optional layout editing. The owner survives a keyed
// EditForm replacement and remains the only authority for guarded transitions.
public partial class DocumentForm
{
    private DocumentHost _owner = default!;

    [Parameter, EditorRequired] public object RecordKey { get; set; } = default!;
    [Parameter, EditorRequired] public EditContext EditContext { get; set; } = default!;
    [Parameter, EditorRequired] public RenderFragment ChildContent { get; set; } = default!;
    [Parameter] public Func<bool>? IsDirty { get; set; }
    [Parameter] public Func<bool>? IsSaving { get; set; }
    [Parameter] public EventCallback<RecordOperation> OnSave { get; set; }
    [Parameter] public EventCallback<RecordOperation> OnDiscard { get; set; }
    [Parameter] public EventCallback<DirtyResolution> OnResolveDirty { get; set; }
    [Parameter] public ILayoutReadiness? LayoutReadiness { get; set; }
    [Parameter] public LayoutConfigurator? Configurator { get; set; }
    [Parameter] public PreferencesDocument? Initial { get; set; }
    [Parameter] public PreferencesDocument Defaults { get; set; } = PreferencesDocument.Empty;
    [Parameter] public EventCallback<string> OnLayoutChanged { get; set; }

    // Ordinary submit can be supplied independently of the dirty-entry policy.
    [Parameter] public EventCallback<RecordOperation> OnSubmit { get; set; }
    [Parameter] public bool NavigationPending { get; set; }
    [Parameter] public bool NoValidate { get; set; }
    [Parameter] public string IdPrefix { get; set; } = "";
    [Parameter] public string? Label { get; set; }
    [Parameter] public string RecordLabel { get; set; } = "this record";
    [Parameter] public string SaveLabel { get; set; } = "Save changes";
    [Parameter] public string SaveButtonId { get; set; } = "save-record";

    // Optional application content stays outside the locked business fields.
    [Parameter] public RenderFragment? Header { get; set; }
    [Parameter] public RenderFragment? Actions { get; set; }
    [Parameter] public RenderFragment? Presets { get; set; }
    [Parameter] public RenderFragment? Sidebar { get; set; }
    [Parameter] public Func<PreferencesDocument, string>? LayoutName { get; set; }
    [Parameter] public EventCallback<ResolutionResult> OnResolved { get; set; }
    [Parameter] public EventCallback<string?> OnExportChanged { get; set; }

    public string DomId(string id) => _owner.DomId(id);
    public bool IsBusy => _owner.IsBusy;
    public bool Pending => _owner.Pending;
    public bool HasPendingInput => _owner.HasPendingInput;
    public bool IsPreviewing => _owner.IsPreviewing;
    public bool Locked => _owner.Locked;
    public SivasScreen? Screen => _owner.Screen;
    public PreferencesDocument Current => _owner.Current;
    public PreferencesDocument Accepted => _owner.Accepted;

    // Native inputs cannot observe an application's asynchronous bind-after handler.
    public async Task RunEditorChangeAsync(Func<Task> change)
    {
        using var pending = _owner.Editors.BeginChange();
        await change();
    }

    public Task PreviewAsync(PreferencesDocument layout) => _owner.PreviewAsync(layout);
    public Task ReceiveAsync(PreferencesDocument layout, long revision) => _owner.ReceiveAsync(layout, revision);
    public Task RequestChangeAsync(EventCallback change, string message) => _owner.RequestChangeAsync(change, message);

    /// <summary>Leave a clean record without prompting. A pending layout must be settled first.</summary>
    public Task<bool> TryChangeAsync(Action change) => _owner.TryChangeAsync(change);

    /// <summary>Rebind a clean record on this same form. Keep its preference scope and delivery queue.</summary>
    public Task<bool> TryRebindRecordAsync(Action rebind) => _owner.TryRebindRecordAsync(rebind);

    /// <summary>Change only the declarations of the current form, retaining its record and layout scope.</summary>
    public Task<bool> TryUpdateStructureAsync(Action update) => _owner.TryUpdateStructureAsync(update);

    public Task SaveAsync() => _owner.SaveAsync();
    public Task DiscardAsync() => _owner.DiscardAsync();
    public Task RunSaveAsync(Func<RecordOperation, Task> save) => _owner.RunSaveAsync(save);
    public Task RunDiscardAsync(Func<RecordOperation, Task> discard) => _owner.RunDiscardAsync(discard);

    public Task RunDiscardAsync(Action<RecordOperation> discard) => RunDiscardAsync(operation =>
    {
        discard(operation);
        return Task.CompletedTask;
    });

    private Task SubmitAsync() => OnSubmit.HasDelegate ? RunSaveAsync(OnSubmit.InvokeAsync) : SaveAsync();
}
