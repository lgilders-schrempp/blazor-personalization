using System.Collections.Immutable;

namespace Sivas.Personalization.Core;

public sealed record ComponentPreference(decimal? WidthPercent = null, string? Container = null, int? Order = null);

// Requests survive changes to the declaration. SourceJson also retains unrecognized data.
public sealed class Personalization
{
    public static Personalization Empty { get; } = new(null, [], []);
    internal object Identity { get; } = new();

    public string? SourceJson { get; }
    public ImmutableSortedDictionary<string, ComponentPreference> Components { get; }
    public ImmutableArray<LayoutDiagnostic> Diagnostics { get; }

    internal Personalization(string? sourceJson, IEnumerable<KeyValuePair<string, ComponentPreference>> components,
        ImmutableArray<LayoutDiagnostic> diagnostics)
    {
        SourceJson = sourceJson;
        Components = components.ToImmutableSortedDictionary(StringComparer.Ordinal);
        Diagnostics = diagnostics;
    }
}
