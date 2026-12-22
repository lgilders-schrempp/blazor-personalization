using MvpFixtures;
using Microsoft.AspNetCore.Components.Forms;
using Sivas.Personalization.Blazor;
using Sivas.Personalization.Core;

namespace Experiment.Components.Pages;

// In-memory business operations and preference store for the target API example.
public partial class Target
{
    private sealed record SalesOrder
    {
        public int Id { get; init; } = 42;
        public string Customer { get; set; } = "Alpine Works";
        public string Reference { get; set; } = "PO-7812";
        public string Carrier { get; set; } = "Nord Cargo";
    }

    private SalesOrder _saved = new();
    private SalesOrder Order { get; set; } = default!;
    private EditContext Context { get; set; } = default!;
    private int _layoutSaves, _orderSaves;
    private Personalization Preferences { get; set; } = PersonalizationJson.Read("""
        {"version":1,"components":{"customer":{"widthPercent":75}}}
        """);

    protected override void OnInitialized() => Restore();
    private bool HasChanges() => Order != _saved;
    private bool IsSaving() => false;

    private void Restore()
    {
        Order = _saved with { };
        Context = new EditContext(Order);
    }

    private Task SaveAsync(RecordOperation operation)
    {
        if (Context.Validate())
        {
            _saved = Order with { };
            Context.MarkAsUnmodified();
            _orderSaves++;
            operation.Accept();
        }
        return Task.CompletedTask;
    }

    private void Discard(RecordOperation operation)
    {
        Restore();
        operation.Accept();
    }

    private Task SavePreferencesAsync(string json)
    {
        Preferences = PersonalizationJson.Read(json);
        _layoutSaves++;
        return Task.CompletedTask;
    }
}
