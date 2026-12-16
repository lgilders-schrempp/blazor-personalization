using System.Diagnostics.CodeAnalysis;
using Microsoft.AspNetCore.Components;
using Microsoft.AspNetCore.Components.Forms;
using Microsoft.AspNetCore.Components.Rendering;

namespace Sivas.Personalization.Blazor;

// Retain the native parser and binding. A failed parse belongs to the field, not the
// disposable InputBase instance, so restoring the fragment never replays an edit.
public sealed class SivasInputNumber<TValue> : InputNumber<TValue> where TValue : struct
{
    [CascadingParameter] internal EditorDraft? Draft { get; set; }

    // A native number input exposes an empty value for incomplete edits such as "-".
    // Keep the editable string intact and let InputNumber parse it on change.
    protected override void BuildRenderTree(RenderTreeBuilder builder)
    {
        builder.OpenElement(0, "input");
        builder.AddMultipleAttributes(1, AdditionalAttributes);
        builder.AddAttribute(2, "type", "text");
        builder.AddAttribute(3, "inputmode", "decimal");
        builder.AddAttribute(4, "name", NameAttributeValue);
        builder.AddAttribute(5, "class", CssClass);
        builder.AddAttribute(6, "value", CurrentValueAsString);
        builder.AddAttribute(7, "onchange", EventCallback.Factory.CreateBinder<string?>(this,
            value => CurrentValueAsString = value, CurrentValueAsString));
        builder.SetUpdatesAttributeName("value");
        builder.AddElementReferenceCapture(8, reference => Element = reference);
        builder.CloseElement();
    }

    protected override string? FormatValueAsString(TValue value) =>
        Draft?.Raw ?? base.FormatValueAsString(value);

    protected override bool TryParseValueFromString(string? value, out TValue result,
        [NotNullWhen(false)] out string? validationErrorMessage)
    {
        if (base.TryParseValueFromString(value, out result, out validationErrorMessage))
        {
            Draft?.Clear();
            return true;
        }
        if (Draft == null || EditContext == null)
            return false;

        Draft.Reject(EditContext, FieldIdentifier, value, validationErrorMessage!);
        // InputBase treats the unchanged model value as a no-op. Only the store above reports the error.
        result = Value!;
        validationErrorMessage = null;
        return true;
    }
}
