using System.Collections.Frozen;
using System.Collections.Immutable;

namespace Sivas.Personalization.Core;

public enum LayoutKind { Section, Group, Item }

// Null leaves the decision to other declarations in the chain.
public sealed record LayoutOptions(
    decimal? WidthPercent = null,
    decimal? MinWidthPercent = null,
    decimal? MaxWidthPercent = null,
    bool? CanResize = null,
    bool? CanReorder = null,
    bool? CanMove = null,
    bool? CanReceive = null,
    ImmutableHashSet<string>? AllowedContainers = null);

// Key links the host's nodes within this snapshot. Only Id is addressable by JSON.
public sealed record LayoutNode(
    string Key,
    LayoutKind Kind,
    string? ParentKey = null,
    string? Id = null,
    LayoutOptions? Layout = null,
    bool IsAuthorized = true,
    bool IsVisible = true);

public sealed class LayoutDeclaration
{
    // Input order defines sibling order. Walking sections, groups and items defines ties.
    public ImmutableArray<LayoutNode> Entries { get; }
    internal object Identity { get; } = new();
    internal ILookup<string?, LayoutNode> Children { get; }
    internal FrozenDictionary<string, LayoutNode> ByKey { get; }
    internal FrozenDictionary<string, LayoutRules> Rules { get; }
    internal FrozenDictionary<string, LayoutNode> ById { get; }

    public LayoutDeclaration(IEnumerable<LayoutNode> entries)
    {
        Entries = entries.ToImmutableArray();
        var nodes = new Dictionary<string, LayoutNode>(StringComparer.Ordinal);
        var ids = new HashSet<string>(StringComparer.Ordinal);
        foreach (var node in Entries)
        {
            ArgumentException.ThrowIfNullOrWhiteSpace(node.Key);
            if (!nodes.TryAdd(node.Key, node))
                throw new ArgumentException($"Duplicate declaration key '{node.Key}'.");
            if (node.Id is { } id && (string.IsNullOrWhiteSpace(id) || !ids.Add(id)))
                throw new ArgumentException($"Empty or duplicate screen ID '{id}'.");
        }

        foreach (var node in Entries)
        {
            nodes.TryGetValue(node.ParentKey ?? string.Empty, out var parent);
            bool valid = node.Kind switch
            {
                LayoutKind.Section => node.ParentKey is null,
                LayoutKind.Group => parent?.Kind == LayoutKind.Section,
                LayoutKind.Item => parent?.Kind == LayoutKind.Group,
                _ => false
            };
            if (!valid)
                throw new ArgumentException($"Invalid parent or kind for '{node.Key}'.");
        }

        Rules = Entries.ToFrozenDictionary(node => node.Key,
            node => LayoutRules.For(node, nodes), StringComparer.Ordinal);
        var eligible = Entries.Where(node => Rules[node.Key].IsAuthorized).ToArray();
        Children = eligible.ToLookup(node => node.ParentKey, StringComparer.Ordinal);
        ByKey = eligible.ToFrozenDictionary(node => node.Key, StringComparer.Ordinal);
        ById = eligible.Where(node => node.Id != null).ToFrozenDictionary(node => node.Id!, StringComparer.Ordinal);
    }
}
