using System.Collections.Immutable;
using Sivas.Personalization.Core;

namespace Experiment.Core;

// Layer 1 experiment. Inputs are inspected capabilities, never browser coordinates.
// A local edge can be a no-op. A missing arrival edge leaves automatic placement intact.
internal static class InsertionProjection
{
    internal sealed record Edges(int? Before, int? After);

    internal sealed record Boundary(Edges Earlier, Edges Unshifted);

    // Share two possible source ranks per legal edge. Removing an earlier
    // sibling shifts the insertion rank by one. An arrival uses the unshifted pair.
    internal static Dictionary<string, Dictionary<int, Boundary>> Inspect(IEnumerable<FieldOptions> fields)
    {
        var rows = new Dictionary<string, Dictionary<int, Boundary>>();
        var seen = new HashSet<ImmutableArray<int>>();

        void Add(ImmutableArray<int> slots)
        {
            if (slots.IsDefaultOrEmpty || !seen.Add(slots)) return;
            string key = string.Join(',', slots);
            if (rows.ContainsKey(key)) return;
            var row = rows[key] = [];
            // Fixed residents have no entry. Hidden movable siblings retain their rank.
            for (int i = 0; i < slots.Length; i++)
            {
                int? previous = i > 0 ? slots[i - 1] : null;
                int? next = i + 1 < slots.Length ? slots[i + 1] : null;
                row.Add(slots[i], new(new(previous, slots[i]), new(slots[i], next)));
            }
        }

        foreach (var field in fields)
        {
            if (field.CanReorder && field.Positions.Length > 1) Add(field.Positions);
            foreach (var target in field.Destinations)
                if (target.Group != field.Group && target.Error == null && target.CanReorder)
                    Add(target.Positions);
        }

        return rows;
    }
}
