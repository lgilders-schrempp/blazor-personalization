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
    private SivasForm? _form;
    private bool _native, _saving;
    private static readonly LayoutDocument Dispatch = PersonalizationJson.Read("""
        {"version":1,"components":{"pickup":{"container":"route","widthPercent":100}}}
        """);
    private string _status = "", _import = "";
    private string? _export, _error, _notice;
    private IReadOnlyList<LayoutDiagnostic> _diagnostics = [];

    protected override void OnInitialized() => Open(_screens[0], false);

    [Inject] private IJSRuntime JS { get; set; } = default!;
    private static readonly HashSet<string> Reserved =
        ["entry-prompt", "entry-title", "entry-description", "stay", "discard", "save-record"];
    private enum Operation { Review, Leave, Save, Discard, Layout }
    private sealed record Decision(Screen? Next, bool Native);
    private sealed record Unlock(long Token, bool Completed, bool RestoreFocus);
    private Decision? _decision;
    private Unlock? _cleanup;
    private ElementReference _root, _prompt;
    private long _sequence;
    private bool _working, _pendingInput;
    private const string Retry = "Could not start the operation. Please try again.";
    private bool _allowShipmentDraft;
    private bool AllowDraft => _draft is Receipt || (_draft is Shipment && _allowShipmentDraft);
    private bool Dirty => _draft != _active.Saved || _context.IsModified() || _context.GetValidationMessages().Any();
    private string Status => _saving ? "Saving record…" :
        _decision != null ? "Review changes" :
        _context.GetValidationMessages().Any() ? "Correct the highlighted fields." :
        Dirty || _pendingInput ? "Unsaved changes" : _status;

    private bool ReadyForLayout => _decision == null && _cleanup == null && (AllowDraft || !Dirty);
    private bool CanPersonalize() => !_working && ReadyForLayout;

    private void Restore(string status)
    {
        _draft = _active.Saved with { };
        _context = new EditContext(_draft);
        _status = status;
    }

    // The browser makes the rest of the page inert, including detached popups.
    protected override async Task OnAfterRenderAsync(bool firstRender)
    {
        if (_decision is not { } choice || _working) return;
        try { await JS.InvokeVoidAsync("documents.show", _prompt); }
        catch (Exception ex) when (InteropFailed(ex))
        {
            if (!ReferenceEquals(_decision, choice)) return;
            _decision = null;
            _notice = Retry;
            StateHasChanged();
        }
    }

    private async Task StayAsync(Decision choice)
    {
        if (_working || !ReferenceEquals(_decision, choice)) return;
        _working = true;
        _decision = null;
        try { _pendingInput = await JS.InvokeAsync<bool>("documents.focus", _root, false); }
        catch (Exception ex) when (InteropFailed(ex)) { /* Editing can continue without focus. */ }
        finally { _working = false; }
    }

    private Task ReviewAsync(LayoutDocument _) => RunAsync(Operation.Review, new(null, false));
    private Task OpenAsync(Screen next, bool native)
    {
        if (next == _active && native == _native) return Task.CompletedTask;
        if (_form != null) return RunAsync(Operation.Leave, new(next, native));

        // Popup protection may still be starting. No editors have mounted yet.
        Open(next, native);
        return Task.CompletedTask;
    }

    private Task SubmitAsync() => RunAsync(Operation.Save);

    // Only an explicit command enters the application lock. A received layout
    // can replace the next opening's preference while this command is in flight.
    private async Task RunAsync(Operation operation, Decision? choice = null)
    {
        if (_working || _cleanup != null || _form == null || _form.IsPersonalizing) return;
        var answer = operation is Operation.Save or Operation.Discard ? choice : null;
        if (!ReferenceEquals(_decision, answer)) return;
        if (_form.IsBusy)
        {
            _notice = Retry;
            return;
        }

        _working = true;
        try
        {
            var requested = _active.Layout;
            var token = ++_sequence;
            if (await TryAcquireAsync(operation, choice, token))
                await ExecuteAsync(operation, choice, token, requested);
        }
        finally { _working = false; }
    }

    private async Task<bool> TryAcquireAsync(Operation operation, Decision? choice, long token)
    {
        _notice = null;
        string result;
        try
        {
            result = await JS.InvokeAsync<string>("documents.acquire", _root, operation.ToString(), token, AllowDraft);
        }
        catch (Exception ex) when (InteropFailed(ex))
        {
            _decision = null;
            _notice = Retry;
            // The browser may have locked the form before losing the response.
            await ReleaseAsync(new(token, false, false));
            return false;
        }

        _decision = null;
        if (result == "held") return true;
        if (result == "review") _decision = choice;
        else
        {
            if (result == "invalid") _pendingInput = true;
            _notice = result switch
            {
                "calendar" => "Cannot protect the calendar. Close it and try again.",
                "invalid" => "Enter a complete, valid date before saving.",
                "pending" when operation == Operation.Layout => "Finish editing and save or discard changes before applying the layout.",
                "pending" => "Finish editing the current field and try again.",
                _ => Retry
            };
        }
        return false;
    }

    private async Task ExecuteAsync(Operation operation, Decision? choice, long token, LayoutDocument requested)
    {
        var completed = false;
        var leaving = false;
        try
        {
            switch (operation)
            {
                case Operation.Layout:
                    if (!ReadyForLayout || _form == null || !await _form.TryApplyLayoutAsync(requested))
                        _notice = "Layout unchanged. Finish editing and try again.";
                    break;
                case Operation.Leave when Dirty:
                    _decision = choice;
                    return;
                case Operation.Save:
                    if (!_context.Validate()) return;
                    _saving = true;
                    StateHasChanged();
                    await Task.Delay(400);
                    _active.Saved = _draft with { };
                    _context.MarkAsUnmodified();
                    _status = "Record saved";
                    completed = true;
                    break;
                case Operation.Discard:
                    Restore("Changes discarded");
                    if (choice?.Next == null) StateHasChanged();
                    completed = true;
                    break;
            }

            if (completed) _pendingInput = false;
            if (choice?.Next is { } destination)
            {
                Open(destination, choice.Native);
                leaving = true;
            }
        }
        finally
        {
            _saving = false;
            // Navigation replaces the whole region. Never reopen the outgoing form.
            if (!leaving)
                await ReleaseAsync(new(token, completed, operation == Operation.Save));
        }
    }

    private static bool InteropFailed(Exception error) =>
        error is JSException or JSDisconnectedException or OperationCanceledException;

    private async Task RetryReleaseAsync()
    {
        if (_working || _cleanup is not { } cleanup) return;
        _working = true;
        try { await ReleaseAsync(cleanup); }
        finally { _working = false; }
    }

    private async Task ReleaseAsync(Unlock cleanup)
    {
        for (var attempt = 0; attempt < 2; attempt++)
        {
            try
            {
                await JS.InvokeVoidAsync("documents.release", _root, cleanup.Completed, cleanup.RestoreFocus, cleanup.Token);
                _cleanup = null;
                return;
            }
            catch (Exception ex) when (InteropFailed(ex)) { /* Retry only the idempotent unlock. */ }
        }
        _cleanup = cleanup;
    }

    private void Open(Screen screen, bool native)
    {
        _decision = null;
        _pendingInput = false;
        _notice = null;
        _form = null;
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
        if (_error == null && _form != null) await _form.PreviewAsync(layout);
    }

    // Initial is read once by each SivasForm. Receiving a preference is storage only.
    private void ReceiveLayout(bool dispatch)
    {
        if (_draft is Shipment) _active.Layout = dispatch ? Dispatch : LayoutDocument.Empty;
    }
}
