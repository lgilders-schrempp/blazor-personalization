namespace Sivas.Personalization.Core.Checks;

internal static class DeclarationChecks
{
    public static void Register(List<Action> checks) => checks.AddRange([
        DefaultsPreserveLayout, ScreenIdsAreUnique, RejectInvalidDeclarations, EligibleSlotsOnly
    ]);

    private static LayoutNode[] Screen() =>
    [
        new("main", LayoutKind.Section, Id: "screen"),
        new("from", LayoutKind.Group, "main", "source"),
        new("field", LayoutKind.Item, "from", "carrier", new(WidthPercent: 37.5m, CanMove: true)),
        new("anonymous", LayoutKind.Item, "from"),
        new("to", LayoutKind.Group, "main", "target")
    ];

    private static void DefaultsPreserveLayout()
    {
        var nodes = Screen();
        var declaration = new LayoutDeclaration(nodes);
        var original = Check.Snapshot(nodes);
        nodes[2] = nodes[2] with { Id = "changed" };
        var first = LayoutResolver.Resolve(declaration, Personalization.Empty);
        var section = first.Layout.Sections.Single();
        Check.Equal("screen", section.Id);
        Check.Equal("source,target", string.Join(",", section.Groups.Select(g => g.Id)));
        var items = section.Groups[0].Items;
        Check.Equal(2, items.Length);
        Check.Equal(new ResolvedItem("field", "carrier", 1, 37.5m, true), items[0]);
        Check.Equal(new ResolvedItem("anonymous", null, 2, null, true), items[1]);
        Check.Equal(0, section.Groups[1].Items.Length);
        Check.Equal(0, first.Diagnostics.Length);
        Check.Equal(Check.Snapshot(first), Check.Snapshot(LayoutResolver.Resolve(declaration, Personalization.Empty)));
        Check.Equal(original, Check.Snapshot(declaration.Entries));
        Check.Equal(0, Personalization.Empty.Components.Count);
    }

    private static void ScreenIdsAreUnique()
    {
        Check.Invalid(() => new LayoutDeclaration([.. Screen(),
            new("other", LayoutKind.Section), new("g", LayoutKind.Group, "other"),
            new("otherField", LayoutKind.Item, "g", "carrier")]));
        Check.Invalid(() => new LayoutDeclaration([.. Screen(), new("another", LayoutKind.Item, "to", "source")]));
    }

    private static void RejectInvalidDeclarations()
    {
        foreach (var invalid in new LayoutNode[]
        {
            new("from", LayoutKind.Section), new("x", LayoutKind.Section, "main"),
            new("x", LayoutKind.Item, "main"), new("x", LayoutKind.Group, "missing"),
            new("x", LayoutKind.Item, "to", " "), new("x", LayoutKind.Item, "from", Layout: new(0)),
            new("x", LayoutKind.Item, "from", Layout: new(101))
        })
            Check.Invalid(() => new LayoutDeclaration([.. Screen(), invalid]));

        var nodes = Screen();
        nodes[0] = nodes[0] with { Layout = new(MaxWidthPercent: 30) };
        Check.Invalid(() => new LayoutDeclaration(nodes));
        nodes[1] = nodes[1] with { Layout = new(MinWidthPercent: 40) };
        nodes[2] = nodes[2] with { Layout = null };
        Check.Invalid(() => new LayoutDeclaration(nodes));
    }

    private static void EligibleSlotsOnly()
    {
        var nodes = Screen();
        nodes[2] = nodes[2] with { IsAuthorized = false };
        nodes[3] = nodes[3] with { IsVisible = false };
        nodes[4] = nodes[4] with { IsAuthorized = false };
        var declaration = new LayoutDeclaration([.. nodes, new("child", LayoutKind.Item, "to", "child")]);
        var groups = LayoutResolver.Resolve(declaration, Personalization.Empty).Layout.Sections.Single().Groups;
        Check.Equal(new ResolvedItem("anonymous", null, 1, null, false), groups.Single().Items.Single());
    }
}
