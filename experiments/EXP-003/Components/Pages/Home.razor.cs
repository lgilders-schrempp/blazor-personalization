using System.Runtime.CompilerServices;
using Microsoft.AspNetCore.Components;
using Microsoft.AspNetCore.Components.Forms;
using Microsoft.AspNetCore.Components.Web;
using Microsoft.JSInterop;
using Sivas.Personalization.Blazor;
using Sivas.Personalization.Core;

namespace Experiment.Components.Pages;

public partial class Home : IAsyncDisposable
{
    [Inject] private Datasets Library { get; set; } = default!;
    private Order _order = new();
    private EditContext _context = default!;
    private SivasScreen? _screen;
    [Inject] private IJSRuntime JS { get; set; } = default!;
    private ElementReference _fields, _layoutControls;
    private bool _ready, _focusPreview;
    private IJSObjectReference? _guard;
    private PersonalizationSession _layouts = default!;
    // Importing the same bytes must not relabel an accepted preset or retain old uploads.
    private readonly ConditionalWeakTable<Personalization, string> _names = new();
    private Order _saved = new();
    private Personalization? _requested;
    private bool _saving, _checking, _busy, _failSave, _pauseSave, _unlock, _nextRecord, _disposed;
    private TaskCompletionSource? _pendingSave;
    private string? _generated;
    private string _import = "";
    private string _status = "Ready to edit";
    private bool Locked => _layouts.IsPreviewing || _saving;
    private bool Busy => !_ready || _checking || _busy || _layouts.IsChecking || _saving;
    private string Mode => _saving ? "Saving" : _layouts.IsPreviewing ? "Preview" :
        _requested != null || _nextRecord ? "Unsaved changes" : "Editing";
    private string Name(Personalization layout) =>
        _names.TryGetValue(layout, out var name) ? name : "Custom";
    private IReadOnlyList<LayoutDiagnostic> _issues = [];
    private int _published, _orderCalls, _accountCalls, _quantityChanges, _carrierChanges;
    private int _vendorChanges, _numberMounts;

    // Blazor captures a component reference only when a new number editor mounts.
    private InputNumber<int> NumberEditor
    {
        set
        {
            _numberMounts++;
            StateHasChanged();
        }
    }
    private int _submitted, _blocked, _record = 1;
    private bool _vendor, _removed, _hideCarrier, _denyCarrier;
    private string _rule = "";
    private bool _extra, _denyExtra, _reverse, _compact, _hidden, _hideCustomer, _revoked, _readOnly, _deny, _defaultShipping;
    private string RecordName => $"SO-{2047 + _record}";
    private LayoutOptions ShippingRules => new(MaxWidthPercent: 50, CanReceive: !_deny,
        CanResize: _rule is not ("no-resize" or "veto-45"));

    private LayoutOptions QuantityRules => (_defaultShipping ? "shipping" : _rule) switch
    {
        "shipping" => new(50, 25, CanMove: true),
        "veto-45" or "allow-45" => new(45, 25, CanMove: true),
        "fractional" => new(45, 25.5m, 60.25m, CanMove: true),
        "automatic" => new(CanMove: true),
        "guarantee" => new(MinWidthPercent: 25, MaxWidthPercent: 45, CanMove: true),
        _ => new(75, _rule == "disjoint" ? 60 : 25, _compact ? 75 : 100, CanMove: true,
            CanReorder: _rule != "no-order", AllowedContainers: _rule == "no-target" ? [] : null)
    };

    private static LayoutOptions CarrierRules => new(50, CanMove: true);

    protected override void OnInitialized()
    {
        Shortcut = new EventCallback<KeyboardEventArgs>(new ShortcutListener(this),
            (Func<KeyboardEventArgs, Task>)(args => Select(Library.Names[args.Key[0] - '1'])));
        _context = new EditContext(_order);
        _saved = _order with { };
        foreach (var name in Library.Names)
            _names.Add(Library[name], name);
        _layouts = new PersonalizationSession(Library["Default"], TryLockCleanAsync, EditorsSettled);
    }

    private bool _retryDelivery;

    private void EditorsSettled()
    {
        if (!_disposed && _layouts.HasDeferredUpdate)
        {
            _retryDelivery = true;
            StateHasChanged();
        }
    }

