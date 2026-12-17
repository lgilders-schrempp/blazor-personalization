namespace Sivas.Personalization.Core.Checks;

internal static class EditChecks
{
    public static void Register(List<Action> checks) => checks.AddRange([
        InspectConstrainedWidth, RestoreAutomaticWidth, ReorderAfterEarlierSlotRequest,
        DropSupersededOrder, DropSupersededDefaultWithFixedAndHiddenSlots, ResolveChangedSlotWinner,
        RetainNecessarySlotReservation, ReserveFixedAndHiddenSlots, ResetIndependentRequests,
        PositionResetDropsRedundantOrder, FieldResetDropsHiddenRedundantOrder, ResetRetainsIndependentReservations,
        FieldResetRepairsDeparture, FieldResetPreservesNecessaryOrders, RefusedMoveBlocksLocalReordering,
        MoveToEmptyGroup, MoveIntoOrderVeto, RejectProtectedAndUnavailableEdits
    ]);

    private static LayoutDeclaration Screen(string locals = "ABCD", string destination = "",
        string locked = "", string hidden = "", string revoked = "", LayoutOptions? origin = null,
        LayoutOptions? target = null) => new([
        new("main", LayoutKind.Section),
        new("source", LayoutKind.Group, "main", "from", origin),
        new("target", LayoutKind.Group, "main", "to", target),
        .. (locals + destination).Select(id => new LayoutNode(id.ToString(), LayoutKind.Item,
            locals.Contains(id) ? "source" : "target", id.ToString(),
            new(id == 'A' ? null : locals.Contains(id) ? 75m : 50m,
                CanReorder: !locked.Contains(id), CanMove: true),
            IsVisible: !hidden.Contains(id), IsAuthorized: !revoked.Contains(id))),
        new("other", LayoutKind.Section),
        new("remote", LayoutKind.Group, "other", "remote"),
        new("T", LayoutKind.Item, "remote", "T", new(100))
    ]);

    private static Personalization Requests(string fields) =>
        PersonalizationJson.Read("""{"version":1,"components":""" + fields + "}");

    private static FieldOptions Inspect(LayoutDeclaration screen, Personalization preferences, string id) =>
        LayoutEditor.Inspect(screen, preferences, id) ??
        throw new InvalidOperationException($"Expected options for {id}.");

    private static EditOutcome Accept(LayoutDeclaration screen, Personalization preferences, string id, LayoutEdit edit)
    {
        var outcome = LayoutEditor.Apply(screen, preferences, id, edit);
        Check.Equal(null, outcome.Error);
        return outcome;
    }

    private static void Reject(LayoutDeclaration screen, Personalization preferences, string id, LayoutEdit edit)
    {
        var before = LayoutResolver.Resolve(screen, preferences);
        var outcome = LayoutEditor.Apply(screen, preferences, id, edit, before);
        Check.Equal(true, !string.IsNullOrWhiteSpace(outcome.Error));
        Check.Equal(true, ReferenceEquals(preferences, outcome.Preferences));
        Check.Equal(Check.Snapshot(before), Check.Snapshot(outcome.Result));
    }

    private static void ExpectPlacement(EditOutcome outcome, string sequence, string requests)
    {
        Check.Equal(sequence, string.Join("|", outcome.Result.Layout.Sections[0].Groups
            .Select(group => string.Concat(group.Items.Select(item => item.Key)))));
        Check.Equal(Check.Snapshot(Requests(requests).Components), Check.Snapshot(outcome.Preferences.Components));
    }

    private static ResolvedItem Item(EditOutcome outcome, string id) =>
        outcome.Result.Layout.Sections.SelectMany(section => section.Groups)
            .SelectMany(group => group.Items).Single(item => item.Id == id);

