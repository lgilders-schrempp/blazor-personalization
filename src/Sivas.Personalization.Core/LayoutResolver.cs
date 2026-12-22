using System.Collections.Immutable;

namespace Sivas.Personalization.Core;

public static class LayoutResolver
{
    public static ResolutionResult Resolve(LayoutDeclaration declaration, Personalization preferences)
    {
        ArgumentNullException.ThrowIfNull(declaration);
        ArgumentNullException.ThrowIfNull(preferences);
        var diagnostics = CollectDiagnostics(declaration, preferences);
        var sections = ImmutableArray.CreateBuilder<ResolvedSection>();
        foreach (var section in declaration.Children[null])
        {
            var groups = declaration.Children[section.Key];
            var members = PlaceSection(declaration, preferences, section.Key, diagnostics)
                .ToLookup(member => member.GroupKey, StringComparer.Ordinal);

            sections.Add(new ResolvedSection(section.Key, section.Id, [.. groups.Select(group =>
                new ResolvedGroup(group.Key, group.Id, OrderItems([.. members[group.Key]], section.Key, diagnostics)))]));
        }

        return new ResolutionResult(new ResolvedLayout(sections.ToImmutable()), diagnostics.ToImmutable(),
            declaration, preferences);
    }

    // Traverse all authorized siblings before assigning slots, including temporarily hidden fields.
    internal static IEnumerable<Placement> PlaceSection(LayoutDeclaration declaration, Personalization preferences,
        string sectionKey, ImmutableArray<LayoutDiagnostic>.Builder diagnostics)
    {
        foreach (var group in declaration.Children[sectionKey])
        {
            int position = 0;
            foreach (var item in declaration.Children[group.Key])
            {
                var request = item.Id == null ? null : preferences.Components.GetValueOrDefault(item.Id);
                yield return ResolveItem(declaration, group, item, ++position, request, diagnostics);
            }
        }
    }

    internal sealed record Placement(string GroupKey, LayoutNode Item, int OriginalOrder, bool Incoming,
        decimal? Width, bool WidthAccepted, bool IsVisible, bool CanReorder, int? RequestedOrder, LayoutRules Source)
    {
        // A move with automatic width is accepted only when the entire source range fits.
        public ResolvedItem At(int order) => new(Item.Key, Item.Id, order, Width, IsVisible)
        {
            AutomaticMinWidthPercent = Width == null && Source.Minimum > 0 ? Source.Minimum : null,
            AutomaticMaxWidthPercent = Width == null && Source.Maximum < 100 ? Source.Maximum : null
        };
    }

    internal static Placement ResolveItem(LayoutDeclaration declaration, LayoutNode group, LayoutNode item,
        int position, ComponentPreference? request, ImmutableArray<LayoutDiagnostic>.Builder diagnostics)
    {
        var source = declaration.Rules[item.Key];
        var defaultWidth = item.Layout?.WidthPercent;
        decimal? width = defaultWidth;
        bool overrideApplied = false;

        void Warn(string code, string property, string message) =>
            diagnostics.Add(new(code, DiagnosticSeverity.Warning, message, group.ParentKey, item.Id, property));

        if (request?.WidthPercent is { } requested)
        {
            if (!source.CanResize)
                Warn("ResizeDenied", "widthPercent", "The declaration prohibits resizing.");
            else if (requested < source.Minimum || requested > source.Maximum)
                Warn("WidthOutOfRange", "widthPercent", "The width is outside the declared range.");
            else
            {
                width = requested;
                overrideApplied = true;
            }
        }

        Placement Resident(int? order) => new(group.Key, item, position, false, width, overrideApplied,
            source.IsVisible, item.Id != null && source.CanReorder, order, source);

        Placement Reject(string code, string reason)
        {
            Warn(code, "container", reason + " Any associated order was ignored.");
            return Resident(null);
        }

        if (request?.Container is not { } id || id == group.Id)
            return Resident(request?.Order);
        if (!source.CanMove)
            return Reject("MoveDenied", "The declaration prohibits moving this field.");
        if (source.AllowedContainers?.Contains(id) == false)
            return Reject("DestinationDenied", "The destination is outside the permitted set.");
        if (!declaration.ById.TryGetValue(id, out var target) || target.Kind != LayoutKind.Group)
            return Reject("UnknownDestination", "The destination is unavailable.");
        if (target.ParentKey != group.ParentKey)
            return Reject("DifferentSection", "The destination belongs to another section.");

        var destination = declaration.Rules[target.Key];
        if (!destination.CanReceive)
            return Reject("ReceiveDenied", "The destination does not accept incoming fields.");

        decimal minimum = Math.Max(source.Minimum, destination.Minimum);
        decimal maximum = Math.Min(source.Maximum, destination.Maximum);
        if (minimum > maximum)
            return Reject("IncompatibleBounds", "Source and destination width ranges do not overlap.");

        // Test a resize veto against the declared default. Keep the source outcome until the move succeeds.
        bool canResize = source.CanResize && destination.CanResize;
        var candidate = canResize ? width : defaultWidth;
        if (candidate is { } numeric)
        {
            var fitted = Math.Clamp(numeric, minimum, maximum);
            if (fitted != numeric && !canResize)
                return Reject("DefaultDoesNotFit", "The protected default width does not fit.");
            if (fitted != numeric && overrideApplied)
                Warn("WidthAdjusted", "widthPercent", "The destination limits the requested width.");
            candidate = fitted;
        }
        else if (minimum > source.Minimum || maximum < source.Maximum)
        {
            return Reject("AutomaticWidthUncertain", "The declared automatic range may not fit.");
        }

        if (overrideApplied && !canResize)
            Warn("ResizeDenied", "widthPercent", "The destination requires the declared default width.");

        return new Placement(target.Key, item, position, true, candidate, overrideApplied && canResize,
            source.IsVisible && destination.IsVisible, source.CanReorder && destination.CanReorder, request.Order, source);
    }