    protected override async Task OnAfterRenderAsync(bool firstRender)
    {
        if (firstRender)
        {
            _guard = await JS.InvokeAsync<IJSObjectReference>("import", "./Components/Pages/Home.razor.js");
            if (_disposed)
            {
                await _guard.DisposeAsync();
                return;
            }
            await _guard.InvokeVoidAsync("watch", _fields);
            _ready = true;
            StateHasChanged();
        }
        if (_focusPreview && _layouts.IsPreviewing)
        {
            _focusPreview = false;
            await _layoutControls.FocusAsync(preventScroll: true);
        }
        // The layout can be unchanged while a marker read or a new form is still pending.
        if (_resumeAfterRender || (_unlock && !Busy && !Locked))
        {
            var screen = _screen!;
            await screen.WaitForPresentationAsync();
            await _layouts.Editors.WaitForAttachmentsAsync();
            if (_disposed || screen != _screen)
                return;
        }
        if (_resumeAfterRender)
        {
            _resumeAfterRender = false;
            var requested = _resume;
            _resume = null;
            await _guard!.InvokeVoidAsync("release", _fields, true);
            _busy = false;
            if (requested != null)
                await RequestLayoutAsync(requested);
            if (!_layouts.IsPreviewing)
                await _layouts.RetryDeferredAsync();
            StateHasChanged();
            return;
        }
        if (_retryDelivery && !Busy && !Locked)
        {
            _retryDelivery = false;
            await _layouts.RetryDeferredAsync();
            if (!_disposed) StateHasChanged();
            return;
        }
        // Keep the browser lock until the accepted layout has reached the outlet.
        if (_unlock && !Busy && !Locked && _screen?.Displays(_layouts.Current) == true)
        {
            _unlock = false;
            await _guard!.InvokeVoidAsync("release", _fields, false);
        }
    }

    private bool Clean => _ready && !_disposed && !_saving && _order == _saved &&
        !_context.IsModified() && !_context.GetValidationMessages().Any();

    private async Task<bool> TryLockCleanAsync()
    {
        if (!Clean || _guard == null || _busy || _checking)
            return false;
        var context = _context;
        _checking = true;
        try
        {
            if (!await _guard.InvokeAsync<bool>("tryLock", _fields, false))
                return false;
            _unlock = true;
            return Clean && context == _context;
        }
        finally
        {
            _checking = false;
        }
    }

    private Task Select(string name) => RequestLayoutAsync(Library[name]);
    private Task Reset() => Select("Default");
    private Task Reapply() => RequestLayoutAsync(_layouts.Current);

    private Task Example(string name, string json)
    {
        var layout = PersonalizationJson.Read(json);
        _names.Add(layout, name);
        return RequestLayoutAsync(layout);
    }

    private Task ImportAsync() => Example("Imported", _import);

    private Task Unreadable() => Example("Malformed", "{");
    private Task Unsupported() => Example("Unsupported", """{"version":2,"components":{}}""");
    private Task WidthOnly() => Example("Width only", """
        {"version":1,"components":{"quantity":{"widthPercent":40}}}
        """);
    private Task ReferenceFirst() => Example("Reference first", """
        {"version":1,"components":{"reference":{"order":1}}}
        """);
    private Task MoveFirst() => Example("Move first", """
        {"version":1,"components":{"quantity":{"container":"shipping","order":1}}}
        """);

    // A normal key must not start a screen registration pass just before a button click.
    private sealed class ShortcutListener(Home page) : IHandleEvent
    {
        public Task HandleEventAsync(EventCallbackWorkItem callback, object? argument) =>
            argument is KeyboardEventArgs { AltKey: true, Repeat: false, Key.Length: 1 } key &&
                key.Key[0] is >= '1' and <= '7'
                ? ((IHandleEvent)page).HandleEventAsync(callback, argument) : Task.CompletedTask;
    }

    private EventCallback<KeyboardEventArgs> Shortcut { get; set; }

    private async Task RequestLayoutAsync(Personalization layout)
    {
        if (Busy || _nextRecord || _requested != null)
            return;
        bool entering = !_layouts.IsPreviewing;
        if (!await _layouts.TryPreviewAsync(layout))
            _requested = layout;
        else if (entering)
            _focusPreview = true;
    }

    private void Finish(bool save)
    {
        if (!_layouts.IsPreviewing || Busy)
            return;
        bool deferred = _layouts.HasDeferredUpdate;
        _layouts.FinishPreview(save);
        _status = deferred ? "External layout applied" : save ? "Layout saved" : "Layout unchanged";
        _unlock = true;
    }

    private async Task ReceiveExternalAsync(string name)
    {
        await _layouts.ReceiveAsync(Library[name]);
        if (!_layouts.HasDeferredUpdate)
            _status = "External layout applied";
    }

    private void Stay()
    {
        _requested = null;
        _nextRecord = false;
    }