    private static void InspectConstrainedWidth()
    {
        var screen = Screen(destination: "X", origin: new(MinWidthPercent: 25), target: new(MaxWidthPercent: 50));
        var entry = Requests("""{"C":{"container":"to","order":1,"widthPercent":70}}""");
        var field = Inspect(screen, entry, "C");
        Check.Equal("C", field.Id);
        Check.Equal("from", field.DefaultGroup);
        Check.Equal(3, field.DefaultOrder);
        Check.Equal(75m, field.DefaultWidth);
        Check.Equal("to", field.Group);
        Check.Equal(1, field.Order);
        Check.Equal(50m, field.Width);
        Check.Equal(new ComponentPreference(70, "to", 1), field.Requested);
        Check.Equal(25m, field.Minimum);
        Check.Equal(50m, field.Maximum);
        Check.Equal(true, field.CanResize);

        Reject(screen, entry, "C", new LayoutEdit.Width(24));
        Reject(screen, entry, "C", new LayoutEdit.Width(51));
        var minimum = Accept(screen, entry, "C", new LayoutEdit.Width(25));
        Check.Equal(25m, Item(minimum, "C").WidthPercent);
        var maximum = Accept(screen, minimum.Preferences, "C", new LayoutEdit.Width(50));
        ExpectPlacement(maximum, "ABD|CX", """{"C":{"container":"to","order":1,"widthPercent":50}}""");
        Check.Equal(50m, Item(maximum, "C").WidthPercent);
        Check.Equal(new ComponentPreference(70, "to", 1), entry.Components["C"]);
        Check.Equal(entry.SourceJson, maximum.Preferences.SourceJson);
    }

    private static void RestoreAutomaticWidth()
    {
        var screen = Screen("A", origin: new(MinWidthPercent: 25, MaxWidthPercent: 80));
        Check.Equal(null, Inspect(screen, Personalization.Empty, "A").DefaultWidth);
        var resized = Accept(screen, Personalization.Empty, "A", new LayoutEdit.Width(40));
        ExpectPlacement(resized, "A|", """{"A":{"widthPercent":40}}""");
        Check.Equal(40m, Item(resized, "A").WidthPercent);

        var reset = Accept(screen, resized.Preferences, "A", new LayoutEdit.Width(null));
        ExpectPlacement(reset, "A|", "{}");
        var automatic = Item(reset, "A");
        Check.Equal(null, automatic.WidthPercent);
        Check.Equal(25m, automatic.AutomaticMinWidthPercent);
        Check.Equal(80m, automatic.AutomaticMaxWidthPercent);
    }

    private static void ReorderAfterEarlierSlotRequest()
    {
        var screen = Screen(revoked: "Z", destination: "Z");
        var entry = Requests("""{"B":{"widthPercent":65},"T":{"widthPercent":60},"Z":{"order":1}}""");
        var before = LayoutResolver.Resolve(screen, entry);
        var first = Accept(screen, entry, "D", new LayoutEdit.Position(2));
        ExpectPlacement(first, "ADBC|", """{"B":{"widthPercent":65},"D":{"order":2},"T":{"widthPercent":60},"Z":{"order":1}}""");
        var second = Accept(screen, first.Preferences, "C", new LayoutEdit.Position(2));
        const string expected = """{"B":{"widthPercent":65},"C":{"order":2},"D":{"order":3},"T":{"widthPercent":60},"Z":{"order":1}}""";
        ExpectPlacement(second, "ACDB|", expected);
        Check.Equal(Check.Snapshot(before.Diagnostics), Check.Snapshot(second.Result.Diagnostics));
        Check.Equal(Check.Snapshot(before.Layout.Sections[1]), Check.Snapshot(second.Result.Layout.Sections[1]));

        var sameSlot = Accept(screen, second.Preferences, "C", new LayoutEdit.Position(2));
        ExpectPlacement(sameSlot, "ACDB|", expected);
        Check.Equal(Check.Snapshot(before.Diagnostics), Check.Snapshot(sameSlot.Result.Diagnostics));
    }

