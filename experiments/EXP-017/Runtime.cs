using Microsoft.AspNetCore.Components;

// Exercise the same boxed attribute path used by the shipped native wrappers.
sealed partial class Probe<TValue>
{
    public object Attribute(object value)
    {
        AdditionalAttributes = new Dictionary<string, object> { ["onprobe"] = value };
        return InputAttributes["onprobe"];
    }

    public EventCallback<TArgs> Forward<TArgs>(Func<TArgs, Task> callback) =>
        (EventCallback<TArgs>)Attribute(EventCallback.Factory.Create(new object(), callback));
}
