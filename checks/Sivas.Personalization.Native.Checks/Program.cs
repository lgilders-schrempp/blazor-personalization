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

await CheckForwardingAsync();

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

// Preserve a previously unknown payload type without registering it in the adapter.
static async Task CheckForwardingAsync()
{
    var session = new PersonalizationSession(Sivas.Personalization.Core.Personalization.Empty, () => Task.FromResult(true));
    using var editor = new ProbeEditor(session.Editors);
    var hold = new TaskCompletionSource(TaskCreationOptions.RunContinuationsAsynchronously);
    var payload = new BusinessEvent();
    BusinessEvent? received = null;
    var callback = EventCallback.Factory.Create<BusinessEvent>(new object(), (BusinessEvent value) =>
    {
        received = value;
        return hold.Task;
    });
    var attributes = editor.Forward(callback);
    var forwarded = (EventCallback<BusinessEvent>)attributes["onbusiness"];
    if (((EventCallback<BusinessEvent>)attributes["onempty"]).HasDelegate ||
        !ReferenceEquals(attributes["data-example"], editor.Example))
        throw new InvalidOperationException("An empty callback or ordinary attribute was rewritten.");

    var work = forwarded.InvokeAsync(payload);
    if (!ReferenceEquals(received, payload) || work.IsCompleted || session.Editors.IsReady)
        throw new InvalidOperationException("The business callback lost its argument or pending state.");
    hold.SetResult();
    await work;
    if (!session.Editors.IsReady) throw new InvalidOperationException("The callback did not release its hold.");

    var throwing = EventCallback.Factory.Create<BusinessEvent>(new object(),
        (BusinessEvent _) => Task.FromException(new ApplicationException("Failed change")));
    var failed = (EventCallback<BusinessEvent>)editor.Forward(throwing)["onbusiness"];
    try
    {
        await failed.InvokeAsync(payload);
        throw new InvalidOperationException("The callback failure was swallowed.");
    }
    catch (ApplicationException) { }
    if (!session.Editors.IsReady) throw new InvalidOperationException("A failed event stranded the editor.");
    Console.WriteLine("Passed native-custom-event");
}

sealed class BusinessEvent : EventArgs;

// Exercise the real adapter and session without requiring a renderer for this check.
sealed class ProbeEditor : NativeEditor<string?>, IHandleEvent
{
    public ProbeEditor(EditorReadiness readiness) => Editors = readiness;
    public List<string> Example { get; } = ["attribute"];

    public IReadOnlyDictionary<string, object> Forward(EventCallback<BusinessEvent> callback)
    {
        AdditionalAttributes = new Dictionary<string, object>
        {
            ["onbusiness"] = callback,
            ["onempty"] = default(EventCallback<BusinessEvent>),
            ["data-example"] = Example
        };
        return InputAttributes;
    }

    Task IHandleEvent.HandleEventAsync(EventCallbackWorkItem item, object? arg) => item.InvokeAsync(arg);
}
