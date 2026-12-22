using Microsoft.AspNetCore.Components;
using Microsoft.AspNetCore.Components.Forms;
using Sivas.Personalization.Blazor;
using Sivas.Personalization.Core;
using LayoutDocument = Sivas.Personalization.Core.Personalization;
using Microsoft.JSInterop;

namespace Sivas.Personalization.Reference.Components;

// Each screen chooses whether a settled, unsaved record can change layout.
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
    private LayoutDocument? _pendingLayout;
    private string _status = "", _import = "";
    private string? _export, _error;
    private IReadOnlyList<LayoutDiagnostic> _diagnostics = [];

    protected override void OnInitialized() => Open(_screens[0], false);

    [Inject] private IJSRuntime JS { get; set; } = default!;
    private static readonly HashSet<string> Reserved = ["entry-prompt", "stay", "discard", "save-record"];
    private sealed record Decision(long Revision, Screen? Next, bool Native);
    private Decision? _decision;
    private ElementReference _root;
    private bool _working, _unavailable, _pendingInput;
    private bool _allowShipmentDraft;
    private bool AllowDraft => _draft is Receipt || (_draft is Shipment && _allowShipmentDraft);
    private bool Dirty => _draft != _active.Saved || _context.IsModified() || _context.GetValidationMessages().Any();
    private string Status => _saving ? "Saving record…" :
        _decision != null ? "Review changes" :
        _context.GetValidationMessages().Any() ? "Correct the highlighted fields." :
        Dirty || _pendingInput ? "Unsaved changes" : _status;

    private bool CanPersonalize() => !_working && _decision == null && (AllowDraft || !Dirty);

    private void Restore(string status)
    {
        _draft = _active.Saved with { };
        _context = new EditContext(_draft);
        _status = status;
    }

    // A refused preview owns no command. Finishing the record never reopens it.
    private Task ReviewAsync(LayoutDocument _) => ReviewAsync(null, false);

    private async Task ReviewAsync(Screen? next, bool native)
    {
        if (_working || _form.IsPersonalizing || _decision != null) return;
        _working = true;
        try
        {
            var revision = await JS.InvokeAsync<long>("documents.review", _root);
            if (next != null && revision == 0 && !Dirty &&
                await JS.InvokeAsync<bool>("documents.acquire", _root, 0, false))
            {
                // A clean departure stays locked until this keyed document is removed.
                if (!Dirty) Open(next, native);
                else await JS.InvokeVoidAsync("documents.release", _root, false);
            }
            else if (Dirty || revision != 0)
                _decision = new(revision, next, native);
            else
                _unavailable = true;
        }
        finally { _working = false; }
    }

    private async Task StayAsync(Decision choice)
    {
        if (_working || !ReferenceEquals(_decision, choice)) return;
        _decision = null;
        _pendingInput = await JS.InvokeAsync<bool>("documents.focus", _root, false);
    }

    private Task SubmitAsync() => CompleteAsync(true);

    private async Task CompleteAsync(bool save, Decision? choice = null)
    {
        if (_working || _form.IsPersonalizing || _form.IsBusy || !ReferenceEquals(choice, _decision)) return;
        _working = true;
        _unavailable = false;
        _decision = null;
        var held = false;
        var completed = false;
        try
        {
            held = await JS.InvokeAsync<bool>("documents.acquire", _root, choice?.Revision, save);
            if (!held)
            {
                _unavailable = true;
                return;
            }
            if (save)
            {
                if (!_context.Validate()) return;
                _saving = true;
                StateHasChanged();
                await Task.Delay(400);
                _active.Saved = _draft with { };
                _context.MarkAsUnmodified();
                _status = "Record saved";
            }
            else
            {
                Restore("Changes discarded");
                // Mount the replacement EditContext before requesting its pending layout.
                if (choice?.Next == null) StateHasChanged();
            }
            _pendingInput = false;
            completed = true;
        }
        finally
        {
            _saving = false;
            // Navigation replaces the whole region. Never reopen the outgoing form.
            if (held && (!completed || choice?.Next == null))
                await JS.InvokeVoidAsync("documents.release", _root, completed);
            _working = false;
        }
        if (choice?.Next is { } next) Open(next, choice.Native);
        else if (completed) await ApplyPendingAsync();
    }

    private Task OpenAsync(Screen next, bool native)
    {
        if (next == _active && native == _native || _form.IsPersonalizing || _working) return Task.CompletedTask;
        _unavailable = _form.IsBusy;
        return _unavailable ? Task.CompletedTask : ReviewAsync(next, native);
    }

    private void Open(Screen screen, bool native)
    {
        _decision = null;
        _pendingInput = _unavailable = false;
        // An incoming shipment layout is already stored on that screen for its next mount.
        _pendingLayout = null;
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

    private Task PermitShipmentDraft() => _allowShipmentDraft ? ApplyPendingAsync() : Task.CompletedTask;

    // The application retains the latest incoming preference even across navigation.
    private Task DeliverAsync(bool dispatch)
    {
        _pendingLayout = _active.Layout = dispatch
            ? PersonalizationJson.Read("""
                {"version":1,"components":{"pickup":{"container":"route","widthPercent":100}}}
                """)
            : LayoutDocument.Empty;
        return ApplyPendingAsync();
    }

    // Only the shipment accepts incoming layouts. The application coalesces them
    // and holds its own business boundary through each presentation.
    private async Task ApplyPendingAsync()
    {
        if (_pendingLayout == null || _working || _form.IsBusy || !CanPersonalize()) return;
        _working = true;
        var held = false;
        try
        {
            held = await JS.InvokeAsync<bool>("documents.acquireLayout", _root, AllowDraft);
            if (!held || (!AllowDraft && Dirty)) return;

            while (_pendingLayout is { } next)
            {
                if (!await _form.TryApplyLayoutAsync(next)) return;
                if (ReferenceEquals(_pendingLayout, next)) _pendingLayout = null;
            }
        }
        finally
        {
            if (held) await JS.InvokeVoidAsync("documents.release", _root, false, false);
            _working = false;
        }
    }
}
