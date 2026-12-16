using System.Collections.Immutable;

namespace Sivas.Personalization.Core;

// Effective source restrictions belong to the declaration, never to a previous resolution.
internal sealed record LayoutRules(bool IsAuthorized, bool IsVisible, decimal Minimum, decimal Maximum,
    bool CanResize, bool CanReorder, bool CanMove, bool CanReceive, ImmutableHashSet<string>? AllowedContainers)
{
    internal static LayoutRules For(LayoutNode node, IReadOnlyDictionary<string, LayoutNode> nodes)
    {
        decimal minimum = 0, maximum = 100;
        bool authorized = true, visible = true, resize = true, reorder = true, receive = true;
        bool? move = null;
        ImmutableHashSet<string>? allowed = null;

        for (var current = node; current != null; current = current.ParentKey is { } key ? nodes[key] : null)
        {
            authorized &= current.IsAuthorized;
            visible &= current.IsVisible;
            if (current.Layout is not { } options)
                continue;

            if (options.MinWidthPercent is <= 0 or > 100 || options.MaxWidthPercent is <= 0 or > 100 ||
                options.AllowedContainers?.Any(string.IsNullOrWhiteSpace) == true ||
                current.Kind != LayoutKind.Item && options.WidthPercent.HasValue)
                throw new ArgumentException($"Invalid layout options for '{current.Key}'.");
            minimum = Math.Max(minimum, options.MinWidthPercent ?? 0);
            maximum = Math.Min(maximum, options.MaxWidthPercent ?? 100);
            resize &= options.CanResize != false;
            reorder &= options.CanReorder != false;
            receive &= options.CanReceive != false;
            if (options.CanMove.HasValue)
                move = (move ?? true) && options.CanMove.Value;
            if (options.AllowedContainers is { } destinations)
                allowed = allowed?.Intersect(destinations) ?? destinations.WithComparer(StringComparer.Ordinal);
        }

        if (minimum > maximum || node.Layout?.WidthPercent is { } width &&
            (width <= 0 || width < minimum || width > maximum))
            throw new ArgumentException($"Incompatible width or bounds for '{node.Key}'.");

        return new LayoutRules(authorized, visible, minimum, maximum, resize, reorder, move ?? false, receive, allowed);
    }
}
