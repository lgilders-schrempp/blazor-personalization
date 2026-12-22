using System.Diagnostics.CodeAnalysis;
using System.Globalization;
using System.Reflection;
using Microsoft.AspNetCore.Components;
using Microsoft.AspNetCore.Components.Forms;
using Microsoft.AspNetCore.Components.Web;
using Sivas.Personalization.Blazor;

namespace Sivas.Personalization.Radzen;

// Only explicit vendor parameters cross the boundary. Keep Blazor defaults,
// cascading values and layout declarations out of the forwarded dictionary.
public abstract class RadzenEditor<[DynamicallyAccessedMembers(DynamicallyAccessedMemberTypes.PublicProperties)] TControl> : SivasEditor
{
    private static readonly HashSet<string> VendorNames = typeof(TControl).GetProperties()
        .Where(p => p.IsDefined(typeof(ParameterAttribute), inherit: true))
        .Select(p => p.Name).ToHashSet(StringComparer.OrdinalIgnoreCase);

    [Parameter] public string? Label { get; set; }
    [Parameter] public bool ReadOnly { get; set; }
    [Parameter] public bool Immediate { get; set; }
    [Parameter] public global::Radzen.InputSize InputSize { get; set; } = global::Radzen.InputSize.Medium;
    [Parameter] public string? Name { get; set; }
    [Parameter] public int TabIndex { get; set; }
    [Parameter] public string? Placeholder { get; set; }
    [Parameter] public bool Disabled { get; set; }
    [Parameter] public FieldIdentifier FieldIdentifier { get; set; }
    [Parameter(CaptureUnmatchedValues = true)] public IReadOnlyDictionary<string, object>? Attributes { get; set; }
    [Parameter] public EventCallback<ElementReference> MouseEnter { get; set; }
    [Parameter] public EventCallback<ElementReference> MouseLeave { get; set; }
    [Parameter] public EventCallback<MouseEventArgs> ContextMenu { get; set; }
    [Parameter] public CultureInfo? Culture { get; set; }
    [Parameter] public CultureInfo? UICulture { get; set; }
    [Parameter] public string? Style { get; set; }
    [Parameter] public bool Visible { get; set; } = true;

    protected override bool LayoutVisible => base.LayoutVisible && Visible;
    protected Dictionary<string, object>? TrackedAttributes { get; private set; }
    protected Dictionary<string, object> Forwarded { get; } = new(StringComparer.OrdinalIgnoreCase);

    public override Task SetParametersAsync(ParameterView parameters)
    {
        foreach (var parameter in parameters)
            if (!parameter.Cascading && VendorNames.Contains(parameter.Name))
                Forwarded[parameter.Name] = parameter.Value!;
        return base.SetParametersAsync(parameters);
    }

    protected override void OnParametersSet()
    {
        base.OnParametersSet();
        // The cascading readiness service and captured attributes are available only
        // after Blazor has applied parameters. Keep typed events on the static path.
        if (MouseEnter.HasDelegate) Forwarded[nameof(MouseEnter)] = Track(MouseEnter);
        if (MouseLeave.HasDelegate) Forwarded[nameof(MouseLeave)] = Track(MouseLeave);
        if (ContextMenu.HasDelegate) Forwarded[nameof(ContextMenu)] = Track(ContextMenu);
        TrackedAttributes = Attributes == null ? null : TrackAttributes(Attributes);
        if (TrackedAttributes != null) Forwarded[nameof(Attributes)] = TrackedAttributes;
    }
}
