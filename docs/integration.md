# Integrating personalization

Use the [reference application](../README.md#run-the-reference-application) to compare a clean-only order, an editable checklist and a shipment that consumes layouts without an editor. The examples below target .NET 10 Interactive Server. See [architecture](architecture.md#four-layers) for ownership and [project state](project-state.md#open-review-findings) for known limitations.

## Choose a host

| Need | Reference and use |
|---|---|
| Resolve or export preferences without a UI | [Core](../src/Sivas.Personalization.Core/) alone |
| Render fields in an existing form | [Blazor](../src/Sivas.Personalization.Blazor/) brings Core. Use `SivasScreen` inside `EditForm` for direct composition. |
| Add integrated preview isolation and a toolbar | Use `SivasForm` in place of `EditForm`. Add [Configurator](../src/Sivas.Personalization.Configurator/) for the default editing UI or supply a [custom editor](architecture.md#configurator-contract). |
| Bind text or date editors | Add [Native](../src/Sivas.Personalization.Native/README.md), [Radzen](../src/Sivas.Personalization.Radzen/README.md) or both. Each guide covers binding, parameters and labels. |
| Protect supported detached panels | Add [PopupGuard](../src/Sivas.Personalization.PopupGuard/README.md) independently and wrap the form or its parent component in `SivasPopupGuard`. |

Use the [sample project references](../samples/Sivas.Personalization.Reference/Sivas.Personalization.Reference.csproj) for the libraries you choose. In [Program.cs](../samples/Sivas.Personalization.Reference/Program.cs), register interactive server components, map static assets and enable the server render mode. Render the form inside an interactive component. Include the app's generated styles bundle. For Radzen.Blazor 13.6.1, also include a theme and load `_content/Radzen.Blazor/Radzen.Blazor.js` before Blazor as in [App.razor](../samples/Sivas.Personalization.Reference/Components/App.razor). The sample's `documents.js` implements its application policy.

## Add a form

This component uses Blazor, Native and Configurator. The host allows preview only for an unmodified record. Save layout stores exported preferences in the component for demonstration. The sample [workspace](../samples/Sivas.Personalization.Reference/Components/Workspace.razor) shows record actions, prompts, imports and screen switching.

```razor
@using Microsoft.AspNetCore.Components.Forms
@using Sivas.Personalization.Blazor
@using Sivas.Personalization.Configurator
@using Sivas.Personalization.Core
@using Sivas.Personalization.Native
@using LayoutDocument = Sivas.Personalization.Core.Personalization

<SivasForm EditContext="_context" Initial="_layout"
           Configurator="SivasConfigurator.Default"
           CanPersonalize="CanPersonalize" OnLayoutChanged="StoreLayout">
    <ChildContent>
        <SivasSection Id="order">
            <SivasGroup Id="details" Title="Order details">
                <SivasInputText Id="customer" Label="Customer" WidthPercent="50"
                                CanMove @bind-Value="_draft.Customer" />
                <SivasInputText Id="reference" Label="Reference" WidthPercent="50"
                                @bind-Value="_draft.Reference" />
            </SivasGroup>
            <SivasGroup Id="shipping" Title="Shipping">
                <SivasInputText Id="carrier" Label="Carrier" CanMove
                                @bind-Value="_draft.Carrier" />
            </SivasGroup>
        </SivasSection>
    </ChildContent>
</SivasForm>

@code {
    private sealed class Draft
    {
        public string Customer { get; set; } = "";
        public string Reference { get; set; } = "";
        public string Carrier { get; set; } = "";
    }

    private readonly Draft _draft = new();
    private EditContext _context = default!;
    private LayoutDocument _layout = LayoutDocument.Empty;

    protected override void OnInitialized() => _context = new EditContext(_draft);
    private bool CanPersonalize() => !_context.IsModified();
    private void StoreLayout(string json) => _layout = PersonalizationJson.Read(json);
}
```

Try Personalize before modifying a value. Resize Customer or move it to Shipping, then Save layout. To consume a layout without editing tools, omit `Configurator` and its import. To make the example editable again after business changes, implement record Save or Discard and refresh the edit context as appropriate for the application. A continuously editable form also needs to account for pending browser input, as described below.

### Declare fields once

- Give each addressable section, group and field a stable screen-wide ID. Keep the same ID and restrictions when swapping controls. Anonymous fields stay fixed. For a custom control, put the label, editor, help and validation in one `SivasLayoutItem`. The adapters already do this. See [Blazor only](../checks/WEB-067/BlazorOnly/Consumer.razor) and [equivalent order editors](../samples/Sivas.Personalization.Reference/Components/OrderFields.razor).
- Use `LayoutOptions` for shared defaults or set parameters on the field. Omit `WidthPercent` for automatic size. Set `CanMove` to opt into movement. Use `AllowedContainers` and destination `CanReceive` to restrict it. See [placement rules](personalization-v1.md#resolving-placement). Use `IsVisible` for temporary hiding and `IsAuthorized` for access. Apply revocations immediately.
- Keep an explicit `IdPrefix` stable per mounted form and unique on the page. Reserve application IDs with `ReservedIds`. HTML IDs and [layout keys](architecture.md#editor-adapters) have different lifetimes. Prefer continuous `@bind-Value` and a cascading edit context for the shipped adapters.

## Coordinate business actions

Use `OnSubmit` or the `OnValidSubmit` and `OnInvalidSubmit` pair for records. Add the validators required by the application. `SivasForm` forwards those callbacks to its internal form. Layout Save applies immediately and sends authorized JSON to `OnLayoutChanged`. Use `OnResolved` for diagnostics and `OnExportChanged` to observe the current export. Keep draft state, record Save and layout persistence separate.

1. Decide whether the record can remain dirty. Finish typing, composition and conflicting work, including callbacks already underway. Return the full task from handlers. If an assignment must be prevented, guard the setter or block input earlier. A binding's `:after` callback runs after assignment.
2. Keep `CanPersonalize` synchronous and free of side effects. On refusal, `OnPreviewRefused` can offer a decision. Issue a new request afterward. Toolbar entry, Reset outside preview and `PreviewAsync` all use the same permission check.
3. Bridge the server round trip on continuously editable screens. The [browser guard](../samples/Sivas.Personalization.Reference/wwwroot/documents.js) can veto `sivas-before-layout` if new edits arrive. Close detached UI, refuse entry or verify that the [optional guard](../src/Sivas.Personalization.PopupGuard/README.md) covers the actual vendor panel through dismissal. Its child reference can be unavailable during startup.
4. Check `IsPersonalizing` before competing business actions. Finish, defer or invalidate asynchronous work and recheck record identity and request version after awaits. A stale response can arrive after preview has ended. Protect external actions and navigation until release. See the [workspace callbacks](../samples/Sivas.Personalization.Reference/Components/Workspace.razor.cs) and [form lifecycle](architecture.md#form-lifecycle).

## Applying an incoming layout

**Default delivery.** Select the applicable user, screen and revision in the application. Store the latest applicable preference. Supply it to `Initial` on the next form initialization. Keep the form key stable when a preference arrives. Receiving it requires no business lock. Change `@key` when starting a new preference scope. Replacing only the edit context preserves the mounted layout. Mount the replacement record before sending a layout intended for it.

**Apply now.** Capture one snapshot before taking the application's lock. Hold readiness through presentation. With a form reference and a selected screen, the sequence on the renderer context is

```csharp
var selected = screen.Layout;
// Establish application readiness and hold it through the awaited call.
bool applied = await form.TryApplyLayoutAsync(selected);
```

A successful call confirms presentation under current permissions. Check diagnostics for rejected overrides. A busy, previewing, unmounted or replaced target can return `false`. Offer another explicit attempt if appropriate. Save and Cancel never retry the delivery. Keep newer arrivals in storage. There is no implicit preview permission check, record lock or layout Save for this path.

For a controlled declaration change use `TryUpdateStructureAsync(Action)`. Refusal at entry skips the action. If the target changes after the action, the application owns changes it has made. See [delivery implementation](../src/Sivas.Personalization.Blazor/SivasForm.Delivery.cs).

## Standalone sessions

For read-only layout consumption, supply the captured preference to `SivasScreen.Preferences` in an ordinary form. For live editing outside `SivasForm`, create one stable `PersonalizationSession(initial, canPersonalize)` per mounted scope and pass it to `SivasScreen.LayoutSession`. The predicate is optional. The host provides direct interaction and submission isolation before `TryPreviewAsync`, presents `Current`, then calls `FinishPreview(save)` and presents the result. Persist accepted changes separately. `TryApplyLayoutAsync` requires an attached screen.

For a custom guarded host, mark the locking fieldset with `data-sivas-business`. Drive its `disabled` or `inert` state through the operation. For replacement tools use the [public commands and snapshot](architecture.md#configurator-contract) and [layout DOM](architecture.md#layout-dom). Compare the [shipping consumer combinations](verification.md#architecture-consumers).

## Using Core directly

Given the current `LayoutDeclaration declaration` and a JSON string, use the same API as the renderer.

```csharp
var preferences = PersonalizationJson.Read(json);
var result = LayoutResolver.Resolve(declaration, preferences);
var options = LayoutEditor.Inspect(declaration, preferences, "customer", result);
var exported = PersonalizationJson.Write(declaration, preferences);
```

Inspect `result.Diagnostics` before deciding how to handle rejected settings. Keep the original input separately if it must survive permission or declaration changes. For edits, use [LayoutEditor](../src/Sivas.Personalization.Core/LayoutEditor.cs) and export the accepted preferences. The [v1 specification](personalization-v1.md) defines exactly what the export includes.

## Migrating an existing form

The [numbered experiments](../experiments/Mvp01/) exercise older contracts. For the original measurements and reproduction steps, see [historical records](project-state.md#historical-records).

| Previous contract | Current contract |
|---|---|
| `LayoutReadiness` and an asynchronous reservation | Finish conflicting work before requesting preview. Pass an optional, synchronous `CanPersonalize` predicate. Omitting it allows entry whenever the layout engine is available. |
| `Locked` | Read `IsPersonalizing` from entry through release. Use `IsPreviewing` for the editable layout and `IsBusy` for layout availability. |
| `RunEditorChangeAsync`, `Editors`, `EditorReadiness` and draft registration | Use ordinary events and bindings. The host tracks only business work that can conflict with the change. |
| `ReceiveAsync(layout, revision)`, `Deferred` and `LayoutName` | Store the current preference by scope and supply it through `Initial` at the next opening. Use `TryApplyLayoutAsync(layout)` only for an explicit update of an open form. |
| Standalone session with acquisition and settlement callbacks | Construct `PersonalizationSession(initial, canPersonalize)` with an optional predicate and supply it to one mounted screen. The standalone host provides preview isolation. |
| Tracked native and Radzen events, automatic calendar fallback | Use direct forwarding. Close detached panels, refuse entry or opt into [PopupGuard](../src/Sivas.Personalization.PopupGuard/README.md) for supported panels. |
