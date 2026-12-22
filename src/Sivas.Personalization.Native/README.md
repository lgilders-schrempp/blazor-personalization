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

Return the complete business task from `DateChanged`. The input receives the original callback. The application handles any work that could conflict with a layout change. No surrounding `SivasLayoutItem` or manual change registration is required. The wrappers pass through `Value`, `ValueChanged`, `ValueExpression`, `DisplayName` and `AdditionalAttributes`. The date wrapper also exposes `Type` and `ParsingErrorMessage`. Use a native date value type supported by `InputDate<TValue>`. For example, use `Type="InputDateType.Time"` with `TimeOnly?`.

## Field identity and validation

- `Id` is the stable layout key. Keep it and the same layout constraints when changing editor implementations. Omitting it produces a fixed editor with an automatically associated label. Give simultaneous forms distinct `IdPrefix` values.
- Layer 2 prefixes the HTML ID with the form prefix. It escapes keys that would collide with a command or notice, plus keys beginning with `field-`. The layout key stays unchanged. Use the associated label or `data-item` when locating a field. Blazor matches parameter names without regard to case. Supply an explicit HTML ID in `AdditionalAttributes` when it needs to differ from the layout key. Provide a unique value. As with other attribute-capturing components, use either a dictionary or individual unmatched attributes on a declaration.
- `Label` supplies the visible label. `DisplayName` is passed to the native component. A validation message follows the bound field. If binding manually, supply the native `ValueExpression` as well as the value and callback.
- The underlying Blazor input owns parsing, change timing, validation association and CSS state. The wrapper forwards `ValueChanged` and copies unmatched attributes without rewriting their callbacks. The application decides which work to finish, defer or ignore. A hook in `@bind-Value:after` runs after assignment. Guard the setter or prevent editing earlier when the assignment itself is unsafe.
- Native controls keep their own date input UI and browser conventions. A shared layout carries placement and size. It does not convert values or change how the editor interprets text.

The [direct forwarding probe](../../checks/EXP-017/Direct.cs) checks the current native library in a trimmed Windows x64 console consumer. The date wrapper matches the trimming annotation on `InputDate<TValue>`. Earlier EXP-017 tracking variants use the historical fixture. The probe does not establish support for a fully trimmed application or AOT.

The wrappers expose component parameters. Code that needs the native component instance through `@ref` can still declare the original input inside `SivasLayoutItem`. Neither path registers business tasks with the layout engine.
