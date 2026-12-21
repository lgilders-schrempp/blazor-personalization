using Microsoft.AspNetCore.Components;
using Microsoft.AspNetCore.Components.Web;
using Sivas.Personalization.Blazor;
using Sivas.Personalization.Native;
using Preferences = Sivas.Personalization.Core.Personalization;

// A separate diagnostic attributes any layout-reading failure to the Core path.
if (args is ["--layout"])
{
    var layout = Sivas.Personalization.Core.PersonalizationJson.Read("""
        {"version":1,"components":{"deliveryDate":{"widthPercent":40}}}
        """);
    var valid = layout.Diagnostics.IsEmpty && layout.Components.Count == 1 &&
        layout.Components.TryGetValue("deliveryDate", out var field) && field.WidthPercent == 40;
    var status = valid ? "accepted" : string.Join(",", layout.Diagnostics.Select(d => d.Code));
    Console.WriteLine($"Layout {status} reflection={System.Text.Json.JsonSerializer.IsReflectionEnabledByDefault}");
    if (!valid) Environment.ExitCode = 1;
    return;
}

// Run the same checks before and after linking. No direct reference
// to the adapter's private bridge or preservation hint is needed by this consumer.
var checks = new (string Name, Func<Task> Run)[]
{
    ("pointer", () => Deliver<string?, PointerEventArgs>(new() { PointerId = 17 })),
    ("date-custom", () => Deliver<DateTime?, ShipmentEvent>(new(42))),
    ("value-payload", () => Deliver<string?, Quantity>(new(5))),
    ("untyped", Untyped),
    ("cached-receiver", CachedReceiver),
    ("overlap", Overlap),
    ("replacement", Replacement),
    ("failed", () => Rejected(false)),
    ("cancelled", () => Rejected(true)),
    ("disposed", Disposed),
    ("passthrough", Passthrough)
};

foreach (var (name, run) in checks)
{
    await run().WaitAsync(TimeSpan.FromSeconds(5));
    Console.WriteLine($"Passed {name}");
}

// Withhold one application-defined class from the generated registry. Measure
// the actual task and hold independently so missed tracking cannot look like success.
using (var late = new Probe<string?>())
{
    var hold = new TaskCompletionSource(TaskCreationOptions.RunContinuationsAsynchronously);
    var calls = 0;
    var work = late.Forward<LateEvent>(_ =>
    {
        calls++;
        return hold.Task;
    }).InvokeAsync(new());
    Require(calls == 1 && !work.IsCompleted, "Late event was dropped.");
    Console.WriteLine(late.Ready ? "Late event untracked" : "Late event tracked");
    hold.SetResult();
    await work;
    Require(calls == 1 && late.Ready, "Late event did not finish normally.");
}

static void Require(bool condition, string message)
{
    if (!condition) throw new InvalidOperationException(message);
}

static async Task Deliver<TValue, TArgs>(TArgs payload)
{
    using var editor = new Probe<TValue>();
    var hold = new TaskCompletionSource(TaskCreationOptions.RunContinuationsAsynchronously);
    var calls = 0;
    var callback = editor.Forward<TArgs>(received =>
    {
        calls++;
        Require(typeof(TArgs).IsValueType ? Equals(payload, received) : ReferenceEquals(payload, received),
            "Wrong callback payload.");
        return hold.Task;
    });
    var pending = callback.InvokeAsync(payload);
    Require(calls == 1 && !editor.Ready && !pending.IsCompleted, "Pending event was not tracked.");
    hold.SetResult();
    await pending;
    Require(editor.Ready && calls == 1, "Event replayed or failed to release.");
}

static async Task Untyped()
{
    using var editor = new Probe<string?>();
    var hold = new TaskCompletionSource(TaskCreationOptions.RunContinuationsAsynchronously);
    object? received = null;
    EventCallback original = EventCallback.Factory.Create(new object(), (object arg) =>
    {
        received = arg;
        return hold.Task;
    });
    var callback = (EventCallback<object>)editor.Attribute(original);
    var payload = new MouseEventArgs { Detail = 3 };
    var pending = callback.InvokeAsync(payload);
    Require(!editor.Ready && !pending.IsCompleted && ReferenceEquals(received, payload), "Untyped event was lost.");
    hold.SetResult();
    await pending;
    Require(editor.Ready, "Untyped event left a pending hold.");
}

