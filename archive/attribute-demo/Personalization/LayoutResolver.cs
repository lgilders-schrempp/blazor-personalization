using System.Text.Json;

namespace Personalization;

/// <summary>Declarations define the default reading order. Omit span limits to lock the width.</summary>
public sealed record ItemDefinition(string Id, int Span, bool Movable = false, bool Hideable = false,
    int? MinSpan = null, int? MaxSpan = null);

public sealed record LayoutItem(string Id, int Span, bool Visible);

public sealed record Layout(IReadOnlyList<LayoutItem> Items, IReadOnlyList<string> Diagnostics);

/// <summary>Resolve one 12-column container from application definitions and untrusted JSON.</summary>
public static class LayoutResolver
{
    public static Layout Resolve(string scope, IReadOnlyList<ItemDefinition> definitions, string json)
    {
        var defaults = definitions.Select(d => new LayoutItem(d.Id, d.Span, true)).ToArray();
        var ids = new HashSet<string>(StringComparer.Ordinal);
        foreach (var field in definitions)
        {
            if (string.IsNullOrWhiteSpace(field.Id) || !ids.Add(field.Id))
                return new(defaults, ["Missing or duplicate item ID. Using the default layout."]);

            if (field.Span is < 1 or > 12 || (field.MinSpan ?? field.Span) < 1 ||
                field.MinSpan > field.Span || field.MaxSpan < field.Span || (field.MaxSpan ?? field.Span) > 12)
                throw new ArgumentException($"Invalid developer span limits for {field.Id}.", nameof(definitions));
        }

        JsonElement root;
        try
        {
            using var document = JsonDocument.Parse(json, new() { AllowDuplicateProperties = false });
            root = document.RootElement.Clone();
        }
        catch (JsonException)
        {
            return new(defaults, ["Malformed JSON or duplicate keys. Using the default layout."]);
        }

        if (root.ValueKind != JsonValueKind.Object ||
            !root.TryGetProperty("schemaVersion", out var version) || Integer(version) != 1 ||
            !root.TryGetProperty("scope", out var name) || name.ValueKind != JsonValueKind.String ||
            !name.ValueEquals(scope) || !root.TryGetProperty("items", out var items) ||
            items.ValueKind != JsonValueKind.Object)
        {
            return new(defaults, ["Unsupported schema, scope or items. Using the default layout."]);
        }

        var issues = new List<string>();
        foreach (var property in items.EnumerateObject())
        {
            if (!ids.Contains(property.Name))
                issues.Add($"{property.Name} is no longer defined. Preference ignored.");
        }

        // Reserve locked slots and explicit destinations. Resolve ties in declaration order.
        var slots = new LayoutItem?[definitions.Count];
        var pending = new Queue<LayoutItem>();
        for (var i = 0; i < definitions.Count; i++)
        {
            var field = definitions[i];
            var item = defaults[i];
            var target = field.Movable ? -1 : i;
            if (items.TryGetProperty(field.Id, out var changes))
            {
                if (changes.ValueKind != JsonValueKind.Object)
                {
                    issues.Add($"{field.Id} needs a preference object. Using its defaults.");
                }
                else
                {
                    item = ApplyProperties(field, item, changes, issues);
                    if (changes.TryGetProperty("order", out var value))
                    {
                        if (!field.Movable || Integer(value) is not int order || order < 1 ||
                            order > slots.Length || !definitions[order - 1].Movable)
                            issues.Add($"{field.Id} cannot move to the requested position.");
                        else if (slots[order - 1] is not null)
                            issues.Add($"{field.Id} requested an occupied position. Keeping relative order.");
                        else
                            target = order - 1;
                    }
                }
            }

            if (target >= 0)
                slots[target] = item;
            else
                pending.Enqueue(item);
        }

        return new(slots.Select(item => item ?? pending.Dequeue()).ToArray(), issues);
    }

    private static LayoutItem ApplyProperties(ItemDefinition field, LayoutItem item, JsonElement changes,
        List<string> issues)
    {
        foreach (var change in changes.EnumerateObject())
        {
            var value = change.Value;
            switch (change.Name)
            {
                case "order":
                    break; // Resolved against all other items by the container.
                case "visible" when value.ValueKind is JsonValueKind.True or JsonValueKind.False:
                    if (value.GetBoolean() || field.Hideable)
                        item = item with { Visible = value.GetBoolean() };
                    else
                        issues.Add($"{field.Id} must remain visible.");
                    break;
                case "span" when Integer(value) is int span:
                    var width = Math.Clamp(span, field.MinSpan ?? field.Span, field.MaxSpan ?? field.Span);
                    if (width != span)
                        issues.Add($"{field.Id} span adjusted from {span} to {width}.");
                    item = item with { Span = width };
                    break;
                default:
                    issues.Add($"{field.Id}.{change.Name} is invalid or unsupported. Ignored.");
                    break;
            }
        }

        return item;
    }

    private static int? Integer(JsonElement value) =>
        value.ValueKind == JsonValueKind.Number && value.TryGetInt32(out var number) ? number : null;
}
