using System.Collections.Immutable;

namespace Sivas.Personalization.Core;

public static class LayoutEditor
{
    private const string RefusedMoveReason = "Reset the unavailable destination before setting a position.";

    private static ResolutionResult ResolveCurrent(LayoutDeclaration declaration, Personalization preferences,
        ResolutionResult? current) => current != null && current.Matches(declaration, preferences)
            ? current : LayoutResolver.Resolve(declaration, preferences);

    // Reuse is optional. Outdated or externally constructed results are ignored.
    public static FieldOptions? Inspect(LayoutDeclaration declaration, Personalization preferences, string id,
        ResolutionResult? current = null)
    {
        if (!declaration.ById.TryGetValue(id, out var item) || item.Kind != LayoutKind.Item)
            return null;

        current = ResolveCurrent(declaration, preferences, current);
        var section = declaration.ByKey[item.ParentKey!].ParentKey!;
        var scope = current.Layout.Sections.FirstOrDefault(s => s.Key == section);
        if (scope == null)
            return null;
        var groups = scope.Groups;
        var group = groups.FirstOrDefault(g => g.Items.Any(i => i.Key == item.Key && i.IsVisible));
        if (group == null)
            return null;

        var field = group.Items.First(i => i.Key == item.Key);
        var members = LayoutResolver.PlaceSection(declaration, preferences, section,
            ImmutableArray.CreateBuilder<LayoutDiagnostic>()).ToArray();
        return InspectField(declaration, preferences, groups, group, field,
            members.First(m => m.Item.Key == field.Key), members, null);
    }

    // One publication can describe many fields. Share immutable positions and section
    // membership within it, never between records, declarations or revisions.
    public static ImmutableArray<FieldOptions> InspectAll(LayoutDeclaration declaration,
        Personalization preferences, ResolutionResult? current = null)
    {
        current = ResolveCurrent(declaration, preferences, current);
        var result = ImmutableArray.CreateBuilder<FieldOptions>();
        var diagnostics = ImmutableArray.CreateBuilder<LayoutDiagnostic>();
        foreach (var section in current.Layout.Sections)
        {
            var members = LayoutResolver.PlaceSection(declaration, preferences, section.Key, diagnostics).ToArray();
            var byKey = members.ToDictionary(m => m.Item.Key);
            var shared = new ProjectionCache(members);
            foreach (var group in section.Groups)
            foreach (var field in group.Items)
                if (field.IsVisible && field.Id != null)
                    result.Add(InspectField(declaration, preferences, section.Groups, group, field,
                        byKey[field.Key], members, shared));
        }
        return result.ToImmutable();
    }

    private sealed class ProjectionCache(LayoutResolver.Placement[] members)
    {
        public readonly Dictionary<string, ImmutableArray<int>> Positions = [];
        public readonly Dictionary<(string Group, int Rank, bool CanReorder), DestinationOptions> Arrivals = [];
        private readonly Dictionary<string, int> _indices = members.Select((m, i) => (m.Item.Key, i))
            .ToDictionary(pair => pair.Key, pair => pair.i);
        private readonly Dictionary<string, int[]> _arrivals = members.Select((m, i) => (m, i))
            .Where(pair => pair.m.Incoming).GroupBy(pair => pair.m.GroupKey)
            .ToDictionary(group => group.Key, group => group.Select(pair => pair.i).ToArray());

        // Two automatic arrivals have identical placement if the same incoming
        // members precede them. A returning resident still needs its own projection.
        public int Rank(string group, string key) => _arrivals.TryGetValue(group, out var indices)
            ? ~Array.BinarySearch(indices, _indices[key]) : 0;
    }