    private async Task NextRecord()
    {
        if (Locked || Busy || _requested != null || _nextRecord)
            return;
        if (await _layouts.TryLockForUpdateAsync())
            LoadNextRecord();
        else
            _nextRecord = true;
    }

    // Even experiment-only switches can replace an editor or move it across parents.
    // Authorization and read-only changes stay independent and always apply immediately.
    private async Task ChangeFixtureAsync(Action change)
    {
        if (Busy || _requested != null || _nextRecord)
            return;
        if (_layouts.IsPreviewing || await _layouts.TryLockForUpdateAsync())
            change();
        else
            _status = "Finish editing the order before changing the example.";
    }

    private void LoadNextRecord()
    {
        _record++;
        _saved = new Order { Quantity = 7 + _record, Carrier = $"Carrier {_record}" };
        RestartEditing();
        _status = "New order";
    }

    private void RestartEditing()
    {
        _layouts.ReplaceDraft();
        _order = _saved with { };
        _context = new EditContext(_order);
        _numberMounts = 0;
        _published = _orderCalls = _accountCalls = _quantityChanges = _carrierChanges = _vendorChanges = 0;
    }

    private void Discard()
    {
        if (Locked || Busy || (_requested == null && !_nextRecord))
            return;
        _busy = true;
        if (!_nextRecord)
            RestartEditing();
        _status = "Changes discarded";
        ContinueAfterSaveOrDiscard();
    }

    // Only the explicit business Save path validates and commits an order.
    private async Task SaveAsync()
    {
        if (Locked || Busy || _guard == null || !_layouts.Editors.IsReady)
            return;
        if (!_context.Validate())
        {
            Reject();
            return;
        }
        _busy = true;
        var context = _context;
        var candidate = _order with { };
        if (!await _guard.InvokeAsync<bool>("tryLock", _fields, true))
        {
            _busy = false;
            Reject();
            return;
        }
        // Input can change while the browser is acquiring the lock. A failed parse
        // leaves the model unchanged, so checking the model alone would admit it.
        if (_disposed || !_layouts.Editors.IsReady || context != _context || candidate != _order || context.GetValidationMessages().Any())
        {
            _busy = false;
            _unlock = true;
            Reject();
            return;
        }
        _saving = true;
        if (_pauseSave)
        {
            _pendingSave = new(TaskCreationOptions.RunContinuationsAsynchronously);
            StateHasChanged();
            await _pendingSave.Task;
            _pendingSave = null;
        }
        _saving = false;
        if (_disposed || context != _context)
            return;
        if (_failSave || candidate != _order || context.GetValidationMessages().Any())
        {
            _status = "Save failed. Your changes are still here.";
            _busy = false;
            _unlock = true;
            Stay();
            return;
        }
        _saved = candidate;
        _context.MarkAsUnmodified();
        _submitted++;
        _status = $"Submitted {RecordName} · {_order.Quantity} units · {_order.Carrier}";
        ContinueAfterSaveOrDiscard();
    }

    private void Reject()
    {
        _blocked++;
        _status = "Correct the highlighted fields";
        Stay();
    }

    private void ContinueAfterSaveOrDiscard()
    {
        var requested = _requested;
        if (_nextRecord)
            LoadNextRecord();
        Stay();
        // A discard or record replacement must remount the form before checking its inputs.
        _resume = requested;
        _resumeAfterRender = true;
    }

    private Personalization? _resume;
    private bool _resumeAfterRender;

    public async ValueTask DisposeAsync()
    {
        _disposed = true;
        _pendingSave?.TrySetResult();
        if (_guard != null)
        {
            try { await _guard.DisposeAsync(); }
            catch (JSDisconnectedException) { }
        }
    }

    private Task ExternalMove() => ReceiveExternalAsync("Relocated");
    private Task ExternalResize() => ReceiveExternalAsync("Resized");

    private void Published(ResolutionResult result)
    {
        _published++;
        _issues = result.Diagnostics;
    }

    private void OrderResolved(ResolutionResult result)
    {
        VerifyOwner(result, "order");
        _orderCalls++;
    }

    private void AccountsResolved(ResolutionResult result)
    {
        VerifyOwner(result, "accounts");
        _accountCalls++;
    }

    private static void VerifyOwner(ResolutionResult result, string id)
    {
        var section = result.Layout.Sections.Single();
        if (section.Id != id || result.Diagnostics.Any(d => d.SectionKey != section.Key))
            throw new InvalidOperationException("The section received another owner's result.");
    }

    private void QuantityChanged() => _quantityChanges++;
    private void VendorChanged(string _) => _vendorChanges++;
    private void CarrierChanged() => _carrierChanges++;
}
