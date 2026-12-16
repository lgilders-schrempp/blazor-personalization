namespace Sivas.Personalization.Core.Checks;

internal static class JsonChecks
{
    public static void Register(List<Action> checks) => checks.AddRange([
        RoundTrip, ExportOnlyDeviations, UnreadableAndUnsupported, PartialRecovery,
        UnknownProperties, UnavailableIds, DuplicateProperties, ExplicitSlotSurvivesExport, ExactNumbers,
        WidthPrecisionLimit, DocumentDepthLimit, OrderIntegerLimit
    ]);

    private static LayoutDeclaration Screen(bool available = true) => new([
        new("main", LayoutKind.Section),
        new("one", LayoutKind.Group, "main", "address"),
        new("n", LayoutKind.Item, "one", "name", new(75, CanMove: true)),
        new("d", LayoutKind.Item, "one", "date", new(CanMove: true), IsAuthorized: available),
        new("internal", LayoutKind.Item, "one"),
        new("two", LayoutKind.Group, "main", "shipping")
    ]);

    private static void RoundTrip()
    {
        const string source = """
            {"version":1,"components":{"date":{"container":"shipping","order":1},"name":{"widthPercent":50.5}}}
            """;
        var first = PersonalizationJson.Read(source);
        var second = PersonalizationJson.Read(PersonalizationJson.Write(Screen(), first));
        Check.Equal(0, first.Diagnostics.Length);
        Check.Equal(0, second.Diagnostics.Length);
        Check.Equal(2, second.Components.Count);
        Check.Equal(new ComponentPreference(50.5m), second.Components["name"]);
        Check.Equal(new ComponentPreference(null, "shipping", 1), second.Components["date"]);
        Check.Equal(source, first.SourceJson);
    }

    private static void ExportOnlyDeviations()
    {
        const string reset = """{"version":1,"components":{}}""";
        var original = PersonalizationJson.Read("""
            {"version":1,"components":{"name":{"order":1,"container":"address","widthPercent":75},
             "date":{"widthPercent":25},"internal":{"order":1}}}
            """);
        Check.Equal("""{"version":1,"components":{"date":{"widthPercent":25}}}""",
            PersonalizationJson.Write(Screen(), original));
        Check.Equal(reset, PersonalizationJson.Write(Screen(), Personalization.Empty));
        var empty = PersonalizationJson.Read(reset);
        Check.Equal(Check.Snapshot(LayoutResolver.Resolve(Screen(), Personalization.Empty)),
            Check.Snapshot(LayoutResolver.Resolve(Screen(), empty)));
    }

    private static void UnreadableAndUnsupported()
    {
        var baseline = LayoutResolver.Resolve(Screen(), Personalization.Empty).Layout;
        foreach (var source in new string?[] { null, "\uD800", "{", "[]", "{}", """{"version":1,"components":null}""",
            """{"version":1,"components":{"\uD800":{"order":2}}}""", """{"version":2,"components":{}}""" })
        {
            var prefs = PersonalizationJson.Read(source);
            var result = LayoutResolver.Resolve(Screen(), prefs);
            Check.Equal(Check.Snapshot(baseline), Check.Snapshot(result.Layout));
            var issue = result.Diagnostics.Single();
            Check.Equal(DiagnosticSeverity.Error, issue.Severity);
            Check.Equal(source?.Contains("version\":2") == true ? "UnsupportedVersion" : "InvalidDocument", issue.Code);
            Check.Equal(null, issue.SectionKey);
            Check.Equal(source, prefs.SourceJson);
        }
    }

    private static void PartialRecovery()
    {
        var prefs = PersonalizationJson.Read("""
            {"version":1,"components":{"name":{"widthPercent":150,"container":"shipping","order":1.5},
            "date":{"container":" ","order":1,"widthPercent":100}}}
            """);
        Check.Equal(new ComponentPreference(null, "shipping"), prefs.Components["name"]);
        Check.Equal(new ComponentPreference(100), prefs.Components["date"]);
        var result = LayoutResolver.Resolve(Screen(), prefs);
        Check.Equal("date:container,date:order,name:order,name:widthPercent",
            string.Join(",", result.Diagnostics.Select(d => $"{d.ComponentId}:{d.Property}")));
        Check.Equal(true, result.Diagnostics.All(d => d.SectionKey == "main"));
        foreach (var invalid in new[] { "0", "-1", "101", "null", "\"20\"", "false", "1e300" })
        {
            var bad = PersonalizationJson.Read("""{"version":1,"components":{"date":{"widthPercent":""" + invalid + "}}}");
            Check.Equal("InvalidProperty", bad.Diagnostics.Single().Code);
            Check.Equal(0, bad.Components.Count);
        }
    }

    private static void UnknownProperties()
    {
        const string source = """
            {"version":1,"future":true,"components":{"name":{"unknown":{},"widthPercent":45}}}
            """;
        var prefs = PersonalizationJson.Read(source);
        var result = LayoutResolver.Resolve(Screen(), prefs);
        Check.Equal(new ComponentPreference(45), prefs.Components["name"]);
        Check.Equal(2, result.Diagnostics.Length);
        Check.Equal(null, result.Diagnostics[0].SectionKey);
        Check.Equal("main", result.Diagnostics[1].SectionKey);
        Check.Equal(true, result.Diagnostics.All(d => d.Code == "UnknownProperty"));
        Check.Equal(source, prefs.SourceJson);
    }