    private static FieldOptions InspectField(LayoutDeclaration declaration, Personalization preferences,
        IEnumerable<ResolvedGroup> groups, ResolvedGroup group, ResolvedItem field,
        LayoutResolver.Placement selected, LayoutResolver.Placement[] members, ProjectionCache? shared)
    {
        var item = selected.Item;
        var id = field.Id!;
        var home = declaration.ByKey[item.ParentKey!];
        var request = preferences.Components.GetValueOrDefault(id) ?? new ComponentPreference();
        var source = declaration.Rules[item.Key];
        var target = declaration.Rules[group.Key];
        var diagnostics = ImmutableArray.CreateBuilder<LayoutDiagnostic>();
        // A refused move keeps its order tied to the requested group, never the fallback group.
        bool refusedMove = request.Container != null && request.Container != group.Id;

        // Project only the receiving group, retaining declaration order for automatic arrivals and ties.
        DestinationOptions Preview(ResolvedGroup destination)
        {
            if (destination.Key == group.Key)
                return Options(declaration, group, field, selected.CanReorder && !refusedMove, shared);

            diagnostics.Clear();
            var proposed = request with { Container = destination.Id, Order = null };
            var arrival = LayoutResolver.ResolveItem(declaration, home, item, selected.OriginalOrder, proposed, diagnostics);
            if (arrival.GroupKey != destination.Key)
                return new(destination.Id, diagnostics.First(d => d.Property == "container").Message, null, [], null, false);

            bool reuse = shared != null && arrival.Incoming;
            var cacheKey = (destination.Key, reuse ? shared!.Rank(destination.Key, item.Key) : 0, arrival.CanReorder);
            if (!reuse || !shared!.Arrivals.TryGetValue(cacheKey, out var projection))
            {
                var projected = members.Where(m => m.GroupKey == destination.Key || m == selected)
                    .Select(m => m == selected ? arrival : m);
                var items = LayoutResolver.OrderItems([.. projected], home.ParentKey!, diagnostics);
                var after = destination with { Items = items };
                var placed = items.First(i => i.Key == item.Key);
                projection = Options(declaration, after, placed, arrival.CanReorder);

                // Protected arrivals fill free slots in declaration order. Activating
                // a dormant request can put one on the wrong side of this insertion.
                if (arrival.Incoming && !arrival.CanReorder &&
                    !PreservesAutomaticOrder(declaration, preferences, destination, after, placed))
                    projection = new(destination.Id, "This move would reorder protected fields.", null, [], null, false);
                if (reuse) shared!.Arrivals.Add(cacheKey, projection);
            }

            return projection.Error == null ? projection with { Width = arrival.Width } : projection;
        }

        var destinations = groups.Where(g => (g.Id != null || g.Key == home.Key) && declaration.Rules[g.Key].IsVisible)
            .Select(Preview).ToImmutableArray();
        var active = destinations.First(d => d.Group == group.Id);
        bool canMove = destinations.Any(d => d.Group != group.Id && d.Error == null);
        bool canResize = source.CanResize && target.CanResize;
        return new(id, home.Id, selected.OriginalOrder, item.Layout?.WidthPercent, group.Id, field.Order,
            field.WidthPercent, request, Math.Max(source.Minimum, target.Minimum), Math.Min(source.Maximum, target.Maximum),
            canResize, active.CanReorder, canMove, active.Positions, destinations,
            canResize ? null : "The field or group prohibits resizing.",
            refusedMove ? RefusedMoveReason :
                active.CanReorder ? null : "The field or group prohibits reordering.",
            canMove ? null : source.CanMove ? "No other group can receive this field." : "The field cannot move.");
    }

    private static DestinationOptions Options(LayoutDeclaration declaration, ResolvedGroup group, ResolvedItem field,
        bool canReorder, ProjectionCache? shared = null)
    {
        ImmutableArray<int> positions = [];
        if (canReorder && (shared == null || !shared.Positions.TryGetValue(group.Key, out positions)))
        {
            positions = [.. group.Items.Where(i => !IsFixed(declaration, group, i)).Select(i => i.Order)];
            shared?.Positions.Add(group.Key, positions);
        }
        return new(group.Id, null, field.WidthPercent, positions, field.Order, canReorder);
    }

    // Incoming fields that cannot reorder have no reserved slot.
    private static bool IsFixed(LayoutDeclaration declaration, ResolvedGroup group, ResolvedItem field) =>
        declaration.ByKey[field.Key].ParentKey == group.Key && (field.Id == null || !declaration.Rules[field.Key].CanReorder);

