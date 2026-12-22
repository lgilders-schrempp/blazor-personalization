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

public sealed record ResolutionResult(ResolvedLayout Layout, ImmutableArray<LayoutDiagnostic> Diagnostics)
{
    // Keep only opaque identities. Results need not retain imported JSON
    // or the complete declaration, which can include unauthorized fields.
    private readonly object? _declaration, _preferences;

    internal ResolutionResult(ResolvedLayout layout, ImmutableArray<LayoutDiagnostic> diagnostics,
        LayoutDeclaration declaration, Personalization preferences) : this(layout, diagnostics)
    {
        _declaration = declaration.Identity;
        _preferences = preferences.Identity;
    }

    // Public construction and 'with' copies can supply different data. Only an
    // original resolver result can be reused for these exact immutable inputs.
    private ResolutionResult(ResolutionResult original)
    {
        Layout = original.Layout;
        Diagnostics = original.Diagnostics;
    }

    internal bool Matches(LayoutDeclaration declaration, Personalization preferences) =>
        _declaration == declaration.Identity && _preferences == preferences.Identity;

    // Provenance is an optimization and has no effect on the public value.
    public bool Equals(ResolutionResult? other) =>
        other != null && Layout == other.Layout && Diagnostics == other.Diagnostics;

    public override int GetHashCode() => HashCode.Combine(Layout, Diagnostics);
}
