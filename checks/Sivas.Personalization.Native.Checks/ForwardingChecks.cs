using Microsoft.AspNetCore.Components;
using Sivas.Personalization.Native;

// Run the identical forwarding checks in the normal and fully linked consumers.
internal static class ForwardingChecks
{
    internal static async Task RunAsync()
    {
        using var editor = new ProbeEditor();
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
        if (!ReferenceEquals(received, payload) || work.IsCompleted || !forwarded.Equals(callback) || !ReferenceEquals(work, hold.Task))
            throw new InvalidOperationException("The business callback lost its argument or pending state.");
        var second = forwarded.InvokeAsync(payload);
        if (!ReferenceEquals(second, hold.Task)) throw new InvalidOperationException("Overlapping callback was intercepted.");
        hold.SetResult();
        await work;

        var throwing = EventCallback.Factory.Create<BusinessEvent>(new object(),
            (BusinessEvent _) => Task.FromException(new ApplicationException("Failed change")));
        var failed = (EventCallback<BusinessEvent>)editor.Forward(throwing)["onbusiness"];
        try
        {
            await failed.InvokeAsync(payload);
            throw new InvalidOperationException("The callback failure was swallowed.");
        }
        catch (ApplicationException) { }
        var cancelled = EventCallback.Factory.Create<BusinessEvent>(new object(),
            (BusinessEvent _) => Task.FromCanceled(new CancellationToken(true)));
        var aborted = (EventCallback<BusinessEvent>)editor.Forward(cancelled)["onbusiness"];
        if (!aborted.InvokeAsync(payload).IsCanceled)
            throw new InvalidOperationException("The cancellation was swallowed.");

        // Boxed value-type callbacks and late events keep the original receiver.
        var total = 0;
        var count = EventCallback.Factory.Create<int>(new object(), (int n) => { total += n; });
        var original = editor.ForwardValue(count);
        editor.Dispose();
        await original.InvokeAsync(7);
        if (total != 7) throw new InvalidOperationException("The wrapper intercepted a late event.");
        Console.WriteLine("Passed native-custom-event");
    }

    private sealed class BusinessEvent : EventArgs;

    private sealed class ProbeEditor : NativeEditor<string?>
    {
        public List<string> Example { get; } = ["attribute"];

        public EventCallback<int> ForwardValue(EventCallback<int> callback)
        {
            AdditionalAttributes = new Dictionary<string, object> { ["oncount"] = callback };
            return (EventCallback<int>)InputAttributes["oncount"];
        }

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
    }
}
