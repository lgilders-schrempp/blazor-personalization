# Sivas.Personalization.Radzen

Optional .NET 10 Razor class library for SIVAS personalization. It provides `SivasTextBox` and `SivasDatePicker` and depends on `Sivas.Personalization.Blazor` and `Radzen.Blazor`. Blazor brings in `Sivas.Personalization.Core`. No experiment or configurator project is required.

## Use in a Blazor app

Reference `Sivas.Personalization.Radzen` and import the two namespaces shown below. In the interactive host, map static assets, include the app's generated styles bundle and a Radzen theme, and load `_content/Radzen.Blazor/Radzen.Blazor.js` before the Blazor script. The adapters add no JavaScript.

This example assumes an existing order and its `EditContext`. It uses the layout consumer alone. To enable visual layout editing, reference the optional configurator separately and set `Configurator="SivasConfigurator.Default"` on the form.

```razor
@using Sivas.Personalization.Blazor
@using Sivas.Personalization.Radzen

<SivasForm @key="_order.Id" EditContext="_context">
    <ChildContent>
        <SivasSection Id="order">
            <SivasGroup Id="shipping" Title="Shipping">
                <SivasTextBox Id="carrier" Label="Carrier" @bind-Value="_order.Carrier" />
                <SivasDatePicker TValue="DateTime?" Id="deliveryDate" Label="Delivery date"
                                 DateFormat="yyyy-MM-dd" AllowClear WidthPercent="50" CanMove
                                 @bind-Value="_order.DeliveryDate" />
            </SivasGroup>
        </SivasSection>
    </ChildContent>
</SivasForm>
```

Both editors render the label, input and validation message together. They accept the standard layout parameters, `ReadOnly` and `Disabled`. Keep validation and save decisions in the application. When multiple forms share local field IDs, give each form a distinct `IdPrefix`.

## Parameters and behavior

`SivasTextBox` exposes the 23 Radzen text parameters. `SivasDatePicker<TValue>` exposes the 78 date parameters, including `ParseInput`, templates and callbacks. Specify `TValue` to match the binding, e.g. `DateTime?` for a nullable date. Omitted settings retain the vendor control's defaults. Older screens relying on ISO dates or clearing must now request them explicitly as shown above.

Use `WidthPercent`, `MinWidthPercent`, `MaxWidthPercent`, `CanResize`, `CanReorder`, `CanMove`, `CanReceive` and `AllowedContainers` directly. A supplied value overrides the corresponding setting in an optional shared `Layout` preset. The personalization `Id` identifies the layout item. An explicit `Name` identifies the control and should be unique on the page. Otherwise the picker uses its form-scoped ID to associate the label with the input. Layer 2 escapes generated IDs that conflict with a command or notice and keys starting with `field-`. Saved layout keys are unchanged.

Under WEB-074 the application decides how to parse, normalize and validate text. To reject input before the control normalizes it, provide an application rule that reports invalid input through the browser's validity API. The application decides whether the error should prevent entry. The same wrapper also works without this rule.

Set either `Visible="false"` or `IsVisible="false"` to remove the editor and its configuration target while retaining its authorized layout position. The application still controls authorization.

## External calendars

Radzen.Blazor 13.6.1 can place a calendar under the document body. Direct interaction isolation in preview covers the business fieldset. The application must also handle detached UI. Close the calendar first, withhold permission or opt into generic protection for a verified panel.

### Optional popup guard

Use the matching `Sivas.Personalization.PopupGuard` library if a form needs generic protection for external panels. Wrap the component that contains `SivasForm`, or wrap the form itself.

```razor
@using Sivas.Personalization.PopupGuard

<SivasPopupGuard>
    <ShipmentForm />
</SivasPopupGuard>
```

The guard follows the fieldset's `inert` or `disabled` state. The live preview supplies this state. For incoming layouts and business operations the application supplies it. Verify the trigger, panel ID and role association. If the panel cannot be identified, the application must choose another safe entry policy. There is no automatic DatePicker fallback.

The adapter's scoped CSS reserves room for the calendar buttons. Keep vendor selectors in this library. For a custom guarded session, mark the actual locking fieldset with `data-sivas-business` and follow the [standalone session contract](../../docs/research/scope-and-architecture.md#standalone-sessions). `SivasForm` supplies this fieldset automatically.

Bindings, explicit component events and attribute callbacks pass through without personalization tracking. Layer 4 must prevent conflicting assignments and handle late results, including work that finishes after the record changes. Avoid starting work from a permission check.

Omit `Id` to keep a field fixed. Its label still targets the input through a generated DOM ID scoped to the form. This ID does not appear in layout JSON.

Tested with Radzen.Blazor 13.6.1 and Interactive Server. On upgrade repeat the parameter, binding, on-demand reopening and application popup checks.