static async Task CachedReceiver()
{
    // Same generic pair, different callbacks and readiness sessions.
    using var first = new Probe<string?>();
    using var next = new Probe<string?>();
    var calls = new List<int>();
    var a = first.Forward<ShipmentEvent>(e =>
    {
        Require(!first.Ready && next.Ready, "Wrong first owner.");
        calls.Add(e.Id);
        return Task.CompletedTask;
    });
    var b = next.Forward<ShipmentEvent>(e =>
    {
        Require(first.Ready && !next.Ready, "Cached a previous owner.");
        calls.Add(-e.Id);
        return Task.CompletedTask;
    });
    await a.InvokeAsync(new(1));
    await b.InvokeAsync(new(2));
    await a.InvokeAsync(new(3));
    Require(first.Ready && next.Ready && calls.SequenceEqual([1, -2, 3]), "Wrong callback sequence.");
}

static Task Overlap() => PendingPair(false);
static Task Replacement() => PendingPair(true);

static async Task PendingPair(bool replace)
{
    using var editor = new Probe<DateOnly?>();
    var first = new TaskCompletionSource(TaskCreationOptions.RunContinuationsAsynchronously);
    var second = new TaskCompletionSource(TaskCreationOptions.RunContinuationsAsynchronously);
    var a = editor.Forward<ChangeEventArgs>(_ => first.Task).InvokeAsync(new());
    Require(!editor.Ready, "First callback not tracked.");
    if (replace)
    {
        editor.Session.ReplaceDraft();
        Require(editor.Ready, "Old work blocked the replacement.");
    }
    var b = editor.Forward<ChangeEventArgs>(_ => second.Task).InvokeAsync(new());
    first.SetResult();
    await a;
    Require(!editor.Ready && !b.IsCompleted, "Old work released the pending callback.");
    second.SetResult();
    await b;
    Require(editor.Ready, "Readiness did not recover.");
}

static async Task Rejected(bool cancel)
{
    using var editor = new Probe<string?>();
    var hold = new TaskCompletionSource(TaskCreationOptions.RunContinuationsAsynchronously);
    var callback = editor.Forward<ShipmentEvent>(_ => hold.Task);
    var work = callback.InvokeAsync(new(7));
    Require(!editor.Ready, "Missing hold before rejection.");
    var expected = new InvalidOperationException("Rejected by business code.");
    if (cancel) hold.SetCanceled();
    else hold.SetException(expected);
    try
    {
        await work;
        throw new InvalidOperationException("Rejection was swallowed.");
    }
    catch (OperationCanceledException) when (cancel && work.IsCanceled) { }
    catch (InvalidOperationException error) when (!cancel && ReferenceEquals(error, expected)) { }
    Require(editor.Ready, "Rejection left the editor blocked.");
}

static async Task Disposed()
{
    var editor = new Probe<string?>();
    var callback = editor.Forward<ShipmentEvent>(_ => throw new InvalidOperationException("Stale callback ran."));
    editor.Dispose();
    await callback.InvokeAsync(new(8));
    Require(editor.Ready, "Disposed editor started work.");
}

static Task Passthrough()
{
    using var editor = new Probe<string?>();
    var empty = (EventCallback<ShipmentEvent>)editor.Attribute(default(EventCallback<ShipmentEvent>));
    var other = new List<int> { 1 };
    Require(!empty.HasDelegate && ReferenceEquals(editor.Attribute(other), other) && editor.Ready,
        "An empty callback or ordinary attribute was rewritten.");
    return Task.CompletedTask;
}

sealed class ShipmentEvent(int id) : EventArgs
{
    public int Id { get; } = id;
}

sealed class LateEvent : EventArgs;
readonly record struct Quantity(int Amount);

// Deliberately unreachable. The runner checks that only the linked artifact loses this type.
sealed class Exp017UnusedMarker;

// The real NativeEditor and Layer 2 session do the work. Bypass only the
// ComponentBase render request that would otherwise require a live renderer.
sealed partial class Probe<TValue> : NativeEditor<TValue>, IHandleEvent
{
    public PersonalizationSession Session { get; } = new(Preferences.Empty, () => Task.FromResult(true));
    public bool Ready => Session.Editors.IsReady;

    public Probe() => Editors = Session.Editors;

    Task IHandleEvent.HandleEventAsync(EventCallbackWorkItem item, object? arg) => item.InvokeAsync(arg);
}
