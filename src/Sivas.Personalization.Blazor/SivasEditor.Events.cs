using Microsoft.AspNetCore.Components;
using System.Collections.Concurrent;

namespace Sivas.Personalization.Blazor;

public abstract partial class SivasEditor
{
    // Do not mutate the caller's dictionary or retain its event receivers in the cache.
    protected Dictionary<string, object> TrackAttributes(IReadOnlyDictionary<string, object>? source)
    {
        var attributes = new Dictionary<string, object>(StringComparer.OrdinalIgnoreCase);
        if (source != null)
            foreach (var pair in source) attributes[pair.Key] = Forward(pair.Value);
        return attributes;
    }

    // Razor boxes EventCallback<T> inside unmatched attributes. Close the bridge
    // once per argument type, preserving the original receiver and typed payload.
    private static readonly ConcurrentDictionary<Type, Func<SivasEditor, object, object>> Forwarders = new();

    private object Forward(object attribute)
    {
        if (attribute is EventCallback callback)
            return Track(EventCallback.Factory.Create<object>(this, callback));
        if (attribute?.GetType() is not { IsGenericType: true } type ||
            type.GetGenericTypeDefinition() != typeof(EventCallback<>))
            return attribute!;

        var forward = Forwarders.GetOrAdd(type, static callbackType =>
        {
            Func<SivasEditor, object, object> template = ForwardTyped<EventArgs>;
            return template.Method.GetGenericMethodDefinition().MakeGenericMethod(callbackType.GenericTypeArguments)
                .CreateDelegate<Func<SivasEditor, object, object>>();
        });
        return forward(this, attribute);
    }

    private static object ForwardTyped<TArgs>(SivasEditor editor, object attribute) =>
        editor.Track((EventCallback<TArgs>)attribute);
}