    private static void DropSupersededOrder()
    {
        var screen = Screen();
        var entry = Requests("""{"B":{"widthPercent":65},"D":{"order":4}}""");
        var first = Accept(screen, entry, "B", new LayoutEdit.Position(1));
        ExpectPlacement(first, "BACD|", """{"B":{"widthPercent":65,"order":1},"D":{"order":4}}""");

        // A at 3 now implies B first. D's pre-existing redundant request is unrelated.
        var second = Accept(screen, first.Preferences, "A", new LayoutEdit.Position(3));
        ExpectPlacement(second, "BCAD|", """{"A":{"order":3},"B":{"widthPercent":65},"D":{"order":4}}""");
    }

    private static void DropSupersededDefaultWithFixedAndHiddenSlots()
    {
        var screen = Screen("ABCDE", locked: "B", hidden: "C");
        var first = Accept(screen, Personalization.Empty, "A", new LayoutEdit.Position(5));
        ExpectPlacement(first, "CBDEA|", """{"A":{"order":5}}""");
        var reserved = Accept(screen, first.Preferences, "D", new LayoutEdit.Position(4));
        ExpectPlacement(reserved, "CBEDA|", """{"A":{"order":5},"D":{"order":4}}""");

        var final = Accept(screen, reserved.Preferences, "E", new LayoutEdit.Position(1));
        ExpectPlacement(final, "EBCDA|", """{"A":{"order":5},"E":{"order":1}}""");
        Check.Equal(false, Item(final, "C").IsVisible);
        Check.Equal(0, final.Result.Diagnostics.Length);
        var reloaded = PersonalizationJson.Read(PersonalizationJson.Write(screen, final.Preferences));
        Check.Equal(Check.Snapshot(final.Preferences.Components), Check.Snapshot(reloaded.Components));
        Check.Equal(Check.Snapshot(final.Result.Layout), Check.Snapshot(LayoutResolver.Resolve(screen, reloaded).Layout));
    }

    private static void ResolveChangedSlotWinner()
    {
        var screen = Screen("ABC", "XY");
        var entry = Requests("""{"A":{"order":1},"C":{"order":1},"X":{"order":1},"Y":{"order":1}}""");
        var edited = Accept(screen, entry, "B", new LayoutEdit.Position(1));

        // C can no longer compete with B. The unrelated X/Y collision is still recoverable on load.
        ExpectPlacement(edited, "BAC|XY", """{"B":{"order":1},"X":{"order":1},"Y":{"order":1}}""");
        var warning = edited.Result.Diagnostics.Single();
        Check.Equal("OrderConflict", warning.Code);
        Check.Equal("Y", warning.ComponentId);
    }

    private static void RetainNecessarySlotReservation()
    {
        var screen = Screen();
        var entry = Requests("""{"B":{"order":2},"C":{"order":1}}""");
        var edited = Accept(screen, entry, "D", new LayoutEdit.Move("to"));
        ExpectPlacement(edited, "CBA|D", """{"B":{"order":2},"C":{"order":1},"D":{"container":"to"}}""");
        Check.Equal(0, edited.Result.Diagnostics.Length);
    }

    private static void ReserveFixedAndHiddenSlots()
    {
        var screen = Screen(locked: "B", hidden: "C");
        var field = Inspect(screen, Personalization.Empty, "D");
        Check.Equal("1,3,4", string.Join(",", field.Positions));
        Check.Equal(null, LayoutEditor.Inspect(screen, Personalization.Empty, "C"));
        var moved = Accept(screen, Personalization.Empty, "D", new LayoutEdit.Position(1));
        ExpectPlacement(moved, "DBAC|", """{"D":{"order":1}}""");
        Check.Equal(false, Item(moved, "C").IsVisible);
        Check.Equal(4, Item(moved, "C").Order);
        Reject(screen, moved.Preferences, "D", new LayoutEdit.Position(2));
        Reject(screen, moved.Preferences, "D", new LayoutEdit.Position(5));
    }

