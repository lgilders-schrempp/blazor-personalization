using System.Globalization;
using System.Text.Json;

namespace Sivas.Personalization.Core.Checks;

internal static class DatasetChecks
{
    private const string Details = "customerName:100 quantity:75 deliveryDate:50 reference:auto";
    private const string Shipping = "carrier:50 tracking:25";

    public static void Register(List<Action> checks) => checks.AddRange([
        DefaultDataset, ResizedDataset, ReorderedDataset, RelocatedDataset, CombinedDataset,
        InvalidDataset, OutdatedDataset, SwitchAndReset
    ]);

    // Both versions describe the same logical fields. The older layout had a retired field and group.
    private static LayoutDeclaration Form(bool previous = false)
    {
        var nodes = new List<LayoutNode>
        {
            new("order", LayoutKind.Section, Id: "order"),
            new("details", LayoutKind.Group, "order", "details"),
            new("customerName", LayoutKind.Item, "details", "customerName", new(100, 25)),
            new("quantity", LayoutKind.Item, "details", "quantity", new(75, 25, CanMove: true)),
            new("deliveryDate", LayoutKind.Item, "details", "deliveryDate", new(50, 25, previous ? 100 : 75)),
            new("shipping", LayoutKind.Group, "order", "shipping", new(MaxWidthPercent: 50)),
            new("carrier", LayoutKind.Item, "shipping", "carrier", new(50, CanMove: true)),
            new("tracking", LayoutKind.Item, "shipping", "tracking", new(25, CanResize: false, CanReorder: false)),
            new("accounts", LayoutKind.Section, Id: "accounts"),
            new("billing", LayoutKind.Group, "accounts", "billing"),
            new("costCenter", LayoutKind.Item, "billing", "costCenter", new(100))
        };
        if (previous)
        {
            nodes.Add(new("legacyField", LayoutKind.Item, "details", "legacyField"));
            nodes.Add(new("archive", LayoutKind.Group, "order", "archive"));
        }
        else
            nodes.Add(new("reference", LayoutKind.Item, "details", "reference"));
        return new LayoutDeclaration(nodes);
    }

    private static string Load(string name) =>
        File.ReadAllText(Path.Combine(AppContext.BaseDirectory, "Datasets", name + ".json"));

    private static string Items(ResolvedGroup group)
    {
        int position = 0;
        foreach (var item in group.Items)
        {
            Check.Equal(++position, item.Order);
            Check.Equal(item.Id, item.Key);
            Check.Equal(true, item.IsVisible);
        }
        return string.Join(" ", group.Items.Select(i =>
            $"{i.Id}:{i.WidthPercent?.ToString(CultureInfo.InvariantCulture) ?? "auto"}"));
    }

    private static object ReverseKeys(JsonElement element) =>
        element.ValueKind == JsonValueKind.Object
            ? element.EnumerateObject().Reverse().ToDictionary(p => p.Name, p => ReverseKeys(p.Value))
            : element;

