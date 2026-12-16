using Microsoft.AspNetCore.Components;
using global::Personalization;

namespace Demo.Components.Pages;

public partial class Home
{
    [Inject] private IWebHostEnvironment Environment { get; set; } = default!;

    private sealed record Scenario(string Name, string Hint, string Icon)
    {
        public string FileName => Name.ToLowerInvariant() + ".json";
    }

    private static readonly Scenario[] Scenarios =
    [
        new("Default", "All six fields use the application defaults. Edit either form to update both.", "grid"),
        new("Reordered", "City and phone move to positions 2 and 3. Use Tab to check the reading order.", "order"),
        new("Resized", "Company takes a full row. The last three fields each take four columns.", "resize"),
        new("Hidden", "Contact and phone stay mounted. Switch back to Default to check their values.", "hide"),
        new("Invalid", "Four invalid preferences are corrected or ignored. City still takes a full row.", "warning"),
        new("Outdated", "Fax and ContactName are obsolete. New fields keep their defaults.", "history"),
        new("Conflicting", "Toggle Require tax ID to override or reapply the saved visibility preference.", "rules"),
        new("Malformed", "The JSON is incomplete. Both forms fall back to their default layout.", "file")
    ];

    private sealed class Field(string label, string value)
    {
        public string Label { get; } = label;
        public string? Value { get; set; } = value;
    }

    private static Dictionary<string, Field> NewDraft() => new()
    {
        ["Company"] = new("Company", "Berg & Sohn GmbH"),
        ["Contact"] = new("Contact person", "Lena Hoffmann"),
        ["Email"] = new("Email", "lena@example.com"),
        ["Phone"] = new("Phone", "+49 761 555 0142"),
        ["TaxId"] = new("Tax ID", "DE 123 456 789"),
        ["City"] = new("City", "Freiburg")
    };

    private Dictionary<string, Field> draft = NewDraft();
    private Scenario scenario = Scenarios[0];
    private bool requireTaxId = true;
    private global::Personalization.Layout layout = default!;
    private string json = "";
    private int VisibleCount => layout.Items.Count(item => item.Visible);

    protected override void OnInitialized() => Select(Scenarios[0]);

    private void Select(Scenario selection)
    {
        scenario = selection;
        // File names come exclusively from the built-in scenario list.
        var path = Path.Combine(Environment.ContentRootPath, "Datasets", selection.FileName);
        try
        {
            json = File.ReadAllText(path);
        }
        catch (Exception ex) when (ex is IOException or UnauthorizedAccessException)
        {
            json = "";
        }
        Resolve();
    }

    private void Resolve()
    {
        layout = LayoutResolver.Resolve(CustomerLayout.Scope, CustomerLayout.Fields(requireTaxId), json);
        if (json.Length == 0)
            layout = layout with { Diagnostics = ["Dataset unavailable or empty. Using the default layout."] };
    }

    private void Reset()
    {
        draft = NewDraft();
        requireTaxId = true;
        Select(Scenarios[0]);
    }
}