    private static void ResetIndependentRequests()
    {
        var screen = Screen(destination: "XY", target: new(MaxWidthPercent: 50));
        var entry = Requests("""{"C":{"order":1,"widthPercent":40},"X":{"widthPercent":35}}""");
        var moved = Accept(screen, entry, "C", new LayoutEdit.Move("to"));
        ExpectPlacement(moved, "ABD|XYC", """{"C":{"container":"to","widthPercent":40},"X":{"widthPercent":35}}""");

        var placed = Accept(screen, moved.Preferences, "C", new LayoutEdit.Position(2));
        const string placedRequests = """{"C":{"container":"to","order":2,"widthPercent":40},"X":{"widthPercent":35}}""";
        ExpectPlacement(placed, "ABD|XCY", placedRequests);
        var placedByMove = Accept(screen, entry, "C", new LayoutEdit.Move("to", 2));
        ExpectPlacement(placedByMove, "ABD|XCY", placedRequests);

        var width = Accept(screen, placed.Preferences, "C", new LayoutEdit.Width(null));
        ExpectPlacement(width, "ABD|XCY", """{"C":{"container":"to","order":2},"X":{"widthPercent":35}}""");
        Check.Equal(50m, Item(width, "C").WidthPercent);

        var order = Accept(screen, placed.Preferences, "C", new LayoutEdit.Position(null));
        ExpectPlacement(order, "ABD|XYC", """{"C":{"container":"to","widthPercent":40},"X":{"widthPercent":35}}""");
        var group = Accept(screen, placed.Preferences, "C", new LayoutEdit.Move(null));
        ExpectPlacement(group, "ABCD|XY", """{"C":{"widthPercent":40},"X":{"widthPercent":35}}""");
        var all = Accept(screen, width.Preferences, "C", new LayoutEdit.Reset());
        ExpectPlacement(all, "ABCD|XY", """{"X":{"widthPercent":35}}""");
        Check.Equal(75m, Item(all, "C").WidthPercent);
        Check.Equal(35m, Item(all, "X").WidthPercent);
    }

    private static void PositionResetDropsRedundantOrder()
    {
        var screen = Screen();
        var first = Accept(screen, Personalization.Empty, "C", new LayoutEdit.Position(1));
        var second = Accept(screen, first.Preferences, "B", new LayoutEdit.Position(2));
        var third = Accept(screen, second.Preferences, "D", new LayoutEdit.Position(2));
        ExpectPlacement(third, "CDBA|", """{"B":{"order":3},"C":{"order":1},"D":{"order":2}}""");

        // Resetting D restores the first layout. B must no longer be pinned at 3.
        var reset = Accept(screen, third.Preferences, "D", new LayoutEdit.Position(null));
        ExpectPlacement(reset, "CABD|", """{"C":{"order":1}}""");
        var json = PersonalizationJson.Write(screen, reset.Preferences);
        Check.Equal("""{"version":1,"components":{"C":{"order":1}}}""", json);
        var replay = PersonalizationJson.Read(json);
        Check.Equal(Check.Snapshot(first.Result.Layout), Check.Snapshot(LayoutResolver.Resolve(screen, replay).Layout));
        ExpectPlacement(Accept(screen, replay, "C", new LayoutEdit.Position(null)), "ABCD|", "{}");
    }

    private static void FieldResetDropsHiddenRedundantOrder()
    {
        var screen = Screen(hidden: "B");
        var entry = Requests("""{"B":{"order":3,"widthPercent":45},"C":{"order":1},"D":{"order":2,"widthPercent":60}}""");
        var reset = Accept(screen, entry, "D", new LayoutEdit.Reset());
        ExpectPlacement(reset, "CABD|", """{"B":{"widthPercent":45},"C":{"order":1}}""");
        Check.Equal(false, Item(reset, "B").IsVisible);
        Check.Equal(45m, Item(reset, "B").WidthPercent);
        Check.Equal(75m, Item(reset, "D").WidthPercent);
        Check.Equal(entry.SourceJson, reset.Preferences.SourceJson);
        Check.Equal(3, entry.Components["B"].Order);
    }

