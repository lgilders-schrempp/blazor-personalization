using System.Buffers;
using System.Collections.Immutable;
using System.Globalization;
using System.Text;
using System.Text.Json;

namespace Sivas.Personalization.Core;

public static class PersonalizationJson
{
    public static Personalization Read(string? json)
    {
        Personalization Failure(string code, string message) =>
            new(json, [], [new(code, DiagnosticSeverity.Error, message)]);

        try
        {
            using var document = JsonDocument.Parse(json ?? string.Empty);
            var root = document.RootElement;
            if (root.ValueKind != JsonValueKind.Object || !root.TryGetProperty("version", out var version) ||
                root.EnumerateObject().Count(p => p.NameEquals("version")) != 1)
                return Failure("InvalidDocument", "Expected one version property.");
            if (!Number(version, out var number) || number != 1)
                return Failure("UnsupportedVersion", "Only version 1 is supported.");
            if (!root.TryGetProperty("components", out var fields) || fields.ValueKind != JsonValueKind.Object ||
                root.EnumerateObject().Count(p => p.NameEquals("components")) != 1)
                return Failure("InvalidDocument", "Expected one components object.");

            var diagnostics = ImmutableArray.CreateBuilder<LayoutDiagnostic>();
            var components = new Dictionary<string, ComponentPreference>(StringComparer.Ordinal);
            foreach (var property in Properties(root))
                if (property.Key is not ("version" or "components"))
                    diagnostics.Add(Unknown(property.Key));

            foreach (var field in Properties(fields))
            {
                string id = field.Key;
                if (string.IsNullOrWhiteSpace(id) || field.Count() != 1 ||
                    field.First().Value.ValueKind != JsonValueKind.Object)
                {
                    diagnostics.Add(new("InvalidComponent", DiagnosticSeverity.Warning,
                        "Expected one object per nonempty field ID.", ComponentId: string.IsNullOrWhiteSpace(id) ? null : id));
                    continue;
                }

                var request = ReadRequest(id, field.First().Value, diagnostics);
                if (request != new ComponentPreference())
                    components.Add(id, request);
            }
            return new Personalization(json, components, diagnostics.ToImmutable());
        }
        catch (Exception error) when (error is JsonException or InvalidOperationException or ArgumentException)
        {
            return Failure("InvalidDocument", "The personalization document could not be read.");
        }
    }

    // Group duplicates explicitly. Reversing JSON keys cannot select a different winner.
    private static IEnumerable<IGrouping<string, JsonProperty>> Properties(JsonElement element) =>
        element.EnumerateObject().GroupBy(p => p.Name, StringComparer.Ordinal).OrderBy(g => g.Key, StringComparer.Ordinal);

    // TryGetDecimal can round. Compare the candidate with the original JSON number
    // exactly, including exponent notation, without reflection-based serialization.
    private static bool Number(JsonElement element, out decimal number)
    {
        number = 0;
        return element.ValueKind == JsonValueKind.Number && element.TryGetDecimal(out number) &&
               JsonElement.DeepEquals(element, JsonElement.Parse(number.ToString(CultureInfo.InvariantCulture)));
    }

    private static LayoutDiagnostic Unknown(string name, string? id = null) =>
        new("UnknownProperty", DiagnosticSeverity.Warning, "Unrecognized property.", ComponentId: id, Property: name);

    private static ComponentPreference ReadRequest(string id, JsonElement field,
        ImmutableArray<LayoutDiagnostic>.Builder diagnostics)
    {
        if (!field.EnumerateObject().Any())
            diagnostics.Add(new("InvalidComponent", DiagnosticSeverity.Warning,
                "Expected at least one deviation.", ComponentId: id));

        string? container = null;
        int? order = null;
        decimal? width = null;
        foreach (var property in Properties(field))
        {
            var value = property.First().Value;
            if (property.Count() == 1)
            {
                switch (property.Key)
                {
                    case "widthPercent" when Number(value, out var percent) && percent is > 0 and <= 100:
                        width = percent;
                        continue;
                    case "container" when value.ValueKind == JsonValueKind.String &&
                                          !string.IsNullOrWhiteSpace(value.GetString()):
                        container = value.GetString();
                        continue;
                    case "order" when Number(value, out var slot) && slot is >= 1 and <= int.MaxValue &&
                                      decimal.IsInteger(slot):
                        order = (int)slot;
                        continue;
                    case not ("widthPercent" or "container" or "order"):
                        diagnostics.Add(Unknown(property.Key, id));
                        continue;
                }
            }
            diagnostics.Add(new("InvalidProperty", DiagnosticSeverity.Warning,
                "Invalid or duplicate property.", ComponentId: id, Property: property.Key));
        }

        // A bad destination must never turn a remote position into a local reorder.
        if (order.HasValue && container == null && field.TryGetProperty("container", out _))
        {
            diagnostics.Add(new("DependentOrder", DiagnosticSeverity.Warning,
                "Order requires a valid destination.", ComponentId: id, Property: "order"));
            order = null;
        }
        return new ComponentPreference(width, container, order);
    }

