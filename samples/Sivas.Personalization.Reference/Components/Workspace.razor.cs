using Microsoft.AspNetCore.Components;
using Microsoft.AspNetCore.Components.Forms;
using Sivas.Personalization.Blazor;
using Sivas.Personalization.Core;
using LayoutDocument = Sivas.Personalization.Core.Personalization;

namespace Sivas.Personalization.Reference.Components;

// The application owns the records and preference scopes. The form owns transitions.
public partial class Workspace
{
    private sealed class Screen(Document saved)
    {
        public Document Saved { get; set; } = saved;
        public LayoutDocument Layout { get; set; } = LayoutDocument.Empty;
    }

    private readonly Screen[] _screens = [new(new SalesOrder()), new(new Receipt()), new(new Shipment())];
    private Screen _active = default!;
    private Document _draft = default!;
    private EditContext _context = default!;
    private SivasForm _form = default!;
    private bool _native, _saving;
    private long _revision;
    private string _status = "", _import = "";
    private string? _export, _error;
    private IReadOnlyList<LayoutDiagnostic> _diagnostics = [];

    protected override void OnInitialized() => Open(_screens[0], false);

    private bool HasChanges() => _draft != _active.Saved;
    private string Status => _saving ? "Saving record…" :
        _form?.Pending == true ? "Review changes" :
        _context.GetValidationMessages().Any() ? "Correct the highlighted fields." :
        _form?.HasPendingInput == true || HasChanges() || _context.IsModified() ? "Unsaved changes" : _status;

    private void Restore(string status)
    {
        _draft = _active.Saved with { };
        _context = new EditContext(_draft);
        _status = status;
    }

    private async Task SaveAsync(RecordOperation operation)
    {
        if (!_context.Validate()) return;

        _saving = true;
        try
        {
            // Simulate an asynchronous write while the form protects its editors.
            await Task.Delay(400);
            _active.Saved = _draft with { };
            _context.MarkAsUnmodified();
            _status = "Record saved";
            operation.Accept();
        }
        finally
        {
            _saving = false;
        }
    }

    private void Discard(RecordOperation operation)
    {
        Restore("Changes discarded");
        operation.Accept();
    }

    private Task OpenAsync(Screen next, bool native)
    {
        if (next == _active && native == _native) return Task.CompletedTask;

        return _form.RequestChangeAsync(EventCallback.Factory.Create(this, () =>
        {
            // A consumer can receive an accepted layout without ever saving a preview.
            if (_draft is Shipment) _active.Layout = _form.Accepted;
            Open(next, native);
        }), "Save or discard this record before switching.");
    }

    private void Open(Screen screen, bool native)
    {
        _active = screen;
        _native = native;
        _import = "";
        _export = _error = null;
        _diagnostics = [];
        Restore("Record loaded");
    }

    private void StoreLayout(string json) => _active.Layout = PersonalizationJson.Read(json);

    private async Task ImportAsync()
    {
        var layout = PersonalizationJson.Read(_import);
        _error = layout.Diagnostics.FirstOrDefault(d => d.Severity == DiagnosticSeverity.Error)?.Message;
        if (_error == null) await _form.PreviewAsync(layout);
    }

    // Incoming preferences have a revision and use the consumer API without an editor.
    private Task DeliverAsync(bool dispatch) => _form.ReceiveAsync(dispatch
        ? PersonalizationJson.Read("""
            {"version":1,"components":{"pickup":{"container":"route","widthPercent":100}}}
            """)
        : LayoutDocument.Empty, ++_revision);
}
