using System.Collections.Immutable;
using System.Text.Json;
using Sivas.Personalization.Core;

namespace Sivas.Personalization.Configurator;

// Publish each slot list and destination once per immutable layout. Buttons
// carry only indices, including for groups with different fixed residents.
internal sealed class GestureMetadata
{
    private readonly record struct Target(string? Group, bool Error, decimal? Width, int? Order,
        bool CanReorder, int Positions);

    private readonly Dictionary<string, (int Positions, string Destinations)> _handles = [];
    public string Table { get; }

    public GestureMetadata(IEnumerable<FieldOptions> fields)
    {
        var positions = new Dictionary<ImmutableArray<int>, int>();
        var targets = new Dictionary<Target, int>();
        int Slots(ImmutableArray<int> slots)
        {
            if (slots.IsEmpty) return -1;
            if (!positions.TryGetValue(slots, out int index))
                positions.Add(slots, index = positions.Count);
            return index;
        }

        foreach (var field in fields)
        {
            if (!field.CanMove && (!field.CanReorder || field.Positions.Length < 2)) continue;
            var ids = new List<int>();
            foreach (var option in field.Destinations)
            {
                if (option.Group == field.Group) continue;
                var target = new Target(option.Group, option.Error != null, option.Width,
                    option.Order, option.CanReorder, Slots(option.Positions));
                if (!targets.TryGetValue(target, out int index))
                    targets.Add(target, index = targets.Count);
                ids.Add(index);
            }
            _handles.Add(field.Id, (Slots(field.Positions), JsonSerializer.Serialize(ids)));
        }

        Table = JsonSerializer.Serialize(new
        {
            slots = positions.OrderBy(p => p.Value).Select(p => p.Key),
            targets = targets.OrderBy(p => p.Value).Select(p => p.Key)
        }, JsonSerializerOptions.Web);
    }

    public string Positions(string id)
    {
        int index = _handles[id].Positions;
        return index >= 0 ? index.ToString(System.Globalization.CultureInfo.InvariantCulture) : "";
    }

    public string Destinations(string id) => _handles[id].Destinations;
}
