using Microsoft.AspNetCore.Components;
using Microsoft.JSInterop;
using Sivas.Personalization.Core;

namespace Sivas.Personalization.Blazor;

// A fixed cascade lasts for the screen's lifetime. Blazor may skip parameter delivery to
// unchanged children, so only disposal removes a declaration from the live hierarchy.
internal sealed class ScreenRegistry(Action refresh)
{
    internal List<SivasSection> Sections { get; } = [];
    internal long Revision { get; private set; }
    internal long OrderRevision { get; private set; }
    internal bool Collecting { get; private set; }

    internal void Begin()
    {
        // Server renders can overlap before the browser acknowledges the previous batch.
        if (Collecting)
            PruneUnavailable();
        Revision++;
        Collecting = true;
    }

    [JSInvokable]
    public void OrderChanged(long observedRevision)
    {
        // A delayed notification from a replaced set of markers is already superseded.
        if (observedRevision == OrderRevision)
            StructureChanged();
    }

    internal void StructureChanged()
    {
        // A keyed move can arrive while a parameter refresh is already collecting.
        OrderRevision++;
        Invalidate();
    }

    internal void Invalidate()
    {
        if (Collecting)
            return;
        Begin();
        refresh();
    }

    private void PruneUnavailable()
    {
        foreach (var section in Sections)
            section.PruneUnavailable();
    }

    internal (ElementReference Marker, LayoutNode Node)[] Close()
    {
        Collecting = false;
        PruneUnavailable();
        var entries = new List<(ElementReference, LayoutNode)>();
        foreach (var section in Sections)
        {
            entries.Add((section.Marker, section.Declare(LayoutKind.Section)));
            foreach (var group in section.Groups)
            {
                entries.Add((group.Marker, group.Declare(LayoutKind.Group, section.Key)));
                foreach (var item in group.Items)
                {
                    if (item.ChildContent == null)
                        throw new InvalidOperationException($"Missing content for '{item.Owner.Id}'.");
                    entries.Add((item.Marker, item.Owner.Declare(LayoutKind.Item, group.Key)));
                }
            }
        }
        return entries.ToArray();
    }
}

// A composed editor supplies the metadata. Its inner layout item supplies the marker and fragment.
public sealed class ItemReservation
{
    internal ItemReservation(SivasGroup group, SivasDeclaration owner) => (Group, Owner) = (group, owner);
    internal SivasGroup Group { get; }
    internal SivasDeclaration Owner { get; }
}
