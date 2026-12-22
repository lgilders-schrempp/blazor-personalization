# Sivas.Personalization.PopupGuard

Optional Layer 2 Razor class library for .NET 10 interactive Blazor forms. It depends on `Sivas.Personalization.Blazor`. It can run independently of the configurator and of vendor integrations.

## Use

Reference this library and wrap an existing shipment component containing `SivasForm`, or wrap the form itself. The application must serve Razor class library static assets. No service registration, script tag or form callback is required.

```razor
@using Sivas.Personalization.PopupGuard

<SivasPopupGuard>
    <ShipmentForm />
</SivasPopupGuard>
```

The wrapper uses a `display: contents` element. It delays rendering the child until the browser has connected. A failed import or connection displays Retry. Code outside the wrapper must allow for a child reference that is unavailable during startup. Check direct-child CSS selectors when adding the wrapper.

## Behavior

- Each descendant `[data-sivas-business]` region supplies its own lock through `inert` or `disabled`. The live configurator supplies this state during preview. The application controls the region during business operations and explicit runtime changes.
- A trigger must identify a panel with `aria-haspopup` and a single `aria-controls` ID. The target role must match the popup type. A supported panel is a direct body child, or an enclosing body child with evidence it moved from the field region or contains a unique combobox pointing to the same listbox. Use separate, unambiguous panels.
- While locked, the guard blocks events and marks the owned panel inert. It sends Escape when the panel is visible, including when a previously hidden panel opens during the lock. The guard checks again at unlock. A panel that stayed hidden is released without Escape. The guard preserves any `inert` set by the application.
- After unlock, protection follows the visible panel through dismissal, even if the trigger omits or removes `aria-expanded`. The guard releases its claim when the panel leaves the document, stops occupying layout space (including an animation ending in `display: none`) or the associated trigger explicitly reopens it by changing `aria-expanded` to `true`. It rechecks dismissal before refusing a runtime switch. It never interprets values, validates input or decides when to save, apply or defer a layout.
- The popup must handle Escape and finish hiding, or signal a new expansion. A panel that stays in the layout without either signal can remain inert. Verify your vendor's close behavior before opting in.
- Use one wrapper. The application must handle unsupported links, missing triggers and panels outside the supported ownership rules. The Radzen adapter has no independent fallback. Verify the actual panel in each host before relying on this protection. The reference app uses Interactive Server in Chrome with Radzen.Blazor 13.6.1. Shared portals, shadow DOM and other render modes require verification.

## Optional runtime switch

For a fixed choice, omit the wrapper and library reference entirely on screens that do not need protection. To switch without rebuilding the form, capture the wrapper with `@ref` and await `TrySetEnabledAsync(bool)`. A `true` result confirms ownership. A refused switch, such as a request while a linked popup is open or the form is locked, preserves the last confirmed state. If the browser reply is lost, the call returns `false` and both `StateKnown` and `Enabled` become `false`. The browser may already have switched. Check `StateKnown` before treating this as a confirmed disable. Request the desired state again when safe, even if it matches the last confirmed value. Use it at application boundaries where the host also knows no work is pending. A disabled wrapper still has a loaded module. When disabled, the application handles detached UI itself.
