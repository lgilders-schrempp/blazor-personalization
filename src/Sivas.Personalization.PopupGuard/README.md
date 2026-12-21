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

- Each descendant `[data-sivas-business]` region supplies its own lock through `inert` or `disabled`. The add-on follows this browser state during business operations, incoming layout changes and live configuration.
- A trigger must identify a panel with `aria-haspopup` and a single `aria-controls` ID. The target role must match the popup type. A supported panel is a direct body child, or an enclosing body child with evidence it moved from the field region or contains a unique combobox pointing to the same listbox. Use separate, unambiguous panels.
- While locked, the guard blocks events, marks the owned panel inert and requests dismissal with Escape. It keeps a visible closing panel protected. It never interprets values, validates input or decides when to save, apply or defer a layout.
- Use one wrapper. An editor with an independent safeguard must support the same ownership contract before combining the two. The matching `SivasDatePicker` supports this contract. Earlier builds do not. Interactive Server in Chrome was tested with Radzen.Blazor 13.6.1. Other vendors, shared portals, shadow DOM and other render modes require verification.

## Editors with their own fallback

A participating editor puts its verified panel ID in `data-sivas-popup-fallback` on its host. The owner exposes a synchronous `Symbol.for('sivas.popup.protection.v1')` predicate on the nearest business fieldset. The editor calls it with the host and panel. Only true delegates panel protection. The panel must be a direct body child with matching trigger, ID and role. A locally inert panel stays local. The owner keeps an accepted closing panel protected until hidden. The editor retains its own trigger restrictions and cleanup. No registration is needed for ordinary linked popups without an editor safeguard.

## Optional runtime switch

For a fixed choice, omit the wrapper and library reference entirely on screens that do not need protection. To switch without rebuilding the form, capture the wrapper with `@ref` and await `TrySetEnabledAsync(bool)`. A `true` result confirms ownership. A refused switch, such as a request while a linked popup is open or the form is locked, preserves the last confirmed state. If the browser reply is lost, the call returns `false` and both `StateKnown` and `Enabled` become `false`. The browser may already have switched. Check `StateKnown` before treating this as a confirmed disable. Request the desired state again when safe, even if it matches the last confirmed value. Use it at application boundaries where the host also knows no work is pending. A disabled wrapper still has a loaded module. Disabling returns protection to participating editors. Editors without a local safeguard lose detached-panel protection.
