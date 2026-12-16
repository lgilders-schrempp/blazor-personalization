using Microsoft.AspNetCore.Components.Forms;

namespace Sivas.Personalization.Blazor;

// Lives with an authorized field in one section and edit session, across editor remounts.
internal sealed class EditorDraft
{
    internal string BrowserKey { get; } = Guid.NewGuid().ToString("N");
    internal string? Raw { get; private set; }

    private EditContext? _context;
    private FieldIdentifier _field;
    private ValidationMessageStore? _messages;

    internal void Reject(EditContext context, FieldIdentifier field, string? text, string error)
    {
        if (_context != context || !_field.Equals(field))
        {
            Clear();
            _context = context;
            _field = field;
            _messages = new ValidationMessageStore(context);
        }
        Raw = text;
        _messages!.Clear(field);
        _messages.Add(field, error);
        context.NotifyFieldChanged(field);
        context.NotifyValidationStateChanged();
    }

    internal void Clear()
    {
        var context = _context;
        _messages?.Clear();
        Raw = null;
        _messages = null;
        _context = null;
        context?.NotifyValidationStateChanged();
    }
}
