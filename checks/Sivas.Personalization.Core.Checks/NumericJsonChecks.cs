using System.Globalization;

namespace Sivas.Personalization.Core.Checks;

// The Core suite and the independent numeric publish probes run the same assertions.
internal static class NumericJsonChecks
{
    public static void Register(List<Action> checks) => checks.AddRange([
        NumericVersion, ExactWidthLimits, ExactOrderLimits, NumericRecovery, NumericCulture, NumericReplay
    ]);

    private static Personalization Read(string version = "1", string width = "40", string order = "2")
    {
        var source = $$"""
            {"version":{{version}},"components":{"date":{"widthPercent":{{width}},"order":{{order}} } } }
            """;
        var result = PersonalizationJson.Read(source);
        Check.Equal(source, result.SourceJson);
        return result;
    }

    private static void Accepted(Personalization result, decimal width = 40, int order = 2)
    {
        Check.Equal(0, result.Diagnostics.Length);
        Check.Equal(1, result.Components.Count);
        Check.Equal(new ComponentPreference(width, Order: order), result.Components["date"]);
    }

    private static void NumericVersion()
    {
        foreach (var version in new[] { "1", "1.0", "1e0", "10e-1", "1.0000000000000000000000000000000" })
            Accepted(Read(version));

        foreach (var version in new[] { "0", "2", "1e100", "1.00000000000000000000000000001", "0.99999999999999999999999999999", "\"1\"", "null" })
        {
            var result = Read(version);
            Check.Equal(0, result.Components.Count);
            var issue = result.Diagnostics.Single();
            Check.Equal("UnsupportedVersion", issue.Code);
            Check.Equal(DiagnosticSeverity.Error, issue.Severity);
        }
        Check.Equal("InvalidDocument", Read("01").Diagnostics.Single().Code);
    }

    private static void InvalidSetting(Personalization result, string property, ComponentPreference retained)
    {
        var issue = result.Diagnostics.Single();
        Check.Equal("InvalidProperty", issue.Code);
        Check.Equal(DiagnosticSeverity.Warning, issue.Severity);
        Check.Equal("date", issue.ComponentId);
        Check.Equal(property, issue.Property);
        Check.Equal(1, result.Components.Count);
        Check.Equal(retained, result.Components["date"]);
    }

    private static void ExactWidthLimits()
    {
        Accepted(Read(width: "1e-28"), 1e-28m);
        Accepted(Read(width: "10e-29"), 1e-28m);
        Accepted(Read(width: "7.92281625142643375935439503350"), 7.9228162514264337593543950335m);
        Accepted(Read(width: "1.00e2"), 100m);

        // These include values that round to a permissible decimal or cross a precision boundary.
        foreach (var width in new[] { "-1", "-0", "0", "1e-29", "9e-29", "7.9228162514264337593543950336",
            "40.00000000000000000000000000001", "100.00000000000000000000000000001", "101", "1e300", "\"40\"", "false", "null" })
            InvalidSetting(Read(width: width), "widthPercent", new(Order: 2));
    }

    private static void ExactOrderLimits()
    {
        Accepted(Read(order: "1.0"), order: 1);
        Accepted(Read(order: "21474836470e-1"), order: int.MaxValue);
        foreach (var order in new[] { "-1", "0", "0.5", "1.00000000000000000000000000001", "2147483647.1",
            "2147483648", "1e300", "\"2\"", "null" })
            InvalidSetting(Read(order: order), "order", new(40));
    }

    private static void NumericRecovery()
    {
        const string source = """
            {"version":1,"components":{"bad":{"container":"shipping","order":1.5,"widthPercent":1e-29},
                "good":{"widthPercent":5e1,"order":2}}}
            """;
        var result = PersonalizationJson.Read(source);
        Check.Equal(source, result.SourceJson);
        Check.Equal(2, result.Components.Count);
        Check.Equal(new ComponentPreference(Container: "shipping"), result.Components["bad"]);
        Check.Equal(new ComponentPreference(50, Order: 2), result.Components["good"]);
        Check.Equal("bad:order:InvalidProperty,bad:widthPercent:InvalidProperty",
            string.Join(",", result.Diagnostics.Select(d => $"{d.ComponentId}:{d.Property}:{d.Code}")));
    }

    private static void NumericCulture()
    {
        var original = CultureInfo.CurrentCulture;
        try
        {
            foreach (var culture in new[] { "en-US", "de-DE", "ar-EG" })
            {
                CultureInfo.CurrentCulture = CultureInfo.GetCultureInfo(culture);
                Accepted(Read("1.0", "4.125e1", "2.0"), 41.25m);
                InvalidSetting(Read(width: "\"41,25\""), "widthPercent", new(Order: 2));
                InvalidSetting(Read(width: "41.25000000000000000000000000001"), "widthPercent", new(Order: 2));
            }
        }
        finally { CultureInfo.CurrentCulture = original; }
    }

    private static void NumericReplay()
    {
        var screen = new LayoutDeclaration([
            new("section", LayoutKind.Section),
            new("group", LayoutKind.Group, "section", "details"),
            new("field", LayoutKind.Item, "group", "date", new(50, CanResize: true, CanReorder: true)),
            new("other", LayoutKind.Item, "group", "other")
        ]);
        const decimal width = 79.228162514264337593543950335m;
        var result = Read(width: "79228162514264337593543950335e-27");
        Accepted(result, width);
        var exported = PersonalizationJson.Write(screen, result);
        Accepted(PersonalizationJson.Read(exported), width);
    }
}
