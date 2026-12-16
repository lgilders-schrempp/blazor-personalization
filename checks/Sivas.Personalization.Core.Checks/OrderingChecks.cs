namespace Sivas.Personalization.Core.Checks;

internal static class OrderingChecks
{
    public static void Register(List<Action> checks) => checks.AddRange([
        OneBasedPositions, FixedSlots, ArrivalVeto, CompactFixedResidents, MovementPrecedesOrder,
        HiddenSlots, DeclarationWinsTies, ExplicitSlotRoundTrip, RedundantSlotFollowsNewDefaults, SlotRoundTrips
    ]);

    private static LayoutDeclaration Screen(string locals = "ABCD", string destination = "",
        string locked = "", string hidden = "", bool lockTarget = false)
    {
        var nodes = new List<LayoutNode>
        {
            new("s", LayoutKind.Section),
            new("source", LayoutKind.Group, "s", "from"),
            new("target", LayoutKind.Group, "s", "to", new(CanReorder: lockTarget ? false : null))
        };
        foreach (char id in locals + destination)
            nodes.Add(new(id.ToString(), LayoutKind.Item, locals.Contains(id) ? "source" : "target",
                id == '_' ? null : id.ToString(), new(CanReorder: !locked.Contains(id), CanMove: true),
                IsVisible: !hidden.Contains(id)));
        return new LayoutDeclaration(nodes);
    }

    private static Personalization Requests(string fields) =>
        PersonalizationJson.Read("""{"version":1,"components":""" + fields + "}");

    private static string Sequence(ResolutionResult result, bool visibleOnly = false) =>
        string.Join("|", result.Layout.Sections.Single().Groups.Select(group =>
            string.Concat(group.Items.Where(item => !visibleOnly || item.IsVisible).Select(item => item.Key))));

    private static void Expect(LayoutDeclaration screen, string fields, string expected, string diagnostics = "")
    {
        var result = LayoutResolver.Resolve(screen, Requests(fields));
        Check.Equal(expected, Sequence(result));
        Check.Equal(diagnostics, string.Join(",", result.Diagnostics.Select(d => $"{d.ComponentId}:{d.Code}")));
        Check.Equal(true, result.Diagnostics.All(d => d.SectionKey == "s"));
    }

    private static void OneBasedPositions()
    {
        const string fields = """{"D":{"order":2}}""";
        Expect(Screen(), fields, "ADBC|");
        Expect(Screen("XABCD"), fields, "XDABC|");
        Expect(Screen("ACD"), fields, "ADC|");
        Expect(Screen("BACD"), fields, "BDAC|");
        Expect(Screen(), """{"D":{"order":5}}""", "ABCD|", "D:OrderOutOfRange");
        Expect(Screen(), """{"D":{"order":0}}""", "ABCD|", "D:InvalidProperty");
    }

    private static void FixedSlots()
    {
        var screen = Screen("ABC", locked: "B");
        Expect(screen, """{"C":{"order":1}}""", "CBA|");
        Expect(screen, """{"C":{"order":2}}""", "ABC|", "C:FixedSlot");
        Expect(Screen("A_CD"), """{"D":{"order":1}}""", "D_AC|");
        Expect(Screen("A_CD"), """{"D":{"order":2}}""", "A_CD|", "D:FixedSlot");
        Expect(Screen("ABC", "DE", lockTarget: true), """{"E":{"order":1}}""", "ABC|DE", "E:ReorderDenied");
    }

    private static void ArrivalVeto()
    {
        const string move = """{"B":{"container":"to","order":1}}""";
        Expect(Screen("ABC", "DE", locked: "B"), move, "AC|DEB", "B:ReorderDenied");
        Expect(Screen("ABC", "DE", lockTarget: true), move, "AC|DEB", "B:ReorderDenied");
    }

    private static void CompactFixedResidents()
    {
        Expect(Screen("ABCD", locked: "CD"), """{"A":{"container":"to"},"B":{"container":"to"}}""", "CD|AB");
        Expect(Screen("ABCDE", locked: "BD"), """{"A":{"container":"to"}}""", "CBED|A");
        Expect(Screen("ABC_D", locked: "D"), """{"C":{"container":"to"},"A":{"container":"to"}}""", "B_D|AC");
    }

