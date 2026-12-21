# Sivas.Personalization.Native

Optional .NET 10 Razor class library for native Blazor text and date inputs. Reference this library and import `Sivas.Personalization.Native`. It depends on `Sivas.Personalization.Blazor`, which brings in Core. It has no additional script, registration, vendor or configurator requirement.

## Use

Inside an existing `SivasGroup` on a form with an edit context, declare each input once.

```razor
@using Sivas.Personalization.Native

<SivasInputText Id="customer" Label="Customer" WidthPercent="50" CanMove
                @bind-Value="_draft.Customer" placeholder="Customer name" />

<SivasInputDate TValue="DateTime?" Id="deliveryDate" Label="Delivery date"
                WidthPercent="50" CanMove @bind-Value="_draft.DeliveryDate"
                @bind-Value:after="DateChanged" />
```

Return the complete business task from `DateChanged`. Layer 2 tracks the binding until that task settles. No surrounding `SivasLayoutItem` or manual change registration is required. The wrappers pass through `Value`, `ValueChanged`, `ValueExpression`, `DisplayName` and `AdditionalAttributes`. The date wrapper also exposes `Type` and `ParsingErrorMessage`. Use a native date value type supported by `InputDate<TValue>`. For example, use `Type="InputDateType.Time"` with `TimeOnly?`.

## Field identity and validation

- `Id` is the stable layout key. Keep it and the same layout constraints when changing editor implementations. Omitting it produces a fixed editor with an automatically associated label. Give simultaneous forms distinct `IdPrefix` values.
- Layer 2 prefixes the HTML ID with the form prefix. It escapes keys that would collide with a command or notice, plus keys beginning with `field-`. The layout key stays unchanged. Use the associated label or `data-item` when locating a field. Blazor matches parameter names without regard to case. Supply an explicit HTML ID in `AdditionalAttributes` when it needs to differ from the layout key. Provide a unique value. As with other attribute-capturing components, use either a dictionary or individual unmatched attributes on a declaration.
- `Label` supplies the visible label. `DisplayName` is passed to the native component. A validation message follows the bound field. If binding manually, supply the native `ValueExpression` as well as the value and callback.
- The underlying Blazor input owns native parsing, change timing, validation association and CSS state. The application owns business validation. The tracked binding is `ValueChanged`, including `@bind-Value:after`. Unmatched attributes carrying `EventCallback` or `EventCallback<T>` use the shared Layer 2 `SivasEditor.TrackAttributes` helper and the same contract. This covers pointer, touch, drag and other typed events without a list of supported argument classes. Ordinary HTML attributes stay unchanged. Blazor still needs to know how to deliver the event. Raw delegates and work launched outside a returned task have no automatic tracking guarantee.
- Native controls keep their own date input UI and browser conventions. A shared layout carries placement and size. It does not convert values or change how the editor interprets text.

Typed attribute forwarding caches a generic delegate per native value and event argument type. It uses `MakeGenericMethod` on first use. The supported experiment baseline is .NET 10 Interactive Server. EXP-017 exercised this path in a fully trimmed Windows x64 console consumer. Events worked, but the linker reported IL2060. EXP-018 resolved the separate Core layout-reading defect. The native library still has IL2060 for forwarding and IL2091 for the date parameter. Keep full framework trimming disabled for now. AOT was not tested.

The wrappers expose component parameters. Code that needs the native component instance through `@ref` can still declare the original input inside `SivasLayoutItem`. That manual path must register asynchronous changes separately.
