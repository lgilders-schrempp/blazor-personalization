using Microsoft.AspNetCore.Components;
using Microsoft.AspNetCore.Components.Forms;
using Microsoft.AspNetCore.Components.Web;
using Sivas.Personalization.Blazor;
using Sivas.Personalization.Core;

namespace Experiment.Components.Pages;

public partial class Home
{
    [Inject] private Datasets Library { get; set; } = default!;
    private Order _order = new();
    private EditContext _context = default!;
    private SivasScreen? _screen;
    private Personalization _preferences = Personalization.Empty;
    private string _dataset = "Default", _status = "Ready to edit";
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
    private bool _stock, _vendor, _removed, _hideCarrier, _denyCarrier;
    private string _rule = "";
    private bool _reverse, _compact, _hidden, _hideCustomer, _revoked, _readOnly, _deny, _defaultShipping;
    private string RecordName => $"SO-{2047 + _record}";
    private LayoutOptions ShippingRules => new(MaxWidthPercent: 50, CanReceive: !_deny,
        CanResize: _rule is not ("no-resize" or "veto-45"));

    private LayoutOptions QuantityRules => (_defaultShipping ? "shipping" : _rule) switch
    {
        "shipping" => new(50, 25, CanMove: true),
        "veto-45" or "allow-45" => new(45, 25, CanMove: true),
        "automatic" => new(CanMove: true),
        "guarantee" => new(MinWidthPercent: 25, MaxWidthPercent: 45, CanMove: true),
        _ => new(75, _rule == "disjoint" ? 60 : 25, _compact ? 75 : 100, CanMove: true,
            CanReorder: _rule != "no-order", AllowedContainers: _rule == "no-target" ? [] : null)
    };

    private static LayoutOptions CarrierRules => new(50, CanMove: true);

    protected override void OnInitialized()
    {
        _context = new EditContext(_order);
        Reset();
    }

    private void Select(string name) => (_dataset, _preferences) = (name, Library[name]);
    private void Reset() => Select("Default");
    private void Reapply() => _preferences = PersonalizationJson.Read(_preferences.SourceJson);
    private void Unreadable() => (_dataset, _preferences) = ("Malformed", PersonalizationJson.Read("{"));
    private void WidthOnly() => (_dataset, _preferences) = ("Width only", PersonalizationJson.Read("""
        {"version":1,"components":{"quantity":{"widthPercent":40}}}
        """));
    private void ReferenceFirst() => (_dataset, _preferences) = ("Reference first", PersonalizationJson.Read("""
        {"version":1,"components":{"reference":{"order":1}}}
        """));
    private void MoveFirst() => (_dataset, _preferences) = ("Move first", PersonalizationJson.Read("""
        {"version":1,"components":{"quantity":{"container":"shipping","order":1}}}
        """));
    private void Unsupported() => (_dataset, _preferences) = ("Unsupported", PersonalizationJson.Read("""{"version":2,"components":{}}"""));

    private void Shortcut(KeyboardEventArgs args)
    {
        if (args.AltKey && !args.Repeat && args.Key.Length == 1 && args.Key[0] is >= '1' and <= '7')
            Select(Library.Names[args.Key[0] - '1']);
    }

    private void NextRecord()
    {
        _record++;
        _order = new Order { Quantity = 7 + _record, Carrier = $"Carrier {_record}" };
        RestartEditing();
        _status = "New order";
    }

    private void RestartEditing()
    {
        _context = new EditContext(_order);
        _status = "Ready to edit";
        _numberMounts = 0;
        _published = _orderCalls = _accountCalls = _quantityChanges = _carrierChanges = _submitted = _blocked = _vendorChanges = 0;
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
    private void Submit()
    {
        _submitted++;
        _status = $"Submitted {RecordName} · {_order.Quantity} units · {_order.Carrier}";
    }

    private void Reject()
    {
        _blocked++;
        _status = "Correct the highlighted fields";
    }
}
