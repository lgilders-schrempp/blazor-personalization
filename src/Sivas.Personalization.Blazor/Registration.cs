using Microsoft.AspNetCore.Components;
using Sivas.Personalization.Core;

namespace Sivas.Personalization.Blazor;

// One synchronous declaration pass. A closed pass cannot change the published snapshot.
internal sealed class ScreenBatch(Action<ScreenBatch> refresh)
{
    internal void Invalidate() => refresh(this);
    internal List<SectionRegistration> Sections { get; } = [];
    internal bool Closed { get; private set; }

    internal LayoutNode[] Close()
    {
        Closed = true;
        var nodes = new List<LayoutNode>();
        foreach (var section in Sections)
        {
            nodes.Add(section.Node);
            foreach (var group in section.Groups)
            {
                nodes.Add(group.Node);
                foreach (var slot in group.Items)
                {
                    if (slot.Content is null)
                        throw new InvalidOperationException($"Missing content for '{slot.Node.Id}'.");
                    nodes.Add(slot.Node);
                }
            }
        }
        return nodes.ToArray();
    }
}

internal sealed class SectionRegistration(ScreenBatch batch, LayoutNode node, SivasSection owner)
{
    internal ScreenBatch Batch => batch;
    internal LayoutNode Node => node;
    internal SivasSection Owner => owner;
    internal List<GroupRegistration> Groups { get; } = [];
}

internal sealed class GroupRegistration(SectionRegistration section, LayoutNode node, string? title)
{
    internal SectionRegistration Section => section;
    internal LayoutNode Node => node;
    internal string? Title => title;
    internal List<ItemReservation> Items { get; } = [];

    private readonly Dictionary<SivasDeclaration, ItemReservation> _reservations = [];

    internal ItemReservation Reserve(SivasDeclaration owner, LayoutNode item)
    {
        // Both a cascading update and normal parameter delivery can reach the same component.
        if (_reservations.TryGetValue(owner, out var existing))
        {
            // Cascading notifications visit old subscribers first. The subsequent direct
            // declaration pass supplies final sibling order after insertion or removal.
            Items.Remove(existing);
            Items.Add(existing);
            existing.Node = item;
            return existing;
        }

        var slot = new ItemReservation(this, item);
        owner.ActiveSlot = slot;
        _reservations.Add(owner, slot);
        Items.Add(slot);
        return slot;
    }
}

// Composed editors reserve their outer position before rendering their inner layout item.
public sealed class ItemReservation
{
    internal ItemReservation(GroupRegistration group, LayoutNode node) => (Group, Node) = (group, node);
    internal GroupRegistration Group { get; }
    internal LayoutNode Node { get; set; }
    internal RenderFragment? Content { get; set; }
}
