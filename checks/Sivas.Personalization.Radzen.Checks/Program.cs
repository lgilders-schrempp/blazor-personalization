using Microsoft.AspNetCore.Components;
using Radzen.Blazor;
using Sivas.Personalization.Core;
using Sivas.Personalization.Radzen;
using System.Reflection;

// Compare inherited parameters as well as editor-specific settings. Closing the
// generic pair twice catches an accidentally hard-coded date or callback type.
Check(typeof(RadzenTextBox), typeof(SivasTextBox));
Check(typeof(RadzenDatePicker<DateTime?>), typeof(SivasDatePicker<DateTime?>));
Check(typeof(RadzenDatePicker<DateOnly>), typeof(SivasDatePicker<DateOnly>));

static void Check(Type vendor, Type wrapper)
{
    var expected = Parameters(vendor);
    var actual = Parameters(wrapper);
    foreach (var (name, original) in expected)
    {
        if (!actual.TryGetValue(name, out var property) ||
            property.PropertyType != original.PropertyType ||
            property.GetCustomAttribute<ParameterAttribute>()!.CaptureUnmatchedValues !=
                original.GetCustomAttribute<ParameterAttribute>()!.CaptureUnmatchedValues)
            throw new InvalidOperationException($"{wrapper.Name} must preserve {original.PropertyType} {name}.");
    }

    var layout = typeof(LayoutOptions).GetProperties();
    foreach (var option in layout)
        if (!actual.TryGetValue(option.Name, out var property) || property.PropertyType != option.PropertyType)
            throw new InvalidOperationException($"{wrapper.Name} must expose {option.Name} directly.");

    Console.WriteLine($"Passed {vendor} with {expected.Count} vendor and {layout.Length} layout parameters");
}

static Dictionary<string, PropertyInfo> Parameters(Type type) => type.GetProperties()
    .Where(property => property.SetMethod?.IsPublic == true && property.IsDefined(typeof(ParameterAttribute)))
    .ToDictionary(property => property.Name, StringComparer.Ordinal);