    private static void ResetRetainsIndependentReservations()
    {
        var screen = Screen("ABCDEFG");
        var entry = Requests("""
            {"B":{"order":2},"C":{"order":1},"D":{"order":4,"widthPercent":45},
             "E":{"order":5},"F":{"order":6},"G":{"order":6}}
            """);
        var reset = Accept(screen, entry, "D", new LayoutEdit.Position(null));
        // B is necessary, E was already redundant at import, and F still wins the collision.
        ExpectPlacement(reset, "CBADEFG|", """
            {"B":{"order":2},"C":{"order":1},"D":{"widthPercent":45},
             "E":{"order":5},"F":{"order":6},"G":{"order":6}}
            """);
        var warning = reset.Result.Diagnostics.Single();
        Check.Equal("OrderConflict", warning.Code);
        Check.Equal("G", warning.ComponentId);
    }

    private static void FieldResetRepairsDeparture()
    {
        var screen = Screen("ABC", "XY", locked: "Y");
        var resized = Accept(screen, Personalization.Empty, "C", new LayoutEdit.Width(45));
        var moved = Accept(screen, resized.Preferences, "C", new LayoutEdit.Move("to"));
        var reordered = Accept(screen, moved.Preferences, "X", new LayoutEdit.Position(3));
        ExpectPlacement(reordered, "AB|CYX", """{"C":{"widthPercent":45,"container":"to"},"X":{"order":3}}""");

        // X can no longer occupy slot 3 when C returns home. Y still owns slot 2.
        var reset = Accept(screen, reordered.Preferences, "C", new LayoutEdit.Reset());
        ExpectPlacement(reset, "ABC|XY", "{}");
        Check.Equal(75m, Item(reset, "C").WidthPercent);
        Check.Equal(0, reset.Result.Diagnostics.Length);
        Check.Equal("""{"version":1,"components":{}}""", PersonalizationJson.Write(screen, reset.Preferences));
    }

    private static void FieldResetPreservesNecessaryOrders()
    {
        var screen = Screen("ABCD", "XYZ", locked: "Y");
        var entry = Requests("""
            {"A":{"container":"archive","order":9},"B":{"order":2},"C":{"order":1},
             "D":{"container":"to","widthPercent":45},"T":{"widthPercent":60},"X":{"order":4}}
            """);
        var reset = Accept(screen, entry, "D", new LayoutEdit.Reset());

        // Preserve Z before X after D leaves, as well as the reservation at B's default slot.
        ExpectPlacement(reset, "CBAD|ZYX", """
            {"A":{"container":"archive","order":9},"B":{"order":2},"C":{"order":1},
             "T":{"widthPercent":60},"X":{"order":3}}
            """);
        Check.Equal("UnknownDestination", reset.Result.Diagnostics.Single().Code);
    }

    private static void RefusedMoveBlocksLocalReordering()
    {
        var screen = Screen("ABC", "X");
        var entry = Requests("""{"B":{"container":"archive","order":1}}""");
        var field = Inspect(screen, entry, "B");
        Check.Equal(new ComponentPreference(null, "archive", 1), field.Requested);
        Check.Equal(false, field.CanReorder);
        Check.Equal(true, !string.IsNullOrWhiteSpace(field.ReorderError));
        Check.Equal(0, field.Positions.Length);
        var local = field.Destinations.Single(d => d.Group == "from");
        Check.Equal(false, local.CanReorder);
        Check.Equal(0, local.Positions.Length);
        var before = LayoutResolver.Resolve(screen, entry);
        var blocked = LayoutEditor.Apply(screen, entry, "B", new LayoutEdit.Position(1), before);
        Check.Equal(field.ReorderError, blocked.Error);
        Check.Equal(true, ReferenceEquals(entry, blocked.Preferences));
        Check.Equal(true, ReferenceEquals(before, blocked.Result));
        Reject(screen, entry, "B", new LayoutEdit.Position(2));
        Reject(screen, entry, "B", new LayoutEdit.Move("from", 1));

        var resized = Accept(screen, entry, "B", new LayoutEdit.Width(35));
        ExpectPlacement(resized, "ABC|X", """{"B":{"container":"archive","order":1,"widthPercent":35}}""");
        Check.Equal(entry.SourceJson, resized.Preferences.SourceJson);
        var alternative = field.Destinations.Single(d => d.Group == "to");
        Check.Equal(true, alternative.CanReorder);
        Check.Equal("1,2", string.Join(",", alternative.Positions));
        var moved = Accept(screen, resized.Preferences, "B", new LayoutEdit.Move("to", 1));
        ExpectPlacement(moved, "AC|BX", """{"B":{"container":"to","order":1,"widthPercent":35}}""");
        Check.Equal(0, moved.Result.Diagnostics.Length);

        var cleared = Accept(screen, resized.Preferences, "B", new LayoutEdit.Move(null));
        ExpectPlacement(cleared, "ABC|X", """{"B":{"widthPercent":35}}""");
        Check.Equal(true, Inspect(screen, cleared.Preferences, "B").CanReorder);
        var reordered = Accept(screen, cleared.Preferences, "B", new LayoutEdit.Position(1));
        ExpectPlacement(reordered, "BAC|X", """{"B":{"widthPercent":35,"order":1}}""");
        var reset = Accept(screen, resized.Preferences, "B", new LayoutEdit.Reset());
        ExpectPlacement(reset, "ABC|X", "{}");
        Check.Equal(0, reset.Result.Diagnostics.Length);
    }