    private static void UnavailableIds()
    {
        var prefs = PersonalizationJson.Read("""
            {"version":1,"components":{"date":{"widthPercent":60,"extra":false},"internal":{"widthPercent":20}}}
            """);
        var removed = new LayoutDeclaration(Screen().Entries.Where(n => n.Id != "date"));
        var result = LayoutResolver.Resolve(removed, prefs);
        Check.Equal(2, result.Diagnostics.Length);
        Check.Equal(true, result.Diagnostics.All(d => d.Code == "UnknownComponent" && d.SectionKey == null));
        Check.Equal(Check.Snapshot(result), Check.Snapshot(LayoutResolver.Resolve(Screen(false), prefs)));
        Check.Equal(60m, prefs.Components["date"].WidthPercent);
    }

    private static void ExplicitSlotSurvivesExport()
    {
        var requests = PersonalizationJson.Read("""
            {"version":1,"components":{"name":{"order":1},"date":{"order":1}}}
            """);
        var restored = PersonalizationJson.Read(PersonalizationJson.Write(Screen(), requests));
        Check.Equal(1, restored.Components["name"].Order);
        Check.Equal(1, restored.Components["date"].Order);
    }

    private static void ExactNumbers()
    {
        var requests = PersonalizationJson.Read("""
            {"version":1.0,"components":{"name":{"order":1.00000000000000000000000000001},
                "date":{"widthPercent":100.00000000000000000000000000001,"order":1e0}}}
            """);
        Check.Equal(2, requests.Diagnostics.Length);
        Check.Equal(new ComponentPreference(Order: 1), requests.Components.Single().Value);
        Check.Equal("UnsupportedVersion", PersonalizationJson.Read("""
            {"version":1.00000000000000000000000000001,"components":{}}
            """).Diagnostics.Single().Code);
    }

    private static void WidthPrecisionLimit()
    {
        static Personalization ReadWidth(string number) => PersonalizationJson.Read(
            """{"version":1,"components":{"name":{"container":"shipping","widthPercent":""" + number + "}}}");

        // The largest 96-bit coefficient at scales 28 and 27, plus the smallest positive width.
        foreach (var width in new[] { 1e-28m, 7.9228162514264337593543950335m, 79.228162514264337593543950335m })
        {
            var accepted = ReadWidth(Check.Snapshot(width));
            Check.Equal(0, accepted.Diagnostics.Length);
            Check.Equal(width, accepted.Components["name"].WidthPercent);
        }

        foreach (var number in new[]
        {
            "1e-29", "7.9228162514264337593543950336",
            "79.228162514264337593543950336", "33.33333333333333333333333333333"
        })
        {
            var preferences = ReadWidth(number);
            Check.Equal(new ComponentPreference(Container: "shipping"), preferences.Components["name"]);
            var result = LayoutResolver.Resolve(Screen(), preferences);
            var issue = result.Diagnostics.Single();
            Check.Equal("InvalidProperty", issue.Code);
            Check.Equal("widthPercent", issue.Property);
            var moved = result.Layout.Sections.Single().Groups[1].Items.Single();
            Check.Equal("name", moved.Id);
            Check.Equal(75m, moved.WidthPercent);
        }
    }

    private static void DocumentDepthLimit()
    {
        // The root counts as one level even when the remaining containers belong to an extension.
        static string Document(int depth) =>
            """{"version":1,"components":{"name":{"widthPercent":40}},"future":""" +
            new string('[', depth - 1) + "0" + new string(']', depth - 1) + "}";

        var screen = Screen();
        var accepted = LayoutResolver.Resolve(screen, PersonalizationJson.Read(Document(64)));
        Check.Equal("UnknownProperty", accepted.Diagnostics.Single().Code);
        Check.Equal(40m, accepted.Layout.Sections.Single().Groups[0].Items[0].WidthPercent);

        var source = Document(65);
        var rejected = PersonalizationJson.Read(source);
        Check.Equal(source, rejected.SourceJson);
        Check.Equal(0, rejected.Components.Count);
        var result = LayoutResolver.Resolve(screen, rejected);
        var issue = result.Diagnostics.Single();
        Check.Equal("InvalidDocument", issue.Code);
        Check.Equal(DiagnosticSeverity.Error, issue.Severity);
        Check.Equal(null, issue.SectionKey);
        Check.Equal(Check.Snapshot(LayoutResolver.Resolve(screen, Personalization.Empty).Layout),
            Check.Snapshot(result.Layout));
    }

    private static void OrderIntegerLimit()
    {
        var largest = PersonalizationJson.Read("""
            {"version":1,"components":{"name":{"order":2147483647,"widthPercent":40}}}
            """);
        Check.Equal(0, largest.Diagnostics.Length);
        Check.Equal(int.MaxValue, largest.Components["name"].Order);
        var result = LayoutResolver.Resolve(Screen(), largest);
        Check.Equal("OrderOutOfRange", result.Diagnostics.Single().Code);

        var overflow = PersonalizationJson.Read("""
            {"version":1,"components":{"name":{"order":2147483648,"widthPercent":40}}}
            """);
        Check.Equal(new ComponentPreference(40), overflow.Components["name"]);
        var issue = overflow.Diagnostics.Single();
        Check.Equal("InvalidProperty", issue.Code);
        Check.Equal("order", issue.Property);
        var recovered = LayoutResolver.Resolve(Screen(), overflow);
        Check.Equal(Check.Snapshot(result.Layout), Check.Snapshot(recovered.Layout));
        Check.Equal(40m, recovered.Layout.Sections.Single().Groups[0].Items[0].WidthPercent);
    }

    private static void DuplicateProperties()
    {
        var prefs = PersonalizationJson.Read("""
            {"version":1,"components":{"name":{"widthPercent":30,"widthPercent":50,"order":2},
              "date":{"order":1},"date":{"order":2}}}
            """);
        Check.Equal(new ComponentPreference(Order: 2), prefs.Components.Single().Value);
        Check.Equal("InvalidComponent,InvalidProperty", string.Join(",", prefs.Diagnostics.Select(d => d.Code)));
    }
}
