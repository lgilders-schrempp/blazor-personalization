# SIVAS Web personalization

**Four-layer architecture · [Implementation and upgrade guide](application-readiness.md)**

See the [requirements](sivas-web-requirements.md#personalization-mode), [form transition policy](#form-transition-policy) and [form markup](#form-markup). The [previous migration](lifecycle-migration.md) describes the earlier reservations, automatic event tracking and deferred delivery.

<a id="three-layers"></a>

## Four layers

Core and Blazor are the primary deliverables. An application can use Core alone, add Blazor for form layout and choose the configurator, popup guard and Layer 3 integrations independently. The [reference project](../../samples/Sivas.Personalization.Reference/Sivas.Personalization.Reference.csproj) composes the reusable libraries directly. Experiment hosts remain independent consumers.

| Layer or consumer | Responsibility | Boundary |
|---|---|---|
| 1. Framework-independent core | Define and parse JSON v1, validate declarations, resolve constraints, calculate allowed edits, apply changes and serialize authorized deviations. | Keep UI framework types, rendering, editor instances, vendor parameters and business decisions out of Core. |
| 2. Blazor framework | Collect declarations, use Core for [screen-wide resolution](mvp-design.md#screen-ownership) and render sections. Own the current layout, preview state, layout commands, presentation and recovery. | Accept explicit changes. Expose read-only personalization state and check the host's permission at preview entry. No business readiness services. |
| Optional Layer 2 configurator | Supply toolbar, instructions, overlay, property panel, keyboard controls and pointer gestures. | Live editing uses the same preview isolation for default and custom tools. Layout consumption alone needs no interaction guard. |
| Optional Layer 2 popup guard | Offer a generic mechanism for an application to protect identified external panels. | Layer 4 opts in and controls its use. No implicit dependency from the renderer, tools or editors. |
| 3. Optional editor integrations | Register one item, expose a flat parameter list and forward ordinary binding, events and templates. | [Native](../../src/Sivas.Personalization.Native) requires only Blazor. [Radzen](../../src/Sivas.Personalization.Radzen) adds Radzen.Blazor. Neither owns personalization state, callback suppression or popup protection. |
| 4. Application | Declare fields, restrictions and bindings. Own [input rules](#application-input-rules), readiness, pending work, external panels, business operations, navigation, record lifetime, layout delivery timing and persistence. | Keep editing safe before and throughout each change. A shared document component implementing these decisions belongs to Layer 4. |

For example, the screen declares where an editor may move. The core resolves the requested destination. Blazor renders the editor there with its label and validation message. The Radzen integration forwards editor events and isolates any necessary vendor-specific behavior. The screen still decides whether the value is required.

### Dependency rules

[WEB-067](sivas-web-requirements.md#architectural-separation) applies across the framework. The arrows below show project dependencies. The application chooses which optional libraries to reference.

```text
Configurator (optional) ──→ Blazor ──→ Core
                              ↑
PopupGuard (optional) ────────┤
Native Blazor wrappers ───────┤
Radzen wrappers ──────────────┘
         └────────────────→ Radzen.Blazor
```

[WEB-069](sivas-web-requirements.md#independent-adoption-and-thin-wrappers) defines three independently testable uses. A plain .NET application can edit and resolve preferences with Core alone. Blazor adds generic fields, explicit layout application and rendering through `SivasForm` and `SivasLayoutItem`. The optional configurator adds visual editing to those same fields. None of these requires a Layer 3 wrapper. Framework libraries must never depend on an application or experiment.

Core owns the rules shared by every caller. [LayoutEditor](../../src/Sivas.Personalization.Core/LayoutEditor.cs) exposes available widths, destinations and positions and checks edits against the current inputs. A previous [resolution](mvp-design.md#result-reuse) can save work only when its inputs still match. Core neither manages the lifetime of a preview nor decides when a screen may change.

The configurator edits **layout preferences**. It reads resolved layout and capabilities, measures the [public layout DOM](#layout-dom-contract) and submits requests through the [editor contract](#public-editor-contract). It must never inspect a field's vendor type, call an adapter or decide whether business input is safe. The same saved layout can be applied without loading the configurator.

For example, after a calendar change the application may permit a move with an unsaved date. If a callback can still change the order, the application either withholds permission or ensures the result cannot interfere. The configurator needs no knowledge of the calendar.

### Thin editor wrappers

[WEB-070 through WEB-073](sivas-web-requirements.md#independent-adoption-and-thin-wrappers) apply to native and vendor integrations. The [Radzen library](../../src/Sivas.Personalization.Radzen/README.md) exposes both sets of parameters in one declaration.

```razor
<SivasDatePicker TValue="DateTime?" Id="deliveryDate" Label="Delivery date"
                 @bind-Value="_draft.DeliveryDate" @bind-Value:after="DateChanged"
                 DateFormat="yyyy-MM-dd" AllowClear="true"
                 WidthPercent="50" CanMove="true" />
```

The [native library](../../src/Sivas.Personalization.Native/README.md) provides `SivasInputText` and `SivasInputDate<TValue>`. Preserve the control's own binding, parsing, CSS and validation association. Swapping the editor leaves the layout key, constraints and application policy unchanged.

[EXP-016](experiments/EXP-016-native-adapters.md) verified identical layout IDs and constraints across native, Radzen and mixed declarations. Layer 2 generates form-prefixed input IDs. At browser attachment the first unprefixed form claims the default HTML IDs for its mounted lifetime. Additional forms receive a private prefix before input is enabled, regardless of insertion order. Removing the owner releases the claim. Existing forms keep their prefixes. For predictable external selectors, supply a unique `IdPrefix`. Layout keys stay unchanged. Reserve application IDs with `SivasForm.ReservedIds` and editor IDs with `LayoutConfigurator.ReservedIds`. The add-on declares its own unprefixed control IDs, including controls that only render during preview. A colliding field or a key beginning with `field-` receives a numbered `field-` prefix with the original key, skipping any reserved candidate. This separates HTML IDs while preserving layout identity. A custom editor should declare its reserved control IDs. An explicit application HTML ID must be unique. An explicit HTML ID in `AdditionalAttributes` changes the label target and input ID only. This avoids conflating the layout key with the generated DOM ID. Editor-specific options and parsing behavior stay out of JSON.

```razor
<SivasInputDate TValue="DateTime?" Id="deliveryDate" Label="Delivery date"
                @bind-Value="_draft.DeliveryDate" @bind-Value:after="DateChanged"
                WidthPercent="50" CanMove />
```

A wrapper registers one item and forwards typed parameters, events and templates. Preserve the full callback task, payload and failure behavior. A non-null individual setting overrides the matching setting in a shared `Layout` preset. Omitted component parameters retain their defaults. A screen needs no options object, attribute dictionary or additional wrapper.

The underlying control may require its own scripts. Layer 3 adds no JavaScript for personalization, readiness registration, interception of arbitrary event attributes, popup fallback or coordination of editor lifetimes. Ordinary component initialization and disposal remain local to the component.

**Component-specific exceptions.** Under WEB-073, reproduce any fidelity problem on the standard integration. Record the component version, minimal adaptation, API differences and focused upgrade regression. When names collide, retain both capabilities and document the mapping. Vendor knowledge stays local. A fidelity exception cannot introduce a business or personalization workflow.

### Application input rules

[WEB-074](sivas-web-requirements.md#application-input-rules) assigns the meaning of business input to Layer 4. The application can accept the underlying control's behavior, configure it or supply an application component with its own parser and validation messages. Reusing that component across screens does not turn it into a Layer 3 integration.

| Layer | Responsibility |
|---|---|
| 1 · Core | Parse preferences and validate layout declarations and constraints. Business field values stay outside the layout model. |
| 2 · Blazor | Render the declared content with its form context. Never inspect input or validation to decide whether to move an editor. |
| 3 · Integration | Forward control parameters, bindings and events. Preserve validation associations. Add no parser, correction, normalization or validation rule. |
| 4 · Application | Choose accepted formats and values. Decide whether to preserve drafts, require clean entry or permit a move that recreates an input. Own business success and recovery. |

The [EXP-008 calendar](experiments/EXP-008-radzen-integration.md#before-adaptation) illustrates two application decisions. The screen decides how to handle a calendar outside the form and whether `2026-1` is an acceptable date. If the application needs the original text, its editor must check it before normalization.

## Editor readiness

Layer 4 establishes a safe point **before** permitting a change. The screen may already be in a review mode with editing finished. A continuously editable screen must first prevent conflicting new work, settle any relevant input and decide what to do with work in flight. A modified record or validation error can remain. Reparenting may recreate an editor. [EXP-019](experiments/EXP-019-editor-identity.md#focused-input) also observed a change event on a retained editor. Neither editor identity nor transient input preservation is guaranteed across a move.

A check such as `if (!form.IsPersonalizing)` can prevent a new action. It cannot undo a prior binding or identify an old result that arrives after exit. For example, an order screen can invalidate outstanding lookups when it enters review or replaces the order. After each await it checks the order and request version before applying a result. It can instead wait for completion or explicitly defer valid results. A check in `@bind-Value:after` runs after assignment. When the assignment itself must be controlled, the application controls the setter or prevents editing earlier.

Layers 2 and 3 need no callback registry, task counters, editor attachment handshake, event reflection or per-field subscription to make a layout decision. Ordinary event forwarding still preserves asynchronous completion and errors.

### Delegating an external panel

A detached calendar or list is outside the protected preview region. Layer 4 closes it, refuses entry or keeps it protected throughout the change, including dismissal. It can opt into [PopupGuard](../../src/Sivas.Personalization.PopupGuard/README.md) where panel ownership is reliable. Limit the guard to the forms that need it. In the reference application only Shipment and the Radzen order wait for protection. A linked panel already under the document body can open during the lock. The guard checks visibility through unlock, requests dismissal once per observed opening and keeps the panel inert until it closes or explicitly reopens after release. Missing or unsupported associations require an application decision before entry. The configurator never discovers vendor panels. Layer 3 supplies no mandatory fallback. The [EXP-014 guard](experiments/EXP-014-optional-popup-guard.md) and [EXP-015 delegation](experiments/EXP-015-datepicker-delegation.md) document the previous implementation.

### Form transition policy

| Phase | Layer 2 | Layer 4 |
|---|---|---|
| Initial render | Resolve initial preferences against current authorized declarations. | Supply the screen, context and latest applicable preferences for that scope. |
| Request preview | Check current owner, available layout operation and optional synchronous permission on every entry route. Refuse without replay. | Finish or protect conflicting work first. Omitted permission means entry is always safe for this host. |
| Enter | Set read-only personalization state before the first asynchronous step. Isolate direct pointer and keyboard access to business controls and form submission before the first preview mutation. Abort if isolation fails. | Keep the screen safe through acquisition, including the interval before the browser applies isolation. |
| Preview | Keep tools active. Recheck command freshness, current declaration and capabilities. Reject competing layout requests. | Keep external actions, panels and async results under application control. Revoke access immediately when required. |
| Finish | Save accepts the preview. Cancel restores the entry preferences under current restrictions. Present the result, release isolation and clear state. Attempt focus restoration. Notify once with authorized JSON for an accepted layout Save. | Resume business activity when safe. Handle storage and any failed write. A local layout Save is independent of durable storage. |
| Apply outside preview | Apply an explicit layout or requested structural change once when current and available. Report completion after presentation or return a refusal. No implicit preview or deferred work. | Establish readiness before the call and maintain it through completion. Decide whether to send a newer layout later. |
| Replace or dispose | Retire old commands and late layout completions. Removing the editor cancels preview. Do not start business work or navigation. | Invalidate old decisions, business results and pending deliveries when their scope ends. |

The [ID helper](../../src/Sivas.Personalization.Blazor/SivasBusinessRegion.razor.js) allocates automatic prefixes independently of live editing. Forms with an explicit prefix skip that lookup. The [isolation module](../../src/Sivas.Personalization.Blazor/SivasPersonalization.razor.js) loads on the first permitted preview attempt. Initial rendering, explicit delivery and a synchronous veto require no isolation module. An import failure leaves normal editing available and requires a fresh request.

The form checks the mounted generation after loading the module. The browser checks the fieldset's generation before raising the final veto event or changing interaction state. Only an acquired lease installs isolation listeners and a removal observer. Releasing it leaves the ID claim intact.

The default and replacement tools share the Layer 2 preview boundary. The integrated form enforces isolation for either editor. The optional configurator supplies the interaction UI. Without live editing, the renderer needs no preview interception. Removing access to a field takes effect even during a change. Cancel never restores revoked access.

### Recovering a retained form

Failure to isolate prevents the first preview mutation. A failed presentation or release must be visible to the host. Keep commands unavailable and the active state observable until the affected operation is safely recovered or the owner is retired. Cleanup can retry presentation or release without reissuing a refused request, accepting a second Save or replaying a business callback. [BrowserConnection](../../src/Sivas.Personalization.Blazor/BrowserConnection.cs) shares one Retry prompt among the operations waiting on that interruption. Replacing a screen retires its failed read. A concurrent form release keeps Retry available until it completes or is retired. Failure to restore focus alone cannot strand the form.

### Choosing form workflow assistance

The application can refuse immediately, allow an unsaved record or offer Save, Discard and Keep editing. Any prompt, asynchronous preparation or failed business operation stays in Layer 4. Recheck the intended screen and issue a fresh request after a decision. A readiness test is synchronous and side-effect free. It never acquires an application reservation or starts a workflow.

In the [reference application](application-readiness.md#full-stack-audit), the browser isolates a modal decision from the rest of the page. A form-specific edit signal covers the time before preview isolation, including selections in the linked calendar. A separate application lock covers business operations, clean departure and **Apply now**. Only its owner can release it. Retrying cleanup cannot repeat the record operation. These choices implement the sample's policy. A host whose form is already read-only can use a simple permission check.

### Incoming layout readiness

**Default.** Layer 4 selects and stores the latest applicable external layout for each preference scope. Supply it through `Initial` when the form next mounts. Keep the form key stable when a preference arrives. A rerender, record Save or Discard, replacement of the edit context alone, preview exit or unlock cannot reload that value. A local layout Save still accepts the preview immediately. Layer 4 resolves conflicts with external changes. Authorization changes apply immediately.

**Explicit runtime change.** For a screen that needs an immediate update, Layer 4 chooses a snapshot, secures editing and calls `TryApplyLayoutAsync` once. The request does not consult the preview permission hook. If another preference arrives during acquisition or release, it remains available for the next opening. The running command neither consumes it nor schedules another attempt. The [reference implementation](application-readiness.md#applying-an-incoming-layout) uses this path only for **Apply now**.

<a id="proposed-form-markup"></a>

### Form markup

[SivasForm](../../src/Sivas.Personalization.Blazor/SivasForm.razor.cs) exposes `CanPersonalize`, `IsPersonalizing` and [TryApplyLayoutAsync](../../src/Sivas.Personalization.Blazor/SivasForm.Delivery.cs). Both examples reuse the same [order declarations](../../samples/Sivas.Personalization.Reference/Components/OrderFields.razor). The [reference workspace](../../samples/Sivas.Personalization.Reference/Components/Workspace.razor) demonstrates a continuously editable screen.

**Layout consumption only.** An ordinary `EditForm` with `SivasScreen` can render a snapshot captured at initialization. The integrated form reads `Initial` once. A consumer that only needs the default behavior can omit `@ref`.

```razor
<SivasForm @ref="_form" @key="_order.Number" EditContext="_context"
           Initial="_layout" OnValidSubmit="SaveOrderAsync">
    <DataAnnotationsValidator />
    <OrderFields Order="_order" Native="_native" />
    <button type="submit">Save order</button>
</SivasForm>
```

**With live configuration.** This screen already has an application-owned review mode. It keeps that mode in effect through preview and release.

```razor
<SivasForm @ref="_form" @key="_order.Number" EditContext="_context"
           Initial="_layout" OnValidSubmit="SaveOrderAsync"
           Configurator="SivasConfigurator.Default"
           CanPersonalize="CanPersonalize"
           OnLayoutChanged="StoreLayoutAsync">
    <DataAnnotationsValidator />
    <OrderFields Order="_order" Native="_native" />
    <button type="submit">Save order</button>
</SivasForm>

@code {
    private SivasForm? _form;
    private bool CanPersonalize() => _mode == OrderMode.Review;
}
```

The host can read `_form?.IsPersonalizing` to guard external commands. In either form, once the application has made delivery safe, `await _form.TryApplyLayoutAsync(next)` reports whether the layout was applied. A busy or obsolete request returns false and leaves no pending work. Omit the reference if neither state nor runtime delivery is needed. Omit `OnLayoutChanged` if no local layout Save needs reporting. Here the order number identifies the mounted record. Choose a stable key appropriate to the host.

### Standalone sessions

The same rules apply to a standalone session. A host composing its own live editor supplies the preview interaction boundary around its business content and uses the public layout commands. It owns application readiness and scheduling. Neither standalone nor integrated sessions apply a waiting layout on exit. See the [WEB-067 checks](../../README.md#web-067-architecture-checks) for the consumer combinations.

## Personalizer UI

**[EXP-006](experiments/EXP-006-optional-configurator.md) · [WEB-060 through WEB-062](sivas-web-requirements.md#personalizer-ui).** The configurator follows the [dependency rules](#dependency-rules). Core retains the deterministic editing and serialization rules.

- **Application.** Supply declarations, authorization and any preview restriction. Choose [layout consumption or live configuration](#form-markup) and schedule explicit updates.
- **Blazor.** Keep one screen owner. Coordinate layout requests, state, preview isolation, presentation, acceptance, cancellation and authorized layout export. Removing an editor retires its outstanding requests.
- **Editor.** A [LayoutConfigurator](../../src/Sivas.Personalization.Blazor/LayoutConfigurator.cs) describes action, tool and instruction fragments. Share the description, keep UI state per instance. The action fragment receives `LayoutCommands` for entry, reset and exit. Tools render beside the protected fields only during preview. The add-on owns selection state and gesture JavaScript.

### Public editor contract

[LayoutEditorView](../../src/Sivas.Personalization.Blazor/LayoutEditorView.cs) publishes a snapshot through `Current` and signals `Changed` on publication or withdrawal. Rebind the subscription when the view changes. Unsubscribe from the previous view and on disposal. A null snapshot means the targets are unavailable, including during an asynchronous declaration refresh. A new generation retires the previous selection.

Read the resolved hierarchy and ordered visible field options from the snapshot. The first read of `Fields` inspects the captured resolution once. [LayoutEditor.InspectAll](../../src/Sivas.Personalization.Core/LayoutEditor.cs) shares group membership and position calculations in that publication. Core limits destinations to the current section and shares projections for arrivals with the same insertion rank and reorder permission. Other sections remain prohibited drop targets. If a dormant request becomes active, a reorderable arrival can reserve the offered slot. For protected arrivals, inspection checks the same sibling order that insertion must preserve. This includes siblings with an order tied to a refused move. They cannot reserve a position in the fallback group. The panel disables an insertion that would reverse the order of fields that must fill free slots. A rejected selection returns to its effective value. The resolver reuses group slot buffers for editing, reset and export. Live export and Save share the serialized document until the next resolution. The configurator publishes one table of position lists and destination records per snapshot. Gesture handles reference entries by index. Issue edits against that snapshot with `ApplyAsync`. The framework rechecks freshness, preview and field permissions. During a pending layout Save, the same command gate makes `CanEdit` false and rejects snapshot edits, including edits from a publication callback. Explicit Cancel remains available. A returned message explains rejection. Await `WaitForPresentationAsync` before using updated geometry. UI authors receive no mutable owner session. An application that manages its own guarded session can still use the standalone wrapper demonstrated by EXP-003.

**Command lifetime.** Each [command handle](../../src/Sivas.Personalization.Blazor/LayoutConfigurator.cs) lasts through one entry and preview. Use the latest handle supplied to the action template. Capture that handle before awaiting a user choice. A delayed Save, Reset or Cancel on an expired handle has no effect. The [owner](../../src/Sivas.Personalization.Blazor/SivasPersonalization.razor.cs) withdraws the old commands and pending write before notifying subscribers on editor removal, replacement or disposal.

**Keyboard behavior.** Supply `Instructions` for the framework to focus the preview notice, or provide a focus target directly before the editor controls as in [CompactEditor](../../experiments/EXP-006/Components/CompactEditor.razor). When presets exist, they receive entry focus. Restore focus to the entry button once the form is ready. Both focus attempts are best effort. A failed focus call leaves the form available. The default editor clamps each keyboard step in order. It sends a whole-point offset from the starting width or the last crossed bound. The configurator computes the result from the current decimal limits. Buffered keys continue from the submitted width only while focus, ownership and the expected publication match. An unchanged width produces no publication. A changed width produces one. Escape retires pending steps. Scope IDs with `LayoutCommands.IdPrefix` and keep any rejection message visible when the selected target disappears.

### Layout DOM contract

A panel can use the public snapshot alone. The pointer and keyboard overlay also measures the rendered fields. [Blazor](../../src/Sivas.Personalization.Blazor/SivasBusinessRegion.razor) and the [standalone wrapper](../../src/Sivas.Personalization.Configurator/SivasConfigurator.razor) expose the same attributes. Presentation class names can change independently.

| Hook | Meaning |
|---|---|
| `[data-sivas-region]` | Local boundary. Place the overlay directly inside this region. Ignore targets whose nearest region is a different one. |
| `[data-sivas-content]` | Direct child containing the protected fields. The overlay and panel sit outside it. |
| `[data-sivas-section]` | Only groups with the same nearest section can exchange fields. |
| `[data-sivas-group]` | Group target. Use `data-group` for a named group or compare `data-unnamed-group-key` with the snapshot’s home key for a return to the original unnamed group. |
| `[data-sivas-fields]` | Direct child of a group containing its ordered field wrappers. Measure widths relative to this container. |
| `[data-sivas-item]` | Direct child of the fields container. Visible, addressable targets have `data-item`. Use `data-order` for placement and exclude hidden wrappers from hit testing. Fixed siblings may occupy slots without an ID. |

The default editor uses plain text directly inside a field's label and the group's heading as display names. An unlabeled fragment falls back to its ID. These names are local presentation data. Only the stable IDs identify fields and groups in JSON, panel values and gesture requests.

The [section outlet](../../src/Sivas.Personalization.Blazor/SectionOutlet.razor) emits these targets. Read current geometry after presentation. Permissions and allowed positions come from the snapshot. The [overlay](../../src/Sivas.Personalization.Configurator/SelectionLayer.razor.js) uses the DOM for targeting and sends requests through the same guarded API as the panel.

## Preference format

**Decision · 16 December 2026** — Store only deviations from the application defaults in the JSON dataset. The application supplies the current declarations, defaults and restrictions. The core combines them with the requested changes to produce a resolved layout for rendering.

A width preference alone leaves the field’s parent and order under application control. A later change to the default parent therefore takes effect without a dataset update. Storing a full layout would freeze unrelated defaults and require more updates when screens change.

See [WEB-007](sivas-web-requirements.md), the [agreed MVP format](proposals/personalization-v1.md) and its [JSON Schema](proposals/personalization-v1.schema.json).

### Declaration and display rules

Standalone and shared sections merge flat settings and `LayoutOptions` before applying inherited constraints. Hidden groups have no heading or selection targets. Radzen `Visible` and declaration `IsVisible` must both allow the editor to appear. Temporary hiding retains the authorized slot. Restoring visibility uses the current layout.

## Component width

**MVP decision · 16 December 2026** — Use `widthPercent` as the sole sizing property. Accept a number greater than 0 and at most 100, subject to the [v1 precision limit](proposals/personalization-v1.md#input-limits) and the field’s original bounds. Start with the application default when the preference is omitted or invalid.

Layer 4 sets a minimum suitable for the controls it renders. The reference receiving and shipment sections and the order delivery date use 40%. A date editor can wrap to the next line to keep the value and controls visible on narrow screens. The JSON language still permits smaller percentages on screens that support them.

A destination may narrow a valid width when resizing is permitted. A veto protects the declared default under the [width precedence rules](mvp-design.md#width-precedence). A field set to 50% requests half the available width of whichever container receives it. This keeps the same meaning for native Blazor and Radzen editors without requiring a shared grid or a fixed pixel size. Check how spacing and wrapping affect the rendered result in [EXP-003](verification-plan.md#datasets).

### Planned sizing

[WEB-075 and WEB-076](sivas-web-requirements.md#planned-sizing) extend form sizing independently. Existing forms use percentage or automatic sizing, natural wrapping and fine resize steps. The new options are planned.

| Owner | Responsibility |
|---|---|
| Layer 1 | Resolve the same percentage requests and inherited bounds under WEB-003. The only persisted width property remains `widthPercent`. |
| Layer 2 configurator | Propose legal snap points within the current group. Convert a selected point to a deterministic v1 percentage once, show the value that will be applied and use the normal width edit. Preserve precise entry and cancellation. |
| Layer 2 renderer | Observe available container space and apply the chosen presentation. Stacking can put one item on each row while respecting its width limits. Reflow preserves DOM order and editor identity. No layout request, record operation or preference write is needed. |
| Layer 3 | Keep the ordinary editor and binding contract. No grid-specific adapter behavior is needed. |
| Layer 4 | Choose whether to use the grid, its divisions, and the responsive breakpoint. Supply suitable control limits. |

For example, the receiving form has a 40% minimum. On a 12-column guide, four columns fall below that minimum. A user can still enter 40% exactly. A saved 40% stays 40% when the guide or available space changes. While stacked, the editor must distinguish the saved percentage from the rendered size.

## Preference compatibility

**Decision · 16 December 2026** — Validate each requested change against the current screen. Apply independent valid changes even when others fail. A position requested as part of a move depends on that destination being allowed.

- **Identity.** Keep a component’s ID for the lifetime of the same logical field. Never reuse retired IDs.
- **Format.** Version the JSON format independently of component identities. Use application defaults when the document is unreadable or its version is unsupported.
- **Capabilities.** Check the current declaration and constraints. The MVP needs no per-component version numbers.

| Change to the screen | Agreed behavior |
|---|---|
| A field is new or a default changes | Apply current defaults wherever the dataset makes no request. |
| A caption or editor implementation changes | Keep the stable field ID if the field still represents the same thing. Apply preferences that the current declaration permits. |
| A field is removed or unauthorized | Skip its entry. Never create or reveal it. For [temporary hiding](mvp-design.md#temporary-hiding), retain the declared, authorized field’s layout slot. The application supplies current values when it returns. |
| A different field replaces the original | Give it a new ID. Never reuse a retired ID or infer a match from a label or position. |
| An input width is invalid under the original declaration | Use the current default width and retain any independent valid change. Apply destination constraints separately for permitted moves. |
| A destination disappears or becomes forbidden | Keep the default placement, ignore ordering tied to that destination and retain any valid width. |
| A container has fewer slots than requested | Keep a permitted move, report the invalid position and use the [placement fallback](proposals/personalization-v1.md#resolving-placement). |

[Export](proposals/personalization-v1.md#exporting-orders) uses the resolver’s [width decision](proposals/personalization-v1.md#exporting-widths) and omits rejected orders and redundant default reservations. Record skipped requests and their reasons in diagnostics. Leave the source dataset intact when loading. A temporarily unavailable field can recover its preferences when it returns. A previously incompatible request can also become valid again. Migration and permanent cleanup are deferred until persistence enters scope.

The [earlier proposal](proposals/functional-specification.md#104-application-updates) and [EXP-001 observations](experiments/EXP-001-dataset-switching.md) provide historical context. See the [EXP-003 datasets](verification-plan.md#datasets) and [browser evidence](experiments/EXP-003-personalization-mode.md).

## Scope boundaries

- [Q-008](open-questions.md#core-contract) is settled for the MVP. Use the [existing rendering design](mvp-design.md#registration-and-rendering) and the [paired-page baseline](verification-plan.md#implementation-overhead) to assess the next iteration.
- The [original EXP-003 proposal](proposals/EXP-003-sivas-field-layout.md) describes possible ways to supply field content. The [verification plan](verification-plan.md) describes the completed comparison. Reparenting during preview may recreate disabled editors. Verify normal form behavior after exit.
- The framework targets SIVAS Web. Portability to other UI frameworks, arbitrary vendor support and retrofitting existing forms are outside this experiment. Production architecture remains undecided.

## Research history

The [draft-preserving implementation](experiments/EXP-003-blazor.md#research-baseline) records the costs of switching layouts mid-edit. The [original scope](proposals/vision-and-scope.md), [functional draft](proposals/functional-specification.md) and [roadmap](proposals/roadmap.md) preserve the earlier universal framework proposal. Its portability goals and optional vendor layer belong to that proposal. The [demo architecture](demo/architecture.md) describes the [archived implementation](../../archive/attribute-demo/README.md) used for the initial experiments.
