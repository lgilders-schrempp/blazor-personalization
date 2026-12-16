using System.Diagnostics.CodeAnalysis;
using Microsoft.AspNetCore.Components;
using Microsoft.AspNetCore.Components.Forms;

namespace Sivas.Personalization.Blazor;

// Retain the native parser and binding. A failed parse belongs to the field, not the
// disposable InputBase instance, so restoring the fragment never replays an edit.
public sealed class SivasInputNumber<TValue> : InputNumber<TValue> where TValue : struct
{
    [CascadingParameter] internal EditorDraft? Draft { get; set; }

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