    public static EditOutcome Apply(LayoutDeclaration declaration, Personalization preferences, string id,
        LayoutEdit edit, ResolutionResult? current = null)
    {
        current = ResolveCurrent(declaration, preferences, current);
        EditOutcome Reject(string error) => new(preferences, current, error);
        var field = Inspect(declaration, preferences, id, current);
        if (field == null)
            return Reject("The field is unavailable.");

        var request = field.Requested;
        if (edit is LayoutEdit.Width width)
        {
            if (width.Value is { } value)
            {
                if (field.ResizeError != null)
                    return Reject(field.ResizeError);
                if (value <= 0 || value < field.Minimum || value > field.Maximum)
                    return Reject("The width is outside the permitted range.");
            }
            request = request with { WidthPercent = width.Value == field.DefaultWidth ? null : width.Value };
        }
        else if (edit is LayoutEdit.Reset)
        {
            request = new ComponentPreference();
            // A full reset removes this field's entire request. Only its departure
            // needs repair. Returning home can reactivate other fields' saved orders.
            if (field.Group != field.DefaultGroup)
                return Place(declaration, preferences, current, field with { Requested = request }, edit);
        }
        else if (edit is LayoutEdit.Position { Value: null })
            request = request with { Order = null };
        else if (edit is LayoutEdit.Move { Container: null, Position: null } && request.Container == field.DefaultGroup)
            request = request with { Container = null };
        else if (edit is LayoutEdit.Move or LayoutEdit.Position)
            return Place(declaration, preferences, current, field, edit);
        else
            return Reject("Unknown edit.");

        var candidate = Set(preferences, id, request);
        if (candidate == preferences)
            return new(preferences, current, null);

        if (field.Requested.Order.HasValue && request.Order == null)
            candidate = TrimResetOrders(declaration, preferences, candidate, GroupOf(current, id), id);

        var result = LayoutResolver.Resolve(declaration, candidate);
        // An automatic reset may no longer fit the destination. Never silently relocate a field on resize.
        if (edit is LayoutEdit.Width && GroupOf(result, id).Key != GroupOf(current, id).Key)
            return Reject("The width change would also change the field’s group.");

        return new(candidate, result, null);
    }

    // A position reset leaves membership unchanged. Replay only this group's slots,
    // including hidden residents, before resolving the edited screen once.
    private static Personalization TrimResetOrders(LayoutDeclaration declaration, Personalization original,
        Personalization candidate, ResolvedGroup group, string id)
    {
        var section = declaration.ByKey[group.Key].ParentKey!;
        var diagnostics = ImmutableArray.CreateBuilder<LayoutDiagnostic>();
        var before = LayoutResolver.PlaceSection(declaration, original, section, diagnostics)
            .Where(member => member.GroupKey == group.Key).ToList();
        var after = before.Select(member => member.Item.Id == id
            ? member with { RequestedOrder = null } : member).ToList();

        diagnostics.Clear();
        var expected = LayoutResolver.OrderItems(after, section, diagnostics);
        var warnings = diagnostics.ToImmutable();
        var prior = new LayoutResolver.SlotTrial(before, section, diagnostics);
        var reduction = new LayoutResolver.SlotTrial(after, section, diagnostics);
        bool KeepsWarnings(ImmutableArray<LayoutDiagnostic>.Builder trial) => trial.SequenceEqual(warnings);
        for (int i = 0; i < after.Count; i++)
        {
            var member = after[i];
            if (member.Item.Id is not { } key || member.RequestedOrder is not { } slot ||
                slot > expected.Length || expected[slot - 1].Id != key)
                continue;

            // Preserve requests that were already redundant before this edit.
            if (!prior.MatchesWithout(key, group.Items) &&
                reduction.MatchesWithout(key, expected, commit: true, accept: KeepsWarnings))
                candidate = Set(candidate, key, candidate.Components[key] with { Order = null });
        }
        return candidate;
    }

    private static ResolvedGroup GroupOf(ResolutionResult result, string id) =>
        result.Layout.Sections.SelectMany(s => s.Groups).First(g => g.Items.Any(i => i.Id == id));

