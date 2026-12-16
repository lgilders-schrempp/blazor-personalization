using System.Collections.Immutable;

namespace Sivas.Personalization.Core;

public sealed record ResolvedItem(string Key, string? Id, int Order, decimal? WidthPercent, bool IsVisible)
{
    // An automatic field keeps its intrinsic size inside these inherited bounds.
    public decimal? AutomaticMinWidthPercent { get; init; }
    public decimal? AutomaticMaxWidthPercent { get; init; }
}

public sealed record ResolvedGroup(string Key, string? Id, ImmutableArray<ResolvedItem> Items);

public sealed record ResolvedSection(string Key, string? Id, ImmutableArray<ResolvedGroup> Groups);

public sealed record ResolvedLayout(ImmutableArray<ResolvedSection> Sections);

public enum DiagnosticSeverity { Warning, Error }

// A null section key identifies a single screen-level diagnostic.
public sealed record LayoutDiagnostic(string Code, DiagnosticSeverity Severity, string Message,
    string? SectionKey = null, string? ComponentId = null, string? Property = null);

public sealed record ResolutionResult(ResolvedLayout Layout, ImmutableArray<LayoutDiagnostic> Diagnostics);