    private static void MovementPrecedesOrder()
    {
        Expect(Screen(), """{"D":{"container":"missing","order":1}}""", "ABCD|", "D:UnknownDestination");
        Expect(Screen(), """{"D":{"container":"to","order":2}}""", "ABC|D", "D:OrderOutOfRange");
        Expect(Screen("ABC", "DE"), """{"D":{"container":"from"},"B":{"container":"to"}}""", "ACD|EB");
        Expect(Screen("ABC", "DE"), """{"A":{"container":"to","order":2},"C":{"order":2}}""", "BC|DAE");
    }

    private static void HiddenSlots()
    {
        var request = Requests("""{"D":{"order":2}}""");
        var hidden = LayoutResolver.Resolve(Screen(hidden: "A"), request);
        Check.Equal("ADBC|", Sequence(hidden));
        Check.Equal("DBC|", Sequence(hidden, true));
        Check.Equal(2, hidden.Layout.Sections[0].Groups[0].Items[1].Order);
        Check.Equal("ADBC|", Sequence(LayoutResolver.Resolve(Screen(), request), true));
        var moved = LayoutResolver.Resolve(Screen("ABC", "DE", hidden: "B"),
            Requests("""{"B":{"container":"to","order":1}}"""));
        Check.Equal("AC|BDE", Sequence(moved));
        Check.Equal("AC|DE", Sequence(moved, true));
    }

    private static void DeclarationWinsTies()
    {
        Expect(Screen(), """{"D":{"order":2},"C":{"order":2}}""", "ACBD|", "D:OrderConflict");
        Expect(Screen("ABC", "DE"), """{"E":{"order":1},"C":{"container":"to","order":1}}""",
            "AB|CDE", "E:OrderConflict");
    }

    private static void RedundantSlotFollowsNewDefaults()
    {
        var requests = Requests("""{"A":{"order":1},"D":{"order":3}}""");
        var json = PersonalizationJson.Write(Screen(), requests);
        Check.Equal("""{"version":1,"components":{"D":{"order":3}}}""", json);
        var reloaded = PersonalizationJson.Read(json);
        Check.Equal("ABDC|", Sequence(LayoutResolver.Resolve(Screen(), reloaded)));
        Check.Equal("XADBC|", Sequence(LayoutResolver.Resolve(Screen("XABCD"), reloaded)));
    }

    private static void SlotRoundTrips()
    {
        // Exhaust the 64 combinations of omitted or one-based requests in a three-item group.
        var screen = Screen("ABC");
        for (int a = 0; a <= 3; a++)
        for (int b = 0; b <= 3; b++)
        for (int c = 0; c <= 3; c++)
        {
            var orders = new Dictionary<string, int> { ["A"] = a, ["B"] = b, ["C"] = c };
            var fields = orders.Where(pair => pair.Value > 0)
                .ToDictionary(pair => pair.Key, pair => new { order = pair.Value });
            var requests = Requests(Check.Snapshot(fields));
            var json = PersonalizationJson.Write(screen, requests);
            var reloaded = PersonalizationJson.Read(json);
            Check.Equal(Sequence(LayoutResolver.Resolve(screen, requests)),
                Sequence(LayoutResolver.Resolve(screen, reloaded)));
            Check.Equal(json, PersonalizationJson.Write(screen, reloaded));
        }
    }

    private static void ExplicitSlotRoundTrip()
    {
        var screen = Screen("ABC");
        var requests = Requests("""{"B":{"order":2},"C":{"order":1}}""");
        var reloaded = PersonalizationJson.Read(PersonalizationJson.Write(screen, requests));
        Check.Equal("CBA|", Sequence(LayoutResolver.Resolve(screen, requests)));
        Check.Equal("CBA|", Sequence(LayoutResolver.Resolve(screen, reloaded)));
    }
}