    internal static ImmutableArray<ResolvedItem> OrderItems(List<Placement> members, string sectionKey,
        ImmutableArray<LayoutDiagnostic>.Builder diagnostics)
    {
        var slots = new Placement?[members.Count];
        FillSlots(members, sectionKey, diagnostics, slots, new bool[members.Count]);
        return [.. slots.Select((member, index) => member!.At(index + 1))];
    }

    // The editor can replay an order in the same buffer when testing reservations.
    internal static void FillSlots(List<Placement> members, string sectionKey,
        ImmutableArray<LayoutDiagnostic>.Builder diagnostics, Placement?[] slots, bool[] placed)
    {
        Array.Clear(slots);
        Array.Clear(placed);
        void Place(int index, int slot)
        {
            slots[slot - 1] = members[index];
            placed[index] = true;
        }

        // Pack fixed residents from the right only when shrinking membership forces them left.
        int lastFree = slots.Length;
        for (int index = members.Count - 1; index >= 0; index--)
        {
            var member = members[index];
            if (member.Incoming || member.CanReorder)
                continue;
            int slot = Math.Min(lastFree, member.OriginalOrder);
            Place(index, slot);
            lastFree = slot - 1;
        }

        // Membership lists are already in screen traversal order, including arrivals.
        for (int index = 0; index < members.Count; index++)
        {
            var member = members[index];
            if (member.RequestedOrder is not { } slot)
                continue;

            void Warn(string code, string message) => diagnostics.Add(
                new(code, DiagnosticSeverity.Warning, message, sectionKey, member.Item.Id, "order"));

            if (!member.CanReorder)
                Warn("ReorderDenied", "This field cannot request a position.");
            else if (slot > slots.Length)
                Warn("OrderOutOfRange", "The requested position exceeds the group size.");
            else if (slots[slot - 1] is not { } occupant)
                Place(index, slot);
            else if (!occupant.CanReorder)
                Warn("FixedSlot", "The requested position belongs to a fixed resident.");
            else
                Warn("OrderConflict", "An earlier declaration requested the same position.");
        }

        // Fill holes with locals first, then arrivals. Hidden items still occupy a slot.
        int next = 0;
        for (int pass = 0; pass < 2; pass++)
        for (int index = 0; index < members.Count; index++)
        {
            if (placed[index] || members[index].Incoming != (pass == 1))
                continue;
            while (slots[next] != null)
                next++;
            Place(index, next + 1);
        }
    }

    // Each attempt changes only an order request. Membership and widths remain
    // fixed, so comparing slot keys suffices. Accepted reductions can accumulate.
    internal sealed class SlotTrial
    {
        private readonly List<Placement> _members;
        private readonly Dictionary<string, int> _indices;
        private readonly Placement?[] _slots;
        private readonly bool[] _placed;
        private readonly string _section;
        private readonly ImmutableArray<LayoutDiagnostic>.Builder _diagnostics;

        public SlotTrial(List<Placement> members, string section,
            ImmutableArray<LayoutDiagnostic>.Builder diagnostics)
        {
            _members = members;
            _indices = _members.Select((m, i) => (m.Item.Id, i)).Where(pair => pair.Id != null)
                .ToDictionary(pair => pair.Id!, pair => pair.i);
            _slots = new Placement?[_members.Count];
            _placed = new bool[_members.Count];
            _section = section;
            _diagnostics = diagnostics;
        }

        public bool Contains(string key) => _indices.ContainsKey(key);

        public bool MatchesWithout(string key, IReadOnlyList<ResolvedItem> expected, bool commit = false,
            Func<ImmutableArray<LayoutDiagnostic>.Builder, bool>? accept = null)
        {
            var index = _indices[key];
            var member = _members[index];
            _members[index] = member with { RequestedOrder = null };
            _diagnostics.Clear();
            FillSlots(_members, _section, _diagnostics, _slots, _placed);
            bool matches = accept == null || accept(_diagnostics);
            for (int i = 0; matches && i < _slots.Length; i++)
                matches = _slots[i]!.Item.Key == expected[i].Key;
            if (!matches || !commit) _members[index] = member;
            return matches;
        }
    }

    private static ImmutableArray<LayoutDiagnostic>.Builder CollectDiagnostics(
        LayoutDeclaration declaration, Personalization preferences)
    {
        var diagnostics = ImmutableArray.CreateBuilder<LayoutDiagnostic>();
        var byId = preferences.Diagnostics.ToLookup(d => d.ComponentId, StringComparer.Ordinal);
        diagnostics.AddRange(byId[null]);
        var ids = preferences.Components.Keys.Concat(byId.Select(g => g.Key).OfType<string>());
        foreach (var id in ids.Distinct(StringComparer.Ordinal).Order(StringComparer.Ordinal))
        {
            if (!declaration.ById.TryGetValue(id, out var node) || node.Kind != LayoutKind.Item)
            {
                diagnostics.Add(new("UnknownComponent", DiagnosticSeverity.Warning,
                    "No available field matches this ID.", ComponentId: id));
                continue;
            }

            var sectionKey = declaration.ByKey[node.ParentKey!].ParentKey;
            foreach (var diagnostic in byId[id])
                diagnostics.Add(diagnostic with { SectionKey = sectionKey });
        }
        return diagnostics;
    }
}
