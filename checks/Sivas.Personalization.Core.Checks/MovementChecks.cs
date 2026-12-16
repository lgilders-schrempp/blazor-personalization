namespace Sivas.Personalization.Core.Checks;

internal static class MovementChecks
{
    private const string Move = """{"container":"to"}""";
    private const string ResizeAndMove = """{"container":"to","widthPercent":40}""";

    public static void Register(List<Action> checks) => checks.AddRange([
        MovementInheritance, DestinationRestrictions, SourceWidthBounds, ResizeVeto, AutomaticWidth,
        DestinationBounds, SectionOwnership, CurrentDefaults, ChangedEligibility
    ]);

    private static LayoutDeclaration Screen(LayoutOptions? field = null, LayoutOptions? origin = null,
        LayoutOptions? target = null, LayoutOptions? section = null) => new([
        new("main", LayoutKind.Section, Layout: section),
        new("a", LayoutKind.Group, "main", "from", origin),
        new("f", LayoutKind.Item, "a", "carrier", field ?? new(75, CanMove: true)),
        new("b", LayoutKind.Group, "main", "to", target),
        new("other", LayoutKind.Section),
        new("c", LayoutKind.Group, "other", "remote"),
        new("g", LayoutKind.Item, "c", "tax", new(100))
    ]);

    private static Personalization Request(string properties) =>
        PersonalizationJson.Read("""{"version":1,"components":{"carrier":""" + properties + "}}");

    private static void Expect(LayoutDeclaration screen, string request, string group, decimal? width,
        string diagnostics = "") => Expect(screen, Request(request), group, width, diagnostics);

    private static void Expect(LayoutDeclaration screen, Personalization request, string group, decimal? width,
        string diagnostics = "", decimal? automaticMin = null, decimal? automaticMax = null)
    {
        var before = Check.Snapshot(request);
        var result = LayoutResolver.Resolve(screen, request);
        var owner = result.Layout.Sections[0];
        var container = owner.Groups.Single(g => g.Items.Length > 0);
        Check.Equal(group, container.Id);
        Check.Equal(new ResolvedItem("f", "carrier", 1, width, true)
        {
            AutomaticMinWidthPercent = automaticMin,
            AutomaticMaxWidthPercent = automaticMax
        }, container.Items.Single());
        Check.Equal("tax", result.Layout.Sections[1].Groups.Single().Items.Single().Id);
        Check.Equal(diagnostics, string.Join(",", result.Diagnostics.Select(d => d.Code)));
        Check.Equal(true, result.Diagnostics.All(d => d.SectionKey == "main" && d.ComponentId == "carrier" &&
            d.Severity == DiagnosticSeverity.Warning && d.Property != null && d.Message.Length > 0));
        Check.Equal(before, Check.Snapshot(request));
    }

    private static void MovementInheritance()
    {
        Expect(Screen(new(75)), Move, "from", 75, "MoveDenied");
        Expect(Screen(), Move, "to", 75);
        Expect(Screen(new(75), section: new(CanMove: true)), Move, "to", 75);
        Expect(Screen(origin: new(CanMove: false)), ResizeAndMove, "from", 40, "MoveDenied");
        Expect(Screen(section: new(CanMove: false)), Move, "from", 75, "MoveDenied");
        Expect(Screen(new(75, CanMove: false), new(CanMove: true)), Move, "from", 75, "MoveDenied");
    }

    private static void DestinationRestrictions()
    {
        Expect(Screen(target: new(CanReceive: false)), ResizeAndMove, "from", 40, "ReceiveDenied");
        Expect(Screen(target: new(CanReceive: true), section: new(CanReceive: false)),
            Move, "from", 75, "ReceiveDenied");
        Expect(Screen(origin: new(AllowedContainers: [])), Move, "from", 75, "DestinationDenied");
        Expect(Screen(new(75, CanMove: true, AllowedContainers: ["to"]), new(AllowedContainers: ["elsewhere"])),
            Move, "from", 75, "DestinationDenied");
        Expect(Screen(origin: new(AllowedContainers: ["to"]), section: new(AllowedContainers: ["to", "other"])),
            Move, "to", 75);
        Expect(Screen(), """{"container":"missing","widthPercent":40}""", "from", 40, "UnknownDestination");
        Expect(Screen(), """{"container":"tax"}""", "from", 75, "UnknownDestination");
    }

    private static void SourceWidthBounds()
    {
        var screen = Screen(new(50, 20, 90, CanMove: true), new(MinWidthPercent: 25), section: new(MaxWidthPercent: 75));
        Expect(screen, """{"widthPercent":25}""", "from", 25);
        Expect(screen, """{"widthPercent":75}""", "from", 75);
        Expect(screen, """{"widthPercent":24}""", "from", 50, "WidthOutOfRange");
        Expect(screen, """{"widthPercent":76,"container":"to"}""", "to", 50, "WidthOutOfRange");
        Expect(screen, """{"widthPercent":150,"container":"to"}""", "to", 50, "InvalidProperty");
        Expect(Screen(new(75, CanResize: true, CanMove: true), new(CanResize: false)),
            ResizeAndMove, "to", 75, "ResizeDenied");
    }