    private static EditOutcome Place(LayoutDeclaration declaration, Personalization preferences,
        ResolutionResult current, FieldOptions field, LayoutEdit edit)
    {
        EditOutcome Reject(string error) => new(preferences, current, error);
        string id = field.Id;
        var move = edit as LayoutEdit.Move;
        bool reset = edit is LayoutEdit.Reset;
        string? group = reset ? field.DefaultGroup : move == null ? field.Group : move.Container ?? field.DefaultGroup;
        int? slot = move?.Position ?? (edit as LayoutEdit.Position)?.Value;
        var destination = field.Destinations.FirstOrDefault(d => d.Group == group);
        if (!reset && destination == null)
            return Reject("The destination is unavailable.");
        if (!reset && destination?.Error != null)
            return Reject(destination.Error);
        if (slot.HasValue && group == field.Group && field.ReorderError is { } reason)
            return Reject(reason);
        if (slot.HasValue && destination?.Positions.Contains(slot.Value) != true)
            return Reject("The field cannot be placed in this position.");

        var request = field.Requested;
        if (group == field.Group && (slot == field.Order || slot == null))
        {
            // A group reset can clear a previously refused move, including its associated slot.
            if (move?.Container != null || move == null || request.Container == null)
                return new(preferences, current, null);
        }

        if (move != null)
            request = request with { Container = group == field.DefaultGroup ? null : group };
        request = request with { Order = slot };
        var candidate = Set(preferences, id, request);
        var result = LayoutResolver.Resolve(declaration, candidate);
        var target = GroupOf(result, id);
        if (target.Id != group || request.Container != null && request.Container != target.Id)
            return Reject(RefusedMoveReason);

        // Resolve membership before insertion. Departures can compact fixed residents in the old group.
        var origin = GroupOf(current, id);
        var expected = new Dictionary<string, ResolvedItem[]>(StringComparer.Ordinal);
        foreach (var after in result.Layout.Sections.SelectMany(s => s.Groups))
        {
            if (after.Key != origin.Key && (reset || after.Key != target.Key))
                continue;
            var before = current.Layout.Sections.SelectMany(s => s.Groups).First(g => g.Key == after.Key);
            int? insertAt = after.Key == target.Key ? slot ?? destination?.Order : null;
            expected.Add(after.Key, Insert(declaration, before, after, id, insertAt));
        }

        // OrderConflict identifies the loser only. A different winner makes it a new collision.
        bool KeepsWinner(LayoutDiagnostic diagnostic)
        {
            if (diagnostic.Code != "OrderConflict" || diagnostic.ComponentId is not { } loser)
                return true;

            var before = GroupOf(current, loser);
            if (!expected.TryGetValue(before.Key, out var order))
                return true;

            int slot = preferences.Components[loser].Order!.Value;
            return loser != id && slot <= order.Length && order[slot - 1].Key == before.Items[slot - 1].Key;
        }

        var tolerated = current.Diagnostics.Where(KeepsWinner).ToHashSet();
        IEnumerable<string?> Conflicts(ResolutionResult trial) => trial.Diagnostics
            .Where(d => d.Property == "order" && !tolerated.Contains(d) &&
                (!reset || d.ComponentId is { } key && GroupOf(trial, key).Key == origin.Key))
            .Select(d => d.ComponentId);

        bool Matches(ResolutionResult trial) =>
            trial.Layout.Sections.SelectMany(s => s.Groups).All(g =>
                !expected.TryGetValue(g.Key, out var order) ||
                g.Items.Select(i => i.Key).SequenceEqual(order.Select(i => i.Key))) &&
            !Conflicts(trial).Any();

        // Most insertions need only one request. Repair competing explicit slots before adding any others.
        var changed = new List<string>();
        foreach (bool explicitOnly in new[] { true, false })
        {
            if (Matches(result))
                break;
            var conflicts = Conflicts(result).ToHashSet(StringComparer.Ordinal);
            foreach (var actual in result.Layout.Sections.SelectMany(s => s.Groups))
            {
                if (!expected.TryGetValue(actual.Key, out var order))
                    continue;

                foreach (var item in order)
                {
                    if (item.Id is not { } sibling || sibling == id ||
                        !declaration.Rules[item.Key].CanReorder || !declaration.Rules[actual.Key].CanReorder)
                        continue;

                    var existing = candidate.Components.GetValueOrDefault(sibling) ?? new ComponentPreference();
                    // Preserve dormant requests, including orders tied to a rejected destination.
                    if (existing.Container != null && existing.Container != actual.Id ||
                        existing.Order == item.Order || explicitOnly && !existing.Order.HasValue ||
                        actual.Items[item.Order - 1].Key == item.Key && !conflicts.Contains(sibling))
                        continue;

                    candidate = Set(candidate, sibling, existing with { Order = item.Order });
                    changed.Add(sibling);
                }
            }
            result = LayoutResolver.Resolve(declaration, candidate);
        }

        if (!Matches(result))
        {
            // Increasing membership can activate a dormant order. Try reserving
            // the advertised automatic position before refusing the move.
            if (move is { Position: null } && destination?.Order is { } offered &&
                destination.Positions.Contains(offered))
                return Place(declaration, preferences, current, field, move with { Position = offered });
            return Reject("The requested insertion cannot preserve the other fields’ order.");
        }

        if (slot.HasValue)
            changed.Add(id);
        var section = declaration.ByKey[target.Key].ParentKey!;
        var reduced = TrimReservations(declaration, section, preferences, current, candidate,
            expected, changed, id, tolerated);
        return new(reduced, reduced == candidate ? result : LayoutResolver.Resolve(declaration, reduced), null);
    }

