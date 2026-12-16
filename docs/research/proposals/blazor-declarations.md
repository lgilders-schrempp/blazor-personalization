# Component and wrapper declarations

**Historical proposal · Superseded 16 December 2026**

The [agreed design](../mvp-design.md#developer-contract) uses composition and a shared `LayoutOptions` parameter. The interface and individual parameters below preserve the earlier proposal for [Q-008](../open-questions.md#core-contract).

Use the `Sivas` prefix for the MVP. The three layout components are `SivasSection`, `SivasGroup` and `SivasLayoutItem`. The proposed `IPersonalizable` contract lets a SIVAS editor supply its own declaration. The exact parameters and registration mechanism remain open. The [v1 JSON format](personalization-v1.md) stays unchanged.

## Developer view

```razor
<SivasSection Id="order" Preferences="@preferences">
    <SivasGroup Id="details">
        <SivasLayoutItem Id="deliveryDate" WidthPercent="50" CanMove="true">
            <label for="delivery">Delivery date</label>
            <InputDate id="delivery" @bind-Value="model.DeliveryDate" />
            <ValidationMessage For="@(() => model.DeliveryDate)" />
        </SivasLayoutItem>
    </SivasGroup>
    <SivasGroup Id="shipping">
        <SivasTextBox Id="carrier" CanMove="false" @bind-Value="model.Carrier" />
    </SivasGroup>
</SivasSection>
```

| Role | Responsibility |
|---|---|
| `SivasSection` | Coordinate the groups in one form, gather declarations and render the resolved layout. Try one section as the common owner in EXP-003. |
| `SivasGroup` | Declare a named destination and the operations it permits for its children. |
| `SivasLayoutItem` | Treat the editor, label, help and validation as one movable item. Use it for existing controls that need a separate declaration. |

For [EXP-003](../verification-plan.md), try one Radzen integration alongside the wrapped native editor. Here `SivasTextBox` would wrap `RadzenTextBox` and declare itself through the same contract. This tests how much markup a screen can omit before extending the component library.

## Rules

- Use the stable ID for identity. Derive the default group and order from markup. The developer supplies only the defaults and restrictions that cannot be inferred.
- Expose typed Blazor parameters for width and its bounds, independent permissions to resize, reorder and move, and permitted destinations. Component logic may narrow those permissions as application state changes.
- Apply the same rules to wrapped and integrated editors. A move requires the item, source and destination to permit it. A section or group restriction cannot be relaxed by a child. Evaluate width and placement separately.
- A request for `{"container":"shipping","order":2}` on `deliveryDate` places it after `carrier` if permitted. The original declaration stays in Details. Removing the preference restores the default layout.

## Framework boundary

The Blazor layer can share a [section context](https://learn.microsoft.com/en-us/aspnet/core/blazor/components/cascading-values-and-parameters?view=aspnetcore-10.0) with descendants. Send only IDs, default placement, sizing and effective constraints to the framework-independent core. The core returns the ordered layout and diagnostics. Keep [child content](https://learn.microsoft.com/en-us/aspnet/core/blazor/components/?view=aspnetcore-10.0) and bindings in Blazor. The section renders each available field once using the resolved placement.

## Feasibility check

Prove that registration captures the original parent and order without mounting a second editor. Change the dataset while a field has an unsaved edit and a validation error. Move it to the other group and back, then correct and submit it. Compare values, errors, focus and callback counts with [FEAT-001](../acceptance-criteria.md). Blazor scopes [`@key` to siblings under one parent](https://learn.microsoft.com/en-us/aspnet/core/blazor/components/element-component-model-relationships?view=aspnetcore-10.0), so a key alone cannot guarantee instance reuse across groups.
