namespace Sivas.Personalization.Core.Checks;

internal static class JsonChecks
{
    public static void Register(List<Action> checks) => checks.AddRange([
        RoundTrip, ExportOnlyDeviations, ExportOnlyPermittedWidths, UnreadableAndUnsupported, PartialRecovery,
        UnknownProperties, UnavailableIds, DuplicateProperties, ExportEffectiveOrders, ExactNumbers,
        WidthPrecisionLimit, DocumentDepthLimit, OrderIntegerLimit,
        EditedLayoutReplaysWithExactValues, EditedExportKeepsNecessarySlotAndAutomaticWidth,
        ReversingRepeatedEditsRestoresEmptyExport, EditedExportOmitsUnauthorizedFieldWithoutLosingRequest,
        EditedExportOmitsUnauthorizedGroupAndItsSlot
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

    private static void ExportOnlyPermittedWidths()
    {
        const string source = """
            {"version":1,"components":{"B":{"widthPercent":40,"container":"to","order":1},"C":{"widthPercent":35}}}
            """;
        var entry = PersonalizationJson.Read(source);
        LayoutDeclaration Form(bool resize, bool receive = true, decimal maximum = 50) => new([
            new("section", LayoutKind.Section),
            new("from", LayoutKind.Group, "section", "from"),
            new("B", LayoutKind.Item, "from", "B", new(45, CanMove: true)),
            new("C", LayoutKind.Item, "from", "C", new(60), IsVisible: false),
            new("to", LayoutKind.Group, "section", "to", new(MaxWidthPercent: maximum, CanResize: resize, CanReceive: receive))
        ]);

        var locked = Form(false);
        var exported = PersonalizationJson.Write(locked, entry);
        Check.Equal("""{"version":1,"components":{"B":{"container":"to","order":1},"C":{"widthPercent":35}}}""", exported);
        var saved = PersonalizationJson.Read(exported);
        var result = LayoutResolver.Resolve(locked, saved);
        Check.Equal(0, result.Diagnostics.Length);
        Check.Equal(45m, result.Layout.Sections[0].Groups[1].Items.Single().WidthPercent);
        Check.Equal(exported, PersonalizationJson.Write(locked, saved));

        // Regrant can reactivate the original request, but cannot revive it from a saved export.
        var unlocked = Form(true);
        decimal? Width(Personalization document) =>
            LayoutResolver.Resolve(unlocked, document).Layout.Sections[0].Groups[1].Items.Single().WidthPercent;
        Check.Equal(45m, Width(saved));
        Check.Equal(40m, Width(entry));
        Check.Equal(source, entry.SourceJson);

        // A refused move leaves the valid width at home. A permitted cap preserves the request.
        Check.Equal("""{"version":1,"components":{"B":{"widthPercent":40},"C":{"widthPercent":35}}}""",
            PersonalizationJson.Write(Form(false, receive: false), entry));
        var capped = Form(true, maximum: 30);
        var cappedExport = PersonalizationJson.Read(PersonalizationJson.Write(capped, entry));
        Check.Equal(40m, cappedExport.Components["B"].WidthPercent);
        Check.Equal(30m, LayoutResolver.Resolve(capped, cappedExport).Layout.Sections[0].Groups[1].Items.Single().WidthPercent);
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

    private static void ExportEffectiveOrders()
    {
        const string input = """
            {"version":1,"components":{"name":{"order":1},"date":{"order":1}}}
            """;
        var requests = PersonalizationJson.Read(input);
        var screen = Screen();
        Check.Equal("""{"version":1,"components":{}}""", PersonalizationJson.Write(screen, requests));
        Check.Equal(1, requests.Components["name"].Order);
        Check.Equal(1, requests.Components["date"].Order);
        Check.Equal(input, requests.SourceJson);

        // A later declaration may allow the losing request. Only the original
        // import retains it. The exported snapshot must not revive the conflict.
        var changed = new LayoutDeclaration([
            new("main", LayoutKind.Section), new("one", LayoutKind.Group, "main", "address"),
            new("a", LayoutKind.Item, "one", "added"), new("d", LayoutKind.Item, "one", "date")
        ]);
        var snapshot = PersonalizationJson.Read(PersonalizationJson.Write(screen, requests));
        string? First(Personalization value) =>
            LayoutResolver.Resolve(changed, value).Layout.Sections[0].Groups[0].Items[0].Id;
        Check.Equal("date", First(requests));
        Check.Equal("added", First(snapshot));

        foreach (var (name, date, expected) in new[]
        {
            (2, 2, """{"name":{"order":2}}"""),
            (3, 5, "{}"),
            (10, 1, """{"date":{"order":1}}""")
        })
        {
            var layout = PersonalizationJson.Read(
                "{\"version\":1,\"components\":{\"name\":{\"order\":" + name + "},\"date\":{\"order\":" + date + "}}}");
            var exported = PersonalizationJson.Write(screen, layout);
            Check.Equal("{\"version\":1,\"components\":" + expected + "}", exported);
            var replay = LayoutResolver.Resolve(screen, PersonalizationJson.Read(exported));
            Check.Equal(0, replay.Diagnostics.Length);
            Check.Equal(Check.Snapshot(LayoutResolver.Resolve(screen, layout).Layout), Check.Snapshot(replay.Layout));
        }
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

    private static LayoutDeclaration EditingScreen(bool shippingAvailable = true) => new([
        new("main", LayoutKind.Section),
        new("one", LayoutKind.Group, "main", "address"),
        new("A", LayoutKind.Item, "one", "A", new(75, CanMove: true)),
        new("B", LayoutKind.Item, "one", "B", new(30), IsVisible: false),
        new("C", LayoutKind.Item, "one", "C", new(MinWidthPercent: 20)),
        new("D", LayoutKind.Item, "one", "D", new(45)),
        new("two", LayoutKind.Group, "main", "shipping", new(MaxWidthPercent: 50),
            IsAuthorized: shippingAvailable),
        new("X", LayoutKind.Item, "two", "X", new(40))
    ]);

    private static EditOutcome Edit(LayoutDeclaration screen, Personalization preferences, string id, LayoutEdit edit)
    {
        var outcome = LayoutEditor.Apply(screen, preferences, id, edit);
        Check.Equal(null, outcome.Error);
        return outcome;
    }

    private static ResolutionResult Replay(LayoutDeclaration screen, EditOutcome edited,
        LayoutDeclaration freshScreen, string expectedJson)
    {
        var generated = PersonalizationJson.Write(screen, edited.Preferences);
        Check.Equal(expectedJson, generated);
        var reloaded = PersonalizationJson.Read(generated);
        Check.Equal(0, reloaded.Diagnostics.Length);
        var replay = LayoutResolver.Resolve(freshScreen, reloaded);
        Check.Equal(0, replay.Diagnostics.Count(d => d.Code != "WidthAdjusted"));
        Check.Equal(Check.Snapshot(edited.Result.Layout), Check.Snapshot(replay.Layout));
        Check.Equal(generated, PersonalizationJson.Write(freshScreen, reloaded));
        return replay;
    }

    private static void ExpectGroup(ResolvedGroup group, string id, ResolvedItem[] items)
    {
        Check.Equal(id, group.Id);
        Check.Equal(Check.Snapshot(items), Check.Snapshot(group.Items));
    }

    private static void EditedLayoutReplaysWithExactValues()
    {
        var screen = EditingScreen();
        var resized = Edit(screen, Personalization.Empty, "A", new LayoutEdit.Width(60));
        var first = Edit(screen, resized.Preferences, "D", new LayoutEdit.Position(2));
        var second = Edit(screen, first.Preferences, "C", new LayoutEdit.Position(2));
        var reordered = Replay(screen, second, EditingScreen(),
            """{"version":1,"components":{"A":{"widthPercent":60},"C":{"order":2},"D":{"order":3}}}""");
        ExpectGroup(reordered.Layout.Sections.Single().Groups[0], "address", [
            new("A", "A", 1, 60, true),
            new("C", "C", 2, null, true) { AutomaticMinWidthPercent = 20 },
            new("D", "D", 3, 45, true),
            new("B", "B", 4, 30, false)
        ]);

        var moved = Edit(screen, second.Preferences, "A", new LayoutEdit.Move("shipping", 1));
        const decimal preciseWidth = 79.228162514264337593543950335m;
        var edited = Edit(screen, moved.Preferences, "D", new LayoutEdit.Width(preciseWidth));
        const string expected = """
            {"version":1,"components":{"A":{"widthPercent":60,"container":"shipping","order":1},"C":{"order":1},"D":{"widthPercent":79.228162514264337593543950335,"order":2}}}
            """;
        var replay = Replay(screen, edited, EditingScreen(), expected);
        var groups = replay.Layout.Sections.Single().Groups;
        ExpectGroup(groups[0], "address", [
            new("C", "C", 1, null, true) { AutomaticMinWidthPercent = 20 },
            new("D", "D", 2, preciseWidth, true),
            new("B", "B", 3, 30, false)
        ]);
        ExpectGroup(groups[1], "shipping", [new("A", "A", 1, 50, true), new("X", "X", 2, 40, true)]);
        var adjustment = replay.Diagnostics.Single();
        Check.Equal("WidthAdjusted", adjustment.Code);
        Check.Equal("A", adjustment.ComponentId);
    }

    private static void EditedExportKeepsNecessarySlotAndAutomaticWidth()
    {
        static LayoutDeclaration ThreeResidents() => new(EditingScreen().Entries.Where(n => n.Id != "D"));
        var screen = ThreeResidents();
        var entry = PersonalizationJson.Read("""{"version":1,"components":{"B":{"order":2},"C":{"order":1}}}""");
        var edited = Edit(screen, entry, "A", new LayoutEdit.Width(40));
        var replay = Replay(screen, edited, ThreeResidents(),
            """{"version":1,"components":{"A":{"widthPercent":40},"B":{"order":2},"C":{"order":1}}}""");
        ExpectGroup(replay.Layout.Sections.Single().Groups[0], "address", [
            new("C", "C", 1, null, true) { AutomaticMinWidthPercent = 20 },
            new("B", "B", 2, 30, false),
            new("A", "A", 3, 40, true)
        ]);
    }

    private static void ReversingRepeatedEditsRestoresEmptyExport()
    {
        var screen = EditingScreen();
        const string empty = """{"version":1,"components":{}}""";
        var entry = PersonalizationJson.Read(empty);
        var working = entry;
        var baseline = Check.Snapshot(LayoutResolver.Resolve(screen, entry).Layout);
        for (int cycle = 0; cycle < 3; cycle++)
        {
            var resized = Edit(screen, working, "A", new LayoutEdit.Width(40));
            Check.Equal("""{"version":1,"components":{"A":{"widthPercent":40}}}""",
                PersonalizationJson.Write(screen, resized.Preferences));
            var moved = Edit(screen, resized.Preferences, "D", new LayoutEdit.Position(2));
            Check.Equal("""{"version":1,"components":{"A":{"widthPercent":40},"D":{"order":2}}}""",
                PersonalizationJson.Write(screen, moved.Preferences));
            var reordered = Edit(screen, moved.Preferences, "D", new LayoutEdit.Position(4));
            var restored = Edit(screen, reordered.Preferences, "A", new LayoutEdit.Width(75));
            var replay = Replay(screen, restored, EditingScreen(), empty);
            Check.Equal(baseline, Check.Snapshot(replay.Layout));
            Check.Equal(0, restored.Preferences.Components.Count);
            working = restored.Preferences;
        }

        Check.Equal(empty, entry.SourceJson);
        Check.Equal(0, entry.Components.Count);
    }

    private static void EditedExportOmitsUnauthorizedFieldWithoutLosingRequest()
    {
        const string source = """
            {"version":1,"components":{"date":{"widthPercent":60,"future":false}}}
            """;
        var entry = PersonalizationJson.Read(source);
        var screen = Screen(false);
        var edited = Edit(screen, entry, "name", new LayoutEdit.Width(55));
        var replay = Replay(screen, edited, Screen(false),
            """{"version":1,"components":{"name":{"widthPercent":55}}}""");
        ExpectGroup(replay.Layout.Sections.Single().Groups[0], "address", [
            new("n", "name", 1, 55, true), new("internal", null, 2, null, true)
        ]);
        Check.Equal(source, edited.Preferences.SourceJson);
        Check.Equal("future", edited.Preferences.Diagnostics.Single().Property);
        Check.Equal(new ComponentPreference(60), entry.Components.Single().Value);
        Check.Equal(new ComponentPreference(60), edited.Preferences.Components["date"]);

        var restored = LayoutResolver.Resolve(Screen(), edited.Preferences);
        ExpectGroup(restored.Layout.Sections.Single().Groups[0], "address", [
            new("n", "name", 1, 55, true), new("d", "date", 2, 60, true),
            new("internal", null, 3, null, true)
        ]);
    }

    private static void EditedExportOmitsUnauthorizedGroupAndItsSlot()
    {
        const string source = """
            {"version":1,"components":{"A":{"widthPercent":60,"container":"shipping","order":2}}}
            """;
        var screen = EditingScreen(false);
        var entry = PersonalizationJson.Read(source);
        var edited = Edit(screen, entry, "D", new LayoutEdit.Width(48));
        var replay = Replay(screen, edited, EditingScreen(false),
            """{"version":1,"components":{"A":{"widthPercent":60},"D":{"widthPercent":48}}}""");
        ExpectGroup(replay.Layout.Sections.Single().Groups.Single(), "address", [
            new("A", "A", 1, 60, true), new("B", "B", 2, 30, false),
            new("C", "C", 3, null, true) { AutomaticMinWidthPercent = 20 },
            new("D", "D", 4, 48, true)
        ]);
        Check.Equal(source, edited.Preferences.SourceJson);
        Check.Equal(new ComponentPreference(60, "shipping", 2), edited.Preferences.Components["A"]);

        var restored = LayoutResolver.Resolve(EditingScreen(), edited.Preferences);
        ExpectGroup(restored.Layout.Sections.Single().Groups[1], "shipping", [
            new("X", "X", 1, 40, true), new("A", "A", 2, 50, true)
        ]);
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
