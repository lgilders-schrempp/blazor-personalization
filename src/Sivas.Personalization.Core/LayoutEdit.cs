using System.Collections.Immutable;

namespace Sivas.Personalization.Core;

// A null property value removes its request. Move without a slot uses automatic placement.
public abstract record LayoutEdit
{
    public sealed record Width(decimal? Value) : LayoutEdit;
    public sealed record Position(int? Value) : LayoutEdit;
    public sealed record Move(string? Container, int? Position = null) : LayoutEdit
    {
        public new int? Position { get; init; } = Position;
    }
    public sealed record Reset : LayoutEdit;
}

public sealed record EditOutcome(Personalization Preferences, ResolutionResult Result, string? Error);

public sealed record DestinationOptions(string? Group, string? Error, decimal? Width,
    ImmutableArray<int> Positions, int? Order, bool CanReorder);

public sealed record FieldOptions(string Id, string? DefaultGroup, int DefaultOrder, decimal? DefaultWidth,
    string? Group, int Order, decimal? Width, ComponentPreference Requested, decimal Minimum, decimal Maximum,
    bool CanResize, bool CanReorder, bool CanMove, ImmutableArray<int> Positions,
    ImmutableArray<DestinationOptions> Destinations, string? ResizeError, string? ReorderError, string? MoveError);