    private static void Verify(string name, string details, string shipping, string diagnostics = "")
    {
        var declaration = Form();
        var original = Check.Snapshot(declaration.Entries);
        string json = Load(name);
        var preferences = PersonalizationJson.Read(json);
        var result = LayoutResolver.Resolve(declaration, preferences);
        var sections = result.Layout.Sections;

        Check.Equal("order,accounts", string.Join(",", sections.Select(s => s.Id)));
        Check.Equal("details,shipping", string.Join(",", sections[0].Groups.Select(g => g.Id)));
        Check.Equal(details, Items(sections[0].Groups[0]));
        Check.Equal(shipping, Items(sections[0].Groups[1]));
        Check.Equal("billing", sections[1].Groups.Single().Id);
        Check.Equal("costCenter:100", Items(sections[1].Groups.Single()));
        var expectedIds = declaration.Entries.Where(n => n.Kind == LayoutKind.Item).Select(n => n.Id).Order();
        var actualIds = sections.SelectMany(s => s.Groups).SelectMany(g => g.Items).Select(i => i.Id).Order();
        Check.Equal(true, expectedIds.SequenceEqual(actualIds));
        Check.Equal(diagnostics, string.Join(" ", result.Diagnostics.Select(d =>
            $"{d.SectionKey ?? "screen"}/{d.ComponentId}/{d.Property}/{d.Code}")));
        Check.Equal(true, result.Diagnostics.All(d => d.Severity == DiagnosticSeverity.Warning && d.Message.Length > 0));

        using var document = JsonDocument.Parse(json);
        var reverse = PersonalizationJson.Read(JsonSerializer.Serialize(ReverseKeys(document.RootElement)));
        Check.Equal(Check.Snapshot(result), Check.Snapshot(LayoutResolver.Resolve(declaration, reverse)));
        Check.Equal(Check.Snapshot(result), Check.Snapshot(LayoutResolver.Resolve(declaration, preferences)));
        Check.Equal(original, Check.Snapshot(declaration.Entries));
        Check.Equal(json, preferences.SourceJson);
    }

    private static void DefaultDataset() => Verify("Default", Details, Shipping);

    private static void ResizedDataset() => Verify("Resized",
        "customerName:25 quantity:100 deliveryDate:50 reference:50", "carrier:40 tracking:25",
        "order/tracking/widthPercent/ResizeDenied");

    private static void ReorderedDataset() => Verify("Reordered",
        "customerName:100 reference:auto quantity:75 deliveryDate:50", Shipping);

    private static void RelocatedDataset() => Verify("Relocated",
        "customerName:100 deliveryDate:50 reference:auto", "carrier:50 tracking:25 quantity:50",
        "order/reference/container/MoveDenied");

    private static void CombinedDataset() => Verify("Combined",
        "deliveryDate:50 carrier:50 customerName:50 reference:auto", "quantity:40 tracking:25");

    private static void InvalidDataset() => Verify("Invalid",
        "customerName:100 deliveryDate:50 quantity:35 reference:auto", Shipping,
        "order/customerName/widthPercent/WidthOutOfRange order/quantity/container/UnknownDestination " +
        "order/carrier/container/DifferentSection order/reference/order/OrderConflict order/tracking/order/ReorderDenied");

    private static void OutdatedDataset()
    {
        var original = PersonalizationJson.Read(Load("Outdated"));
        var old = LayoutResolver.Resolve(Form(previous: true), original);
        Check.Equal(0, old.Diagnostics.Length);
        Check.Equal("legacyField:auto customerName:100 deliveryDate:80", Items(old.Layout.Sections[0].Groups[0]));
        Check.Equal("quantity:50", Items(old.Layout.Sections[0].Groups[2]));
        Verify("Outdated", "customerName:100 quantity:50 deliveryDate:50 reference:auto", Shipping,
            "screen/legacyField//UnknownComponent order/quantity/container/UnknownDestination " +
            "order/deliveryDate/widthPercent/WidthOutOfRange");
    }

    private static void SwitchAndReset()
    {
        var screen = Form();
        var baseline = Check.Snapshot(LayoutResolver.Resolve(screen, Personalization.Empty));
        var b = PersonalizationJson.Read(Load("Combined"));
        string direct = Check.Snapshot(LayoutResolver.Resolve(screen, b));
        foreach (string a in new[] { "Relocated", "Invalid", "Outdated", "Resized", "Reordered" })
        {
            var first = LayoutResolver.Resolve(screen, PersonalizationJson.Read(Load(a)));
            Check.Equal(false, Check.Snapshot(first) == direct);
            Check.Equal(direct, Check.Snapshot(LayoutResolver.Resolve(screen, b)));
            var reset = PersonalizationJson.Read(Load("Default"));
            Check.Equal(baseline, Check.Snapshot(LayoutResolver.Resolve(screen, reset)));
            Check.Equal(direct, Check.Snapshot(LayoutResolver.Resolve(screen, b)));
        }
    }
}
