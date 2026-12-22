using Microsoft.AspNetCore.Components;
using Microsoft.AspNetCore.Components.Forms;
using Sivas.Personalization.Blazor;
using Sivas.Personalization.Native;
using System.Reflection;

// Cover each date input value type with both nullable and non-nullable bindings.
Check<InputText, SivasInputText>();
Check<InputDate<DateTime>, SivasInputDate<DateTime>>();
Check<InputDate<DateTime?>, SivasInputDate<DateTime?>>();
Check<InputDate<DateTimeOffset>, SivasInputDate<DateTimeOffset>>();
Check<InputDate<DateTimeOffset?>, SivasInputDate<DateTimeOffset?>>();
Check<InputDate<DateOnly>, SivasInputDate<DateOnly>>();
Check<InputDate<DateOnly?>, SivasInputDate<DateOnly?>>();
Check<InputDate<TimeOnly>, SivasInputDate<TimeOnly>>();
Check<InputDate<TimeOnly?>, SivasInputDate<TimeOnly?>>();

await ForwardingChecks.RunAsync();

static void Check<TInput, TWrapper>()
    where TInput : new()
    where TWrapper : new()
{
    var expected = Parameters(typeof(TInput));
    var actual = Parameters(typeof(TWrapper));
    var input = new TInput();
    var wrapper = new TWrapper();
    foreach (var (name, original) in expected)
    {
        if (!actual.TryGetValue(name, out var property) || property.PropertyType != original.PropertyType)
            throw new InvalidOperationException($"{typeof(TWrapper)} must preserve {original.PropertyType} {name}.");

        if (property.GetCustomAttribute<ParameterAttribute>()!.CaptureUnmatchedValues !=
            original.GetCustomAttribute<ParameterAttribute>()!.CaptureUnmatchedValues)
            throw new InvalidOperationException($"{typeof(TWrapper)} must preserve unmatched attribute capture for {name}.");

        if (!Equals(original.GetValue(input), property.GetValue(wrapper)))
            throw new InvalidOperationException($"{typeof(TWrapper)} must preserve the default for {name}. Expected '{original.GetValue(input) ?? "(null)"}', got '{property.GetValue(wrapper) ?? "(null)"}'.");
    }

    var layout = Parameters(typeof(SivasEditor));
    foreach (var (name, inherited) in layout)
        if (!actual.TryGetValue(name, out var property) || property.DeclaringType != inherited.DeclaringType)
            throw new InvalidOperationException($"{typeof(TWrapper)} must inherit the layout parameter {name}.");

    Console.WriteLine($"Passed {typeof(TInput)} with {expected.Count} native and {layout.Count} layout parameters");
}

static Dictionary<string, PropertyInfo> Parameters(Type type) => type.GetProperties()
    .Where(property => property.SetMethod?.IsPublic == true && property.IsDefined(typeof(ParameterAttribute)))
    .ToDictionary(property => property.Name, StringComparer.Ordinal);
