using Microsoft.AspNetCore.Components;

// Experimental controls compile separately so they cannot preserve code in
// the production publish. Both use the same Layer 2 readiness service.
sealed partial class Probe<TValue>
{
    public object Attribute(object value)
    {
        if (value is EventCallback callback)
            return Track(EventCallback.Factory.Create<object>(this, callback));
#if GENERATED
        return Dispatch(value);
#else
        return value;
#endif
    }

    public EventCallback<TArgs> Forward<TArgs>(Func<TArgs, Task> callback)
    {
        var original = EventCallback.Factory.Create(new object(), callback);
#if GENERATED
        return (EventCallback<TArgs>)Attribute(original);
#else
        // This assumes the caller still knows TArgs before attribute capture.
        return Track(original);
#endif
    }
}
