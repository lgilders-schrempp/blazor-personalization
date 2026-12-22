using MvpFixtures;
using System.Runtime.CompilerServices;
using Microsoft.AspNetCore.Components;
using Microsoft.AspNetCore.Components.Forms;
using Microsoft.AspNetCore.Components.Web;
using Sivas.Personalization.Blazor;
using Sivas.Personalization.Core;

namespace Experiment.Components.Pages;

public partial class Home : IDisposable
{
    [Inject] private Datasets Library { get; set; } = default!;
    private Order _order = new();
    private EditContext _context = default!;
    private DocumentForm _form = default!;
    private const string DefaultName = "Default";
    private const string ResizedName = "Resized";
    private int _revision, _deliveries;
    // Importing the same bytes must not relabel an accepted preset or retain old uploads.
    private readonly ConditionalWeakTable<Personalization, string> _names = new();
    private Order _saved = new();
    private bool _saving, _failSave, _pauseSave, _disposed;
    private TaskCompletionSource? _pendingSave;
    private string? _generated;
    private string _import = "";
    private string _status = "Ready to edit";
    private bool Busy => _form.IsBusy;
    private string Mode => _saving ? "Saving" : _form.IsPreviewing ? "Preview" :
        _form.Pending ? "Unsaved changes" : "Editing";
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
    }

    private Task Select(string name) => _form.PreviewAsync(Library[name]);
    private Task Reapply() => _form.PreviewAsync(_form.Current);

    private Task Example(string name, string json)
    {
        var layout = PersonalizationJson.Read(json);
        _names.Add(layout, name);
        return _form.PreviewAsync(layout);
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

    private Task NextRecord() => _form.RequestChangeAsync(EventCallback.Factory.Create(this, LoadNextRecord),
        "Save or discard your order changes before opening a new record.");

    private async Task ChangeFixtureAsync(Action change)
    {
        if (!await _form.TryUpdateStructureAsync(change))
            _status = "Finish editing the order before changing the example.";
    }

    // Exercise record replacement outside the normal navigation workflow.
    public void ReplaceForCheck()
    {
        _record = _record == 1 ? 2 : 1;
        _saved = new Order();
        RestartEditing();
        StateHasChanged();
    }

    // Hold the application callback across renders to exercise asynchronous navigation.
    private bool _pauseLoad;
    private TaskCompletionSource? _pendingLoad;

    private async Task LoadNextRecord()
    {
        var context = _context;
        _pendingLoad?.TrySetCanceled();
        if (_pauseLoad)
        {
            var load = new TaskCompletionSource(TaskCreationOptions.RunContinuationsAsynchronously);
            _pendingLoad = load;
            try
            {
                await load.Task;
            }
            finally
            {
                if (_pendingLoad == load)
                    _pendingLoad = null;
            }
        }

        // A replacement may reuse the record key while a previous load is pending.
        if (_disposed || context != _context)
            return;
        _record++;
        _saved = new Order { Quantity = 7 + _record, Carrier = $"Carrier {_record}" };
        RestartEditing();
        _status = "New order";
    }

    private void RestartEditing()
    {
        _order = _saved with { };
        _context = new EditContext(_order);
        _numberMounts = 0;
        _published = _orderCalls = _accountCalls = _quantityChanges = _carrierChanges = _vendorChanges = 0;
    }

    private void Discard(RecordOperation operation)
    {
        RestartEditing();
        _status = "Changes discarded";
        operation.Accept();
    }

    // Only the explicit business Save path validates and commits an order.
    private async Task SaveAsync(RecordOperation operation)
    {
        if (!_context.Validate())
        {
            _blocked++;
            _status = "Correct the highlighted fields";
            return;
        }
        var context = _context;
        var candidate = _order with { };
        _saving = true;
        if (_pauseSave)
        {
            _pendingSave = new(TaskCreationOptions.RunContinuationsAsynchronously);
            await _pendingSave.Task;
            _pendingSave = null;
        }
        _saving = false;
        if (_disposed || context != _context)
            return;
        if (_failSave || candidate != _order || context.GetValidationMessages().Any())
        {
            _status = "Save failed. Your changes are still here.";
            return;
        }
        _saved = candidate;
        _context.MarkAsUnmodified();
        _submitted++;
        _status = $"Submitted {RecordName} · {_order.Quantity} units · {_order.Carrier}";
        operation.Accept();
    }

    public void Dispose()
    {
        _disposed = true;
        _pendingLoad?.TrySetCanceled();
        _pendingSave?.TrySetResult();
    }

    // Count accepted local writes separately from remote deliveries in this fixture.
    private int _layoutWrites;
    private string? _lastLayout;

    private void CaptureLayout(string json)
    {
        _lastLayout = json;
        _layoutWrites++;
    }

    private Task ExternalMove() => ReceiveExternalAsync(Library["Relocated"], ++_revision);
    private Task ExternalResize() => ReceiveExternalAsync(Library[ResizedName], ++_revision);

    private async Task ReceiveExternalAsync(Personalization layout, int revision)
    {
        await _form.ReceiveAsync(layout, revision);
        _deliveries++;
    }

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