    private static void ResizeVeto()
    {
        var locked = new LayoutOptions(MaxWidthPercent: 50, CanResize: false);
        var allowed = locked with { CanResize = true };
        var prefs = Request(ResizeAndMove);
        Expect(Screen(target: locked), prefs, "from", 40, "DefaultDoesNotFit");
        Expect(Screen(new(45, CanMove: true), target: locked), prefs, "to", 45, "ResizeDenied");
        Expect(Screen(target: allowed), prefs, "to", 40);
        Expect(Screen(new(45, CanMove: true), target: allowed), prefs, "to", 40);
        Expect(Screen(origin: new(CanResize: false), target: allowed), Move, "from", 75, "DefaultDoesNotFit");
        Expect(Screen(new(45, CanResize: false, CanMove: true), target: locked), prefs, "to", 45, "ResizeDenied");
    }

    private static void AutomaticWidth()
    {
        var auto = new LayoutOptions(CanMove: true);
        var cap = new LayoutOptions(MaxWidthPercent: 50);
        Expect(Screen(auto), Move, "to", null);
        Expect(Screen(auto, target: cap), Move, "from", null, "AutomaticWidthUncertain");
        var bounded = Screen(auto, new(MinWidthPercent: 25, MaxWidthPercent: 45), cap);
        Expect(bounded, Request(Move), "to", null, automaticMin: 25, automaticMax: 45);
        Expect(bounded, Personalization.Empty, "from", null, automaticMin: 25, automaticMax: 45);
        Expect(bounded, ResizeAndMove, "to", 40);
        Expect(Screen(auto, target: cap), ResizeAndMove, "to", 40);
        Expect(Screen(auto, target: cap with { CanResize = false }), ResizeAndMove, "from", 40, "AutomaticWidthUncertain");
    }

    private static void DestinationBounds()
    {
        var cap = new LayoutOptions(MaxWidthPercent: 50);
        var prefs = Request(Move);
        Expect(Screen(target: cap), prefs, "to", 50);
        Expect(Screen(), prefs, "to", 75);
        Expect(Screen(origin: new(MinWidthPercent: 60), target: cap), Move, "from", 75, "IncompatibleBounds");
        Expect(Screen(target: new(MinWidthPercent: 60)), ResizeAndMove, "to", 60, "WidthAdjusted");
        var explicitWidth = Request("""{"widthPercent":80,"container":"to"}""");
        Expect(Screen(target: cap), explicitWidth, "to", 50, "WidthAdjusted");
        var written = PersonalizationJson.Write(Screen(target: cap), explicitWidth);
        Check.Equal(80m, PersonalizationJson.Read(written).Components["carrier"].WidthPercent);
    }

    private static void SectionOwnership()
    {
        Expect(Screen(), """{"container":"remote","order":1,"widthPercent":35}""", "from", 35, "DifferentSection");
        var result = LayoutResolver.Resolve(Screen(), PersonalizationJson.Read("""
            {"version":1,"components":{"carrier":{"widthPercent":50},"retired":{"order":1}}}
            """));
        var issue = result.Diagnostics.Single();
        Check.Equal("UnknownComponent", issue.Code);
        Check.Equal(null, issue.SectionKey);
        Check.Equal("retired", issue.ComponentId);
        Check.Equal(50m, result.Layout.Sections[0].Groups[0].Items.Single().WidthPercent);
        Check.Equal(100m, result.Layout.Sections[1].Groups[0].Items.Single().WidthPercent);
    }

    private static void CurrentDefaults()
    {
        var screen = Screen();
        var width = Request("""{"widthPercent":30}""");
        Expect(screen, Move, "to", 75);
        Expect(screen, width, "from", 30);
        var changed = new LayoutDeclaration(screen.Entries.Select(n => n.Id == "carrier" ? n with { ParentKey = "b" } : n));
        Expect(changed, width, "to", 30);
    }

    private static void ChangedEligibility()
    {
        var screen = Screen();
        var prefs = Request(ResizeAndMove);
        var revoked = new LayoutDeclaration(screen.Entries.Select(n => n.Key == "a" ? n with { IsAuthorized = false } : n));
        var result = LayoutResolver.Resolve(revoked, prefs);
        Check.Equal(0, result.Layout.Sections[0].Groups.Single().Items.Length);
        Check.Equal("UnknownComponent", result.Diagnostics.Single().Code);
        Expect(screen, prefs, "to", 40);
    }
}