    // Export recognized deviations for the current screen without modifying the loaded dataset.
    public static string Write(LayoutDeclaration declaration, Personalization preferences)
    {
        var requests = Deviations(declaration, preferences);
        var buffer = new ArrayBufferWriter<byte>();
        using var writer = new Utf8JsonWriter(buffer);
        writer.WriteStartObject();
        writer.WriteNumber("version", 1);
        writer.WriteStartObject("components");
        foreach (var (id, request) in requests)
        {
            writer.WriteStartObject(id);
            if (request.WidthPercent is { } width)
                writer.WriteNumber("widthPercent", width);
            if (request.Container is { } target)
                writer.WriteString("container", target);
            if (request.Order is { } order)
                writer.WriteNumber("order", order);
            writer.WriteEndObject();
        }
        writer.WriteEndObject();
        writer.WriteEndObject();
        writer.Flush();
        return Encoding.UTF8.GetString(buffer.WrittenSpan);
    }

    private static ImmutableSortedDictionary<string, ComponentPreference> Deviations(
        LayoutDeclaration declaration, Personalization preferences)
    {
        var requests = ImmutableSortedDictionary.Create<string, ComponentPreference>(StringComparer.Ordinal);
        if (preferences.Components.Count == 0) return requests;

        var diagnostics = ImmutableArray.CreateBuilder<LayoutDiagnostic>();
        foreach (var section in declaration.Children[null])
        foreach (var group in LayoutResolver.PlaceSection(declaration, preferences, section.Key, diagnostics)
            .GroupBy(member => member.GroupKey))
        {
            var members = group.ToList();
            var hasOrder = members.Any(m => m.RequestedOrder.HasValue);
            if (hasOrder) RetainEffectiveOrders(members, section.Key, diagnostics);

            foreach (var placement in members)
            {
                var item = placement.Item;
                if (item.Id is not { } id || !preferences.Components.TryGetValue(id, out var request))
                    continue;

                // Retain a permitted width even when capped. A veto at either end
                // suppresses it only if that restriction applies to the actual placement.
                var deviation = new ComponentPreference(
                    placement.WidthAccepted && request.WidthPercent != item.Layout?.WidthPercent ? request.WidthPercent : null,
                    placement.Incoming ? request.Container : null,
                    placement.RequestedOrder);
                if (deviation != new ComponentPreference())
                    requests = requests.Add(id, deviation);
            }
        }
        return requests;
    }

    // Work on a private placement list. Retain the original requests and diagnostics
    // in the loaded document, but only export orders that won a slot in this group.
    private static void RetainEffectiveOrders(List<LayoutResolver.Placement> members, string section,
        ImmutableArray<LayoutDiagnostic>.Builder diagnostics)
    {
        var expected = LayoutResolver.OrderItems(members, section, diagnostics);
        for (int i = 0; i < members.Count; i++)
        {
            var member = members[i];
            if (member.RequestedOrder is { } slot && (!member.CanReorder || slot > expected.Length ||
                expected[slot - 1].Key != member.Item.Key))
                members[i] = member with { RequestedOrder = null };
        }

        // A declared slot may still protect a field from a sibling's move. Test
        // removal after filtering collisions, without re-resolving other groups.
        var trial = new LayoutResolver.SlotTrial(members, section, diagnostics);
        for (int i = 0; i < members.Count; i++)
        {
            var member = members[i];
            if (member.Incoming || member.RequestedOrder != member.OriginalOrder) continue;
            trial.MatchesWithout(member.Item.Id!, expected, commit: true);
        }
    }
}