    private static void MoveToEmptyGroup()
    {
        var screen = Screen(target: new(MaxWidthPercent: 50));
        var target = Inspect(screen, Personalization.Empty, "C").Destinations.Single(group => group.Group == "to");
        Check.Equal(null, target.Error);
        Check.Equal(50m, target.Width);
        Check.Equal(1, target.Order);
        Check.Equal("1", string.Join(",", target.Positions));

        var moved = Accept(screen, Personalization.Empty, "C", new LayoutEdit.Move("to", 1));
        ExpectPlacement(moved, "ABD|C", """{"C":{"container":"to"}}""");
        Check.Equal(50m, Item(moved, "C").WidthPercent);
        var restored = Accept(screen, moved.Preferences, "C", new LayoutEdit.Move(null));
        ExpectPlacement(restored, "ABCD|", "{}");
        Check.Equal(75m, Item(restored, "C").WidthPercent);
    }

    private static void MoveIntoOrderVeto()
    {
        var screen = Screen(destination: "XY", target: new(CanReorder: false));
        var entry = Requests("""{"C":{"order":1}}""");
        var target = Inspect(screen, entry, "C").Destinations.Single(group => group.Group == "to");
        Check.Equal(null, target.Error);
        Check.Equal(false, target.CanReorder);
        Check.Equal(0, target.Positions.Length);
        Check.Equal(3, target.Order);
        Reject(screen, entry, "C", new LayoutEdit.Move("to", 1));

        var appended = Accept(screen, entry, "C", new LayoutEdit.Move("to"));
        ExpectPlacement(appended, "ABD|XYC", """{"C":{"container":"to"}}""");
        Check.Equal(0, appended.Result.Diagnostics.Length);
    }

    private static void RejectProtectedAndUnavailableEdits()
    {
        var screen = Screen(destination: "Z", revoked: "Z", origin: new(CanResize: false),
            target: new(MaxWidthPercent: 50));
        var options = Inspect(screen, Personalization.Empty, "C");
        Check.Equal(false, options.CanResize);
        Check.Equal(true, !string.IsNullOrWhiteSpace(options.ResizeError));
        Check.Equal(true, options.CanReorder);
        var target = options.Destinations.Single(group => group.Group == "to");
        Check.Equal(true, !string.IsNullOrWhiteSpace(target.Error));
        Check.Equal(null, LayoutEditor.Inspect(screen, Personalization.Empty, "Z"));

        Reject(screen, Personalization.Empty, "C", new LayoutEdit.Width(50));
        Reject(screen, Personalization.Empty, "C", new LayoutEdit.Move("to"));
        Reject(screen, Personalization.Empty, "Z", new LayoutEdit.Position(1));
        var permitted = Accept(screen, Personalization.Empty, "C", new LayoutEdit.Position(1));
        ExpectPlacement(permitted, "CABD|", """{"C":{"order":1}}""");
    }
}