    // Removing a slot cannot change group membership, widths or other groups.
    // Reuse the resolver's placement algorithm and buffers for each affected group.
    private static Personalization TrimReservations(LayoutDeclaration declaration, string section,
        Personalization original, ResolutionResult current, Personalization candidate,
        Dictionary<string, ResolvedItem[]> expected, List<string> changed, string id,
        HashSet<LayoutDiagnostic> tolerated)
    {
        var diagnostics = ImmutableArray.CreateBuilder<LayoutDiagnostic>();
        var members = LayoutResolver.PlaceSection(declaration, candidate, section, diagnostics)
            .ToLookup(m => m.GroupKey);
        var previous = LayoutResolver.PlaceSection(declaration, original, section, diagnostics)
            .ToLookup(m => m.GroupKey);
        var edited = changed.ToHashSet(StringComparer.Ordinal);

        foreach (var (group, order) in expected)
        {
            var after = new LayoutResolver.SlotTrial([.. members[group]], section, diagnostics);
            var prior = new LayoutResolver.SlotTrial([.. previous[group]], section, diagnostics);
            var originalOrder = current.Layout.Sections.SelectMany(s => s.Groups).First(g => g.Key == group).Items;
            bool NoNewWarnings(ImmutableArray<LayoutDiagnostic>.Builder trial) => trial.All(tolerated.Contains);
            var reservations = order.Where(i => i.Id is { } key && key != id && !edited.Contains(key) &&
                original.Components.GetValueOrDefault(key)?.Order == i.Order).Select(i => i.Id!);

            foreach (var key in changed.Concat(reservations))
            {
                if (!after.Contains(key)) continue;
                // Keep redundant requests already present on import.
                if (!edited.Contains(key) && prior.MatchesWithout(key, originalOrder))
                    continue;
                if (after.MatchesWithout(key, order, commit: true, accept: NoNewWarnings))
                    candidate = Set(candidate, key, candidate.Components[key] with { Order = null });
            }
        }
        return candidate;
    }

    // Check precisely the same sibling order that Place will require. Explicit
    // positions can move other fields, but never change the order of this subset.
    private static bool PreservesAutomaticOrder(LayoutDeclaration declaration, Personalization preferences,
        ResolvedGroup before, ResolvedGroup after, ResolvedItem placed)
    {
        // A refused move keeps its order tied to the unavailable destination. Like a
        // protected arrival it must fill a free slot, since Place cannot reserve one for it.
        bool Protected(ResolvedItem item) => declaration.ByKey[item.Key].ParentKey != after.Key
            ? !declaration.Rules[item.Key].CanReorder || !declaration.Rules[after.Key].CanReorder
            : item.Id is { } id && preferences.Components.GetValueOrDefault(id)?.Container is { } target &&
                target != after.Id && !IsFixed(declaration, after, item);

        if (!before.Items.Any(Protected)) return true;
        var expected = Insert(declaration, before, after, placed.Id!, placed.Order);
        return after.Items.Where(Protected).Select(i => i.Key)
            .SequenceEqual(expected.Where(Protected).Select(i => i.Key));
    }

    // Keep the new fixed slots and fill the remaining holes in the previous sibling order.
    private static ResolvedItem[] Insert(LayoutDeclaration declaration, ResolvedGroup before,
        ResolvedGroup after, string id, int? insertAt)
    {
        var movable = new Queue<ResolvedItem>(before.Items.Where(i => i.Id != id && !IsFixed(declaration, before, i)));
        return after.Items.Select(item =>
        {
            if (IsFixed(declaration, after, item))
                return item;
            var next = item.Order == insertAt ? after.Items.First(i => i.Id == id) : movable.Dequeue();
            return next with { Order = item.Order };
        }).ToArray();
    }

    private static Personalization Set(Personalization preferences, string id, ComponentPreference request)
    {
        var components = preferences.Components;
        var updated = request == new ComponentPreference() ? components.Remove(id) : components.SetItem(id, request);
        return updated == components ? preferences : new Personalization(preferences.SourceJson, updated, preferences.Diagnostics);
    }
}
