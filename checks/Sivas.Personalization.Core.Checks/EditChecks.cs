namespace Sivas.Personalization.Core.Checks;

internal static class EditChecks
{
    public static void Register(List<Action> checks) => checks.AddRange([
        ProjectedEdgeReplay, ProjectedArrivalReplay, SharedInspectionParity, LargeFormInspection, AutomaticArrivalWithDormantOrder, ProtectedArrivalWithDormantOrder,
        AdvertisedMoveReplay, StaleDestinationReplay, SectionInspectionBudget, DenseReorderBudget, DenseExportAndResetBudget, InspectConstrainedWidth, RestoreAutomaticWidth, ReorderAfterEarlierSlotRequest,
        DropSupersededOrder, DropSupersededDefaultWithFixedAndHiddenSlots, ResolveChangedSlotWinner,
        RetainNecessarySlotReservation, ReserveFixedAndHiddenSlots, ResetIndependentRequests,
        PositionResetDropsRedundantOrder, FieldResetDropsHiddenRedundantOrder, ResetRetainsIndependentReservations,
        FieldResetRepairsDeparture, FieldResetPreservesNecessaryOrders, FieldResetRestoresDormantOrders,
        RefusedMoveBlocksLocalReordering,
        MoveToEmptyGroup, MoveIntoOrderVeto, RejectProtectedAndUnavailableEdits,
        RecheckChangedDeclaration, RecheckChangedPreferences, RecheckUntrustedResult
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

    private static void RecheckChangedDeclaration()
    {
        var original = Screen("AB");
        var entry = Requests("""{"B":{"container":"to"}}""");
        var prior = LayoutResolver.Resolve(original, entry);
        foreach (bool remove in new[] { false, true })
        {
            // The input document and item keys survive a revocation or removal.
            var changed = new LayoutDeclaration(original.Entries
                .Where(n => !remove || n.Id != "to")
                .Select(n => n.Id == "to" ? n with { IsAuthorized = false } : n));
            var field = LayoutEditor.Inspect(changed, entry, "B", prior)!;
            Check.Equal("from", field.Group);
            Check.Equal(false, field.Destinations.Any(d => d.Group == "to"));
            var all = LayoutEditor.InspectAll(changed, entry, prior);
            Check.Equal(Check.Snapshot(field), Check.Snapshot(all.Single(f => f.Id == "B")));

            // Slot 1 was a no-op in the previous group. It cannot be accepted there now.
            var edit = LayoutEditor.Apply(changed, entry, "B", new LayoutEdit.Position(1), prior);
            Check.Equal(true, edit.Error != null);
            Check.Equal("UnknownDestination", edit.Result.Diagnostics.Single().Code);
            Check.Equal("from", edit.Result.Layout.Sections[0].Groups.Single().Id);
            Check.Equal(2, Item(edit, "B").Order);
        }
    }

    private static void RecheckChangedPreferences()
    {
        var screen = Screen("AB");
        var prior = LayoutResolver.Resolve(screen, Personalization.Empty);
        var entry = Requests("""{"B":{"widthPercent":40,"container":"to"}}""");
        Check.Equal(40m, LayoutEditor.Inspect(screen, entry, "B", prior)!.Width);
        Check.Equal("to", LayoutEditor.InspectAll(screen, entry, prior).Single(f => f.Id == "B").Group);
        var edit = LayoutEditor.Apply(screen, entry, "B", new LayoutEdit.Width(55), prior);
        Check.Equal(null, edit.Error);
        Check.Equal(55m, Item(edit, "B").WidthPercent);
        Check.Equal("B", edit.Result.Layout.Sections[0].Groups[1].Items.Single().Id);
    }

    private static void RecheckUntrustedResult()
    {
        var screen = Screen("AB", revoked: "B");
        var entry = Requests("""{"B":{"widthPercent":40}}""");
        var current = LayoutResolver.Resolve(screen, entry);
        var old = LayoutResolver.Resolve(Screen("AB"), entry);
        foreach (var offered in new[]
        {
            new ResolutionResult(old.Layout, old.Diagnostics),
            current with { Layout = old.Layout },
            current with { Diagnostics = [] }
        })
        {
            var fields = LayoutEditor.InspectAll(screen, entry, offered);
            Check.Equal(false, fields.Any(f => f.Id == "B"));
            var edit = LayoutEditor.Apply(screen, entry, "B", new LayoutEdit.Reset(), offered);
            Check.Equal(true, edit.Error != null);
            Check.Equal("UnknownComponent", edit.Result.Diagnostics.Single().Code);
            Check.Equal(Check.Snapshot(current), Check.Snapshot(edit.Result));
        }

        // Matching results still use the fast path. Origin metadata stays out of value equality.
        var rejected = LayoutEditor.Apply(screen, entry, "B", new LayoutEdit.Reset(), current);
        Check.Equal(true, ReferenceEquals(current, rejected.Result));
        var equivalent = new ResolutionResult(current.Layout, current.Diagnostics);
        Check.Equal(current, equivalent);
        Check.Equal(current.GetHashCode(), equivalent.GetHashCode());
    }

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

    private static void SharedInspectionParity()
    {
        var screen = Screen("ABCDE", "XYZ", locked: "BX", hidden: "C", revoked: "Z",
            target: new(MaxWidthPercent: 60));
        foreach (var preferences in new[] { Personalization.Empty,
            Requests("""{"D":{"container":"to","order":1},"B":{"container":"to"},"Y":{"container":"from"}}"""),
            Requests("""{"A":{"container":"remote","order":2},"X":{"order":5},"E":{"widthPercent":40}}""") })
        {
            var result = LayoutResolver.Resolve(screen, preferences);
            var expected = result.Layout.Sections.SelectMany(s => s.Groups).SelectMany(g => g.Items)
                .Where(i => i.IsVisible).Select(i => Inspect(screen, preferences, i.Id!)).ToArray();
            Check.Equal(Check.Snapshot(expected), Check.Snapshot(LayoutEditor.InspectAll(screen, preferences, result)));
        }
    }

    // EXP-007 compiles the same Layer 1 projection into the host and this console suite.
    private static void ProjectedEdgeReplay()
    {
        var screen = Screen(locked: "B", hidden: "A");
        var fields = LayoutEditor.InspectAll(screen, Personalization.Empty);
        var slots = Experiment.Core.InsertionProjection.Inspect(fields)["1,3,4"];
        Check.Equal(false, slots.ContainsKey(2));
        Check.Equal(true, slots.ContainsKey(1));
        Check.Equal(3, slots[3].Unshifted.Before);
        Check.Equal(4, slots[4].Earlier.After);
        Check.Equal(null, slots[4].Unshifted.After);
        var before = Accept(screen, Personalization.Empty, "D", new LayoutEdit.Position(slots[3].Unshifted.Before));
        var after = Accept(screen, Personalization.Empty, "C", new LayoutEdit.Position(slots[4].Earlier.After));
        foreach (var outcome in new[] { before, after })
        {
            var replay = LayoutResolver.Resolve(Screen(locked: "B"), outcome.Preferences);
            Check.Equal("ABDC", string.Concat(replay.Layout.Sections[0].Groups[0].Items.Select(i => i.Id)));
        }
    }

    private static void ProjectedArrivalReplay()
    {
        var screen = Screen("ABC", "DE", locked: "E");
        var fields = LayoutEditor.InspectAll(screen, Personalization.Empty);
        var choices = Experiment.Core.InsertionProjection.Inspect(fields)["1,3"][1].Unshifted;
        Check.Equal(1, choices.Before);
        Check.Equal(3, choices.After);
        var arrival = Accept(screen, Personalization.Empty, "B", new LayoutEdit.Move("to", choices.After));
        Check.Equal("DEB", string.Concat(arrival.Result.Layout.Sections[0].Groups[1].Items.Select(i => i.Id)));
        Reject(screen, Personalization.Empty, "B", new LayoutEdit.Move("to", 2));
        Reject(Screen("ABC", "DE", target: new(CanReceive: false)), Personalization.Empty,
            "B", new LayoutEdit.Move("to", choices.After));
    }

    private static void LargeFormInspection()
    {
        var nodes = new List<LayoutNode> { new("main", LayoutKind.Section) };
        for (int group = 0; group < 20; group++)
        {
            string key = $"group{group}";
            nodes.Add(new(key, LayoutKind.Group, "main", key));
            for (int j = 0; j < 20; j++)
            {
                string id = $"field{group}-{j}";
                nodes.Add(new(id, LayoutKind.Item, key, id, new(50, CanMove: true)));
            }
        }
        var screen = new LayoutDeclaration(nodes);
        var result = LayoutResolver.Resolve(screen, Personalization.Empty);
        var start = GC.GetAllocatedBytesForCurrentThread();
        var fields = LayoutEditor.InspectAll(screen, Personalization.Empty, result);
        var bytes = GC.GetAllocatedBytesForCurrentThread() - start;
        Check.Equal(400, fields.Length);
        Check.Equal(20, fields[0].Destinations.Length);
        Check.Equal(21, fields[0].Destinations[1].Order);
        Check.Equal(true, fields[0].Destinations[1].Positions == fields[19].Destinations[1].Positions);
        Check.Equal(true, fields[0].Positions == fields[19].Positions);
        // Compare both public paths on the same runtime and resolved screen.
        start = GC.GetAllocatedBytesForCurrentThread();
        foreach (var node in nodes.Where(node => node.Kind == LayoutKind.Item))
            _ = LayoutEditor.Inspect(screen, Personalization.Empty, node.Id!, result);
        var individual = GC.GetAllocatedBytesForCurrentThread() - start;
        Console.WriteLine($"400-field capability allocation {bytes / 1024} KiB shared, {individual / 1024} KiB individually");
        Check.Equal(true, bytes < 12 * 1024 * 1024);

        // Include previously moved fields in every destination. The cache must
        // distinguish arrivals before and after the inserted field.
        foreach (var count in new[] { 1, 20 })
        {
            var requests = Enumerable.Range(0, 20).SelectMany(g => Enumerable.Range(0, count)
                .Select(i => $"\"field{g}-{i}\":{{\"container\":\"group{(g + 1) % 20}\"}}"));
            var moved = Requests("{" + string.Join(',', requests) + "}");
            var resolved = LayoutResolver.Resolve(screen, moved);
            Check.Equal(0, resolved.Diagnostics.Length);
            start = GC.GetAllocatedBytesForCurrentThread();
            var options = LayoutEditor.InspectAll(screen, moved, resolved);
            bytes = GC.GetAllocatedBytesForCurrentThread() - start;
            Console.WriteLine($"400-field allocation with {count * 20} moves {bytes / 1024} KiB");
            Check.Equal(true, bytes < 12 * 1024 * 1024);
            Check.Equal(400, options.Length);
            foreach (var field in options.Where((_, index) => index % 17 == 0))
                Check.Equal(Check.Snapshot(Inspect(screen, moved, field.Id)), Check.Snapshot(field));
        }
    }

    private static void AutomaticArrivalWithDormantOrder()
    {
        var screen = Screen("AB", "CD", locked: "A");
        var entry = Requests("""{"A":{"container":"to"},"C":{"order":4}}""");
        var current = LayoutResolver.Resolve(screen, entry);
        Check.Equal("OrderOutOfRange", current.Diagnostics.Single().Code);
        var move = LayoutEditor.InspectAll(screen, entry, current).Single(f => f.Id == "B")
            .Destinations.Single(d => d.Group == "to");
        Check.Equal(3, move.Order);
        Check.Equal(null, move.Error);
        foreach (var position in new int?[] { null, 3 })
        {
            var accepted = Accept(screen, entry, "B", new LayoutEdit.Move("to", position));
            var replay = LayoutResolver.Resolve(screen,
                PersonalizationJson.Read(PersonalizationJson.Write(screen, accepted.Preferences)));
            foreach (var result in new[] { accepted.Result, replay })
            {
                var groups = result.Layout.Sections[0].Groups;
                Check.Equal(0, groups[0].Items.Length);
                Check.Equal("CDBA", string.Concat(groups[1].Items.Select(i => i.Id)));
                Check.Equal(0, result.Diagnostics.Length);
            }
        }
        Check.Equal(4, entry.Components["C"].Order);
    }

    private static void ProtectedArrivalWithDormantOrder()
    {
        var screen = Screen("AB", "C", locked: "AB");
        var entry = Requests("""{"A":{"container":"to"},"C":{"order":3}}""");
        var current = LayoutResolver.Resolve(screen, entry);
        Check.Equal("OrderOutOfRange", current.Diagnostics.Single().Code);
        var shared = LayoutEditor.InspectAll(screen, entry, current).Single(f => f.Id == "B");
        foreach (var field in new[] { shared, Inspect(screen, entry, "B") })
        {
            var target = field.Destinations.Single(d => d.Group == "to");
            Check.Equal(false, field.CanMove);
            Check.Equal(true, !string.IsNullOrEmpty(target.Error));
            Check.Equal(0, target.Positions.Length);
            Check.Equal(target.Error, LayoutEditor.Apply(screen, entry, "B", new LayoutEdit.Move("to"), current).Error);
        }
        Reject(screen, entry, "B", new LayoutEdit.Move("to"));
        // Once the competing request is reset both protected fields can move in order.
        var reset = Accept(screen, entry, "C", new LayoutEdit.Position(null));
        var accepted = Accept(screen, reset.Preferences, "B", new LayoutEdit.Move("to"));
        ExpectPlacement(accepted, "|CAB", """{"A":{"container":"to"},"B":{"container":"to"}}""");
    }

    // Repeat the independent review's generated two-group cases. A shared
    // projection is a promise about what the individual edit can actually do.
    private static void AdvertisedMoveReplay() => VerifyOffers(false);

    private static void StaleDestinationReplay()
    {
        var screen = Screen("AB", "D", locked: "D");
        var entry = Requests("""{"A":{"order":3},"B":{"container":"archived"}}""");
        var shared = LayoutEditor.InspectAll(screen, entry).Single(f => f.Id == "D");
        foreach (var field in new[] { shared, Inspect(screen, entry, "D") })
        {
            var target = field.Destinations.Single(d => d.Group == "from");
            Check.Equal(false, field.CanMove);
            Check.Equal(true, !string.IsNullOrEmpty(target.Error));
            Check.Equal(0, target.Positions.Length);
            Check.Equal(target.Error, LayoutEditor.Apply(screen, entry, "D", new LayoutEdit.Move("from")).Error);
        }
        Reject(screen, entry, "D", new LayoutEdit.Move("from"));
        var reset = Accept(screen, entry, "B", new LayoutEdit.Move(null));
        var accepted = Accept(screen, reset.Preferences, "D", new LayoutEdit.Move("from"));
        Check.Equal("ADB", string.Concat(accepted.Result.Layout.Sections[0].Groups[0].Items.Select(i => i.Id)));
        VerifyOffers(true);
    }

    private static void VerifyOffers(bool stale)
    {
        var random = new Random(4242);
        string Destination() => stale && random.Next(3) == 0 ? "archived" : random.Next(2) == 0 ? "g" : "h";
        int checkedMoves = 0;
        for (int sample = 0; sample < 1000; sample++)
        {
            int count = random.Next(2, 7);
            var fields = Enumerable.Range(0, count).Select(i =>
            {
                string key = ((char)('A' + i)).ToString();
                return new LayoutNode(key, LayoutKind.Item, random.Next(2) == 0 ? "g" : "h", key,
                    new(50, 5, 100, CanMove: true, CanReorder: random.Next(3) > 0));
            }).ToArray();
            var screen = new LayoutDeclaration([
                new("s", LayoutKind.Section), new("g", LayoutKind.Group, "s", "g"),
                new("h", LayoutKind.Group, "s", "h"), .. fields
            ]);
            var entry = Requests("{" + string.Join(',', fields.Select(f =>
                $"\"{f.Id}\":{{\"container\":\"{Destination()}\",\"order\":{random.Next(1, count + 1)}}}")) + "}");
            var current = LayoutResolver.Resolve(screen, entry);
            foreach (var field in LayoutEditor.InspectAll(screen, entry, current))
            foreach (var target in field.Destinations.Where(d => d.Error == null))
            foreach (var slot in target.Positions.Select(i => (int?)i).Append(null))
            {
                if (field.Group == target.Group && (slot == null || slot == field.Order)) continue;
                var edit = LayoutEditor.Apply(screen, entry, field.Id, new LayoutEdit.Move(target.Group, slot), current);
                Check.Equal(null, edit.Error);
                var result = edit.Result.Layout.Sections[0].Groups;
                var group = result.Single(g => g.Id == target.Group);
                Check.Equal(field.Id, group.Items[(slot ?? target.Order)!.Value - 1].Id);
                var json = PersonalizationJson.Write(screen, edit.Preferences);
                var replay = LayoutResolver.Resolve(screen, PersonalizationJson.Read(json)).Layout.Sections[0].Groups;
                foreach (var expected in result)
                    Check.Equal(true, expected.Items.SequenceEqual(replay.Single(g => g.Key == expected.Key).Items));
                checkedMoves++;
            }
        }
        // Keep the 14,419 previously successful offers in scope.
        Check.Equal(true, checkedMoves >= (stale ? 10000 : 14419));
        Console.WriteLine($"Verified {checkedMoves} advertised moves and replays");
    }

    // Each field can only move inside its own section, regardless of the total number of groups.
    private static void SectionInspectionBudget()
    {
        foreach (int count in new[] { 80, 100 })
        {
            var nodes = new List<LayoutNode>();
            for (int i = 0; i < count; i++)
            {
                nodes.Add(new($"s{i}", LayoutKind.Section));
                nodes.Add(new($"g{i}", LayoutKind.Group, $"s{i}", $"g{i}"));
                for (int j = 0; j < 400 / count; j++)
                {
                    var id = $"field{i}-{j}";
                    nodes.Add(new(id, LayoutKind.Item, $"g{i}", id, new(50, CanMove: true)));
                }
            }
            var screen = new LayoutDeclaration(nodes);
            var result = LayoutResolver.Resolve(screen, Personalization.Empty);
            var start = GC.GetAllocatedBytesForCurrentThread();
            var fields = LayoutEditor.InspectAll(screen, Personalization.Empty, result);
            var bytes = GC.GetAllocatedBytesForCurrentThread() - start;
            Console.WriteLine($"400 fields across {count} sections allocated {bytes / 1024} KiB");
            Check.Equal(400, fields.Length);
            Check.Equal(true, fields.All(f => !f.CanMove && f.Destinations.Single().Group == f.Group));
            Check.Equal("g0", Inspect(screen, Personalization.Empty, "field0-0").Destinations.Single().Group);
            Check.Equal(true, bytes < 12 * 1024 * 1024);
            Reject(screen, Personalization.Empty, "field0-0", new LayoutEdit.Move("g1"));
        }
    }

    private static void DenseExportAndResetBudget()
    {
        foreach (int size in new[] { 400, 1000 })
        {
            var screen = new LayoutDeclaration([
                new("s", LayoutKind.Section), new("g", LayoutKind.Group, "s", "g"),
                .. Enumerable.Range(0, size).Select(i => new LayoutNode($"f{i}", LayoutKind.Item, "g", $"f{i}"))
            ]);
            foreach (bool reversed in new[] { false, true })
            {
                var layout = Requests("{" + string.Join(',', Enumerable.Range(0, size)
                    .Select(i => $"\"f{i}\":{{\"order\":{(reversed ? size - i : i + 1)}}}")) + "}");
                var current = LayoutResolver.Resolve(screen, layout);
                var reset = new LayoutEdit.Position(null);
                // Warm the same operation before accounting only for the public call.
                PersonalizationJson.Write(screen, layout);
                LayoutEditor.Apply(screen, layout, "f0", reset, current);
                var start = GC.GetAllocatedBytesForCurrentThread();
                var json = PersonalizationJson.Write(screen, layout);
                var exportBytes = GC.GetAllocatedBytesForCurrentThread() - start;
                start = GC.GetAllocatedBytesForCurrentThread();
                var edit = LayoutEditor.Apply(screen, layout, "f0", reset, current);
                var resetBytes = GC.GetAllocatedBytesForCurrentThread() - start;
                Console.WriteLine($"{size} fields reversed={reversed} export {exportBytes / 1024} KiB reset {resetBytes / 1024} KiB");
                Check.Equal(true, exportBytes < 12 * 1024 * 1024 && resetBytes < 12 * 1024 * 1024);
                Check.Equal(null, edit.Error);
                Check.Equal(false, edit.Preferences.Components.ContainsKey("f0"));
                if (!reversed) Check.Equal(0, PersonalizationJson.Read(json).Components.Count);
                var replay = LayoutResolver.Resolve(screen, PersonalizationJson.Read(json));
                var after = LayoutResolver.Resolve(screen, PersonalizationJson.Read(PersonalizationJson.Write(screen, edit.Preferences)));
                foreach (var result in new[] { replay, edit.Result, after })
                {
                    Check.Equal(0, result.Diagnostics.Length);
                    var items = result.Layout.Sections[0].Groups[0].Items;
                    Check.Equal(size, items.Length);
                    for (int i = 0; i < size; i++)
                        Check.Equal($"f{(reversed ? size - 1 - i : i)}", items[i].Id);
                }
            }
        }
    }

    private static void DenseReorderBudget()
    {
        const int size = 400;
        var screen = new LayoutDeclaration([
            new("s", LayoutKind.Section), new("g", LayoutKind.Group, "s", "g"),
            .. Enumerable.Range(0, size).Select(i => new LayoutNode($"f{i}", LayoutKind.Item, "g", $"f{i}"))
        ]);
        var reverse = Requests("{" + string.Join(',', Enumerable.Range(0, size)
            .Select(i => $"\"f{i}\":{{\"order\":{size - i}}}")) + "}");
        var current = LayoutResolver.Resolve(screen, reverse);
        var start = GC.GetAllocatedBytesForCurrentThread();
        var edit = LayoutEditor.Apply(screen, reverse, "f0", new LayoutEdit.Position(1), current);
        var bytes = GC.GetAllocatedBytesForCurrentThread() - start;
        Console.WriteLine($"400-field dense reorder allocation {bytes / 1024} KiB");
        Check.Equal(null, edit.Error);
        Check.Equal(true, bytes < 12 * 1024 * 1024);
        var replay = LayoutResolver.Resolve(screen, PersonalizationJson.Read(PersonalizationJson.Write(screen, edit.Preferences)));
        foreach (var result in new[] { edit.Result, replay })
        {
            Check.Equal(0, result.Diagnostics.Length);
            var items = result.Layout.Sections[0].Groups[0].Items;
            Check.Equal("f0", items[0].Id);
            for (int i = 1; i < size; i++) Check.Equal($"f{size - i}", items[i].Id);
        }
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

    private static void FieldResetRestoresDormantOrders()
    {
        var screen = Screen("ABC");
        var entry = Requests("""{"A":{"order":3},"B":{"container":"archive"},"C":{"container":"to","widthPercent":45}}""");
        var reset = Accept(screen, entry, "C", new LayoutEdit.Reset());

        // A's order becomes valid again. B retains its unavailable destination.
        const string remaining = """{"A":{"order":3},"B":{"container":"archive"}}""";
        ExpectPlacement(reset, "BCA|", remaining);
        Check.Equal(75m, Item(reset, "C").WidthPercent);
        Check.Equal(false, reset.Preferences.Components.ContainsKey("C"));
        var json = PersonalizationJson.Write(screen, reset.Preferences);
        Check.Equal("""{"version":1,"components":{"A":{"order":3}}}""", json);
        var replay = LayoutResolver.Resolve(screen, PersonalizationJson.Read(json));
        Check.Equal(Check.Snapshot(reset.Result.Layout), Check.Snapshot(replay.Layout));
        ExpectPlacement(Accept(screen, reset.Preferences, "C", new LayoutEdit.Reset()), "BCA|", remaining);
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
