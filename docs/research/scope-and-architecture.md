# SIVAS Web personalization

**MVP 01 · Four-layer reference architecture · 21 December 2026**

The [reference application](../../README.md#run-the-reference-application) uses the [declarative form layout](sivas-web-requirements.md) and [MVP design](mvp-design.md) in one Interactive Server host. Each screen supplies its business fields and permitted layout changes. The framework applies accepted preferences to those declarations.

<a id="three-layers"></a>

## Four layers

Core and Blazor are the primary deliverables. An application can use Core alone, add Blazor for form layout and choose the configurator, popup guard and Layer 3 integrations independently. The [reference project](../../samples/Sivas.Personalization.Reference/Sivas.Personalization.Reference.csproj) composes the reusable libraries directly. Experiment hosts remain independent consumers.

| Layer or consumer | Responsibility | Boundary |
|---|---|---|
| 1. Framework-independent core | Define the JSON preference format. Resolve requests against the current declarations, defaults and constraints. | Keep UI framework types, editor instances and vendor parameters out of the format and resolver. |
| 2. Blazor framework | Register declarations, coordinate [screen-wide resolution](mvp-design.md#screen-ownership) and render each section. Own the form-local session, browser and editor guard, focus, render timing, cancellation and safe continuation. | Expose `SivasForm` and the public layout editor API independently of workflow configuration and editor vendor. |
| Optional Layer 2 workflow assistance | Present the standard dirty prompt, or invoke the configured custom resolver, and offer guarded business and departure entry points through `SivasForm`. | Uses the same foundation in the Blazor library. The application supplies the operations and chooses when to request them. |
| Optional Layer 2 configurator | Render the default toolbar, instructions, selection overlay and property panel. Handle keyboard and pointer gestures. | Reference Blazor and use the same public API as an application-supplied editor. |
| Optional Layer 2 popup guard | Follow the [business fieldset lock](#editor-readiness), protect associated external panels and release ownership on teardown. | Reference Blazor only. Keep input interpretation and operation scheduling in Layer 4. |
| 3. Optional editor integrations | Expose the editor and layout parameters, register the item and forward bindings and events through the public Layer 2 contract. | [Sivas.Personalization.Native](../../src/Sivas.Personalization.Native) requires only Blazor. [Sivas.Personalization.Radzen](../../src/Sivas.Personalization.Radzen) depends on Blazor and Radzen.Blazor. Both integrations work independently of the configurator. |
| 4. Application | Declare fields, layout options and bindings. Own [input interpretation, parsing and validation](#application-input-rules), business readiness, dirty-state decisions, business Save and Discard, navigation, record lifetime and persistence. | Supply custom decision UI and report state and operation outcomes through the form contract. Application components that implement these rules remain in Layer 4, even when shared across screens. |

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

[WEB-069](sivas-web-requirements.md#independent-adoption-and-thin-wrappers) defines three independently testable uses. A plain .NET application can edit and resolve preferences with Core alone. Blazor adds generic fields, guarded layout delivery and rendering through `SivasForm` and `SivasLayoutItem`. The optional configurator adds visual editing to those same fields. None of these requires a Layer 3 wrapper. Framework libraries must never depend on an application or experiment.

The configurator edits **layout preferences**. It reads resolved layout and capabilities, measures the [public layout DOM](#layout-dom-contract) and submits requests through the [editor contract](#public-editor-contract). It must never inspect a field's vendor type, call an adapter or decide whether business input is safe. The same saved layout can be applied without loading the configurator.

When a user selects **Personalize** while a calendar change is pending, the configurator requests entry. The adapter reports the pending change through [editor readiness](#editor-readiness). Blazor checks the form and blocks entry until safe. The application decides how to resolve unsaved edits. The configurator needs no knowledge of the calendar.

### Thin editor wrappers

[WEB-070 through WEB-073](sivas-web-requirements.md#independent-adoption-and-thin-wrappers) apply to native and vendor integrations. The [Radzen library](../../src/Sivas.Personalization.Radzen/README.md) exposes both sets of parameters in one declaration.

```razor
<SivasDatePicker TValue="DateTime?" Id="deliveryDate" Label="Delivery date"
                 @bind-Value="_draft.DeliveryDate" @bind-Value:after="DateChanged"
                 DateFormat="yyyy-MM-dd" AllowClear="true"
                 WidthPercent="50" CanMove="true" />
```

The [native library](../../src/Sivas.Personalization.Native/README.md) provides `SivasInputText` and `SivasInputDate<TValue>`. They inherit `SivasEditor`, supply its reservation to exactly one `SivasLayoutItem` and route `ValueChanged` through `Track`. Native Blazor keeps its own binding, parsing, CSS and field validation association. No Layer 3 JS or attachment coordinator is needed.

[EXP-016](experiments/EXP-016-native-adapters.md) verified identical layout IDs and constraints across native, Radzen and mixed declarations. Layer 2 generates form-prefixed input IDs. At browser attachment the first unprefixed form claims the default HTML IDs for its mounted lifetime. Additional forms receive a private prefix before input is enabled, regardless of insertion order. Removing the owner releases the claim. Existing forms keep their prefixes. For predictable external selectors, supply a unique `IdPrefix`. Layout keys stay unchanged. It reserves notice IDs, the owner's `SaveButtonId` and the optional `LayoutConfigurator.ReservedIds`. The add-on declares its own unprefixed control IDs, including controls that only render during preview. A colliding field or a key beginning with `field-` receives a numbered `field-` prefix with the original key, skipping any reserved candidate. This separates HTML IDs while preserving layout identity. A custom editor should declare its reserved control IDs. Set `SaveButtonId` on `SivasForm` or the lower-level `SivasPersonalization` owner. A direct HTML ID or a legacy override on the notice itself is application-managed and must be unique. An explicit HTML ID in `AdditionalAttributes` changes the label target and input ID only. This avoids conflating the layout key with the generated DOM ID. Editor-specific options and parsing behavior stay out of JSON.

```razor
<SivasInputDate TValue="DateTime?" Id="deliveryDate" Label="Delivery date"
                @bind-Value="_draft.DeliveryDate" @bind-Value:after="DateChanged"
                WidthPercent="50" CanMove />
```

A standard wrapper forwards typed parameters, events and templates. It registers one item and passes the complete binding task to the shared readiness mechanism. Layer 2 translates layout settings into the existing declaration model, tracks pending work and decides when a transition is safe. A screen need not construct a layout options object or a parameter dictionary. If two parameters share a name, retain both capabilities and document the mapping under WEB-073.

The underlying control may still require its own scripts. A standard wrapper adds no personalization script, input guard, lifecycle coordinator or preview workflow. Layer 2 supplies the shared browser guard. The optional configurator supplies the pointer and keyboard interactions.

A non-null individual setting overrides the matching value in a shared `Layout` preset. Omitted vendor parameters keep the underlying control's defaults. [ConnectedEditorInput](../../src/Sivas.Personalization.Blazor/ConnectedEditorInput.cs) handles the lifetime and readiness of a rendered input that needs a browser attachment. The [calendar exception](experiments/EXP-008-radzen-integration.md#web-069-through-web-074-results) supplies only vendor-specific behavior.

**Component-specific exceptions.** First reproduce the failure using the standard integration. Record the affected component and version, why the public contracts are insufficient, the smallest necessary adaptation, any API differences and the regression checks to repeat on upgrade. Keep vendor selectors, client calls and workarounds in Layer 3. A wrapper may report a veto. Only Layer 2 can grant entry.

### Application input rules

[WEB-074](sivas-web-requirements.md#application-input-rules) assigns the meaning of business input to Layer 4. The application can accept the underlying control's behavior, configure it or supply an application component with its own parser and validation messages. Reusing that component across screens does not turn it into a Layer 3 integration.

| Layer | Responsibility |
|---|---|
| 1 · Core | Parse preferences and validate layout declarations and constraints. Business field values stay outside the layout model. |
| 2 · Blazor | Observe pending work, browser-reported input errors, `EditContext` messages and application outcomes. Protect the draft and enforce clean entry without interpreting field text. |
| 3 · Integration | Forward control parameters, bindings, events and readiness signals. Preserve validation associations. Add no field-specific parser, correction, normalization or validation rule. |
| 4 · Application | Choose accepted formats and values, implement any extra checks, report unresolved input and decide whether the record can be saved. |

The [EXP-008 calendar](experiments/EXP-008-radzen-integration.md#before-adaptation) illustrates two different responsibilities. A calendar outside the locked fieldset can require a Layer 3 safeguard under WEB-073. Deciding whether `2026-1` is an acceptable date belongs to Layer 4. If the application needs the original text, its editor must check it before the underlying control normalizes it. Personalization cannot reconstruct text from a normalized value.

## Editor readiness

Each [PersonalizationSession](../../src/Sivas.Personalization.Blazor/PersonalizationSession.cs) owns one [EditorReadiness](../../src/Sivas.Personalization.Blazor/EditorReadiness.cs). `SivasScreen` cascades this instance to both declarations and rendered inputs. A composed editor inherits `Editors` from `SivasEditor`. Its input can receive the same instance as a cascading parameter. Start work synchronously on the Blazor renderer, before the first await.

Under [WEB-068](sivas-web-requirements.md#editor-integration) the screen supplies `@bind-Value:after="DateChanged"` directly. The wrapper forwards the callback through the shared contract. Layer 2 tracks the full returned task, including concurrent changes and completions from a previous draft.

Native and Radzen adapters use [SivasEditor.TrackAttributes](../../src/Sivas.Personalization.Blazor/SivasEditor.Events.cs) for `EventCallback` and boxed `EventCallback<T>` in attribute dictionaries, including DatePicker input attributes. Layer 2 recovers the generic argument once per type combination. Radzen mouse, context menu and binding callbacks use the typed path. Only the forwarding delegate is cached. The receiver, returned task and readiness state belong to the current editor. Layer 2 alone owns tracking and locking. Raw delegates and detached work cannot supply the same guarantee. See [EXP-016 audit results](experiments/EXP-016-native-adapters.md#audit-follow-up) for the forwarding contract and [EXP-017](experiments/EXP-017-trimming.md) for deployment limits. The typed and generated alternatives are isolated experiments. The native library retains its existing public API.

The generic `SivasLayoutItem` fallback keeps arbitrary content together but cannot observe tasks started inside that content. When using a plain Blazor input with an asynchronous callback, use the [form helper](../../src/Sivas.Personalization.Blazor/SivasForm.razor.cs) as shown below. Synchronous bindings need no additional code.

```razor
<InputDate @bind-Value="_draft.DeliveryDate"
           @bind-Value:after="() => _form.RunEditorChangeAsync(DateChanged)" />
```

| Operation | Integration rule |
|---|---|
| `BeginAttachment()` | Register when an input that needs asynchronous setup mounts. Keep it disabled and marked unsettled until ready. Dispose the scope after rendering a usable input or a persistent failure message and veto. Also dispose it when the input is removed. |
| `BeginChange()` | Use a `using` scope around the entire binding or vendor callback. Overlapping changes count separately. A replacement draft retires previous changes, so an old completion cannot release new work. |
| `data-sivas-business` | Mark the fieldset that actually becomes inert or disabled. A popup follows its nearest such fieldset, even when the layout wrapper is a separate element. |
| `data-sivas-unsettled` | Mark a descendant of the editor's own `[data-sivas-business]` region. Presence vetoes Save and a clean lock. An empty attribute signals a browser-only draft. Use `data-sivas-unsettled="busy"` for startup, failed connection or work that has no draft of its own. The [browser guard](../../src/Sivas.Personalization.Blazor/SivasPersonalization.razor.js) still checks actual edits independently. Remove the attribute only when safe. |

Layer 2 checks managed work before requesting the browser lock and again on its return. This closes the interval before a server callback can update the DOM or notify the edit context. `IsReady` covers managed work only. The browser check, dirty state, validation and explicit business outcomes still apply. Explicit Discard may replace an unsettled draft. Confirmation waits for that draft's inputs to finish attaching. A deferred layout retries at the next safe point. A rejected Save is never replayed automatically.

A fixed editor uses a stable, form-prefixed DOM ID for its label during the declaration's lifetime. Its layout ID stays null. See the [EXP-008 regression checks](experiments/EXP-008-radzen-integration.md#audit-regressions).

If an external popup requires a [component-specific exception](#thin-editor-wrappers), Layer 3 binds it to the actual editor instance, respects the business fieldset’s `inert` state immediately and releases it on removal. An adapter that cannot identify its popup must prevent interaction and explain the failure. Layer 4 still owns validation, record identity, business callbacks and any decision to save or discard.

The [EXP-009 prototype](experiments/EXP-009-external-popups.md#decision) demonstrated generic popup protection in the optional configurator. Consumers that omit the add-on still need protection during ordinary Save and incoming layout delivery. [EXP-012](experiments/EXP-012-business-popups.md) shows that a Layer 4 policy can follow the existing business fieldset and protect identifiable external panels. A Save callback starts after browser acquisition. Any protection that needs to cover that interval must already be attached. A check for an open popup alone cannot cover a delayed panel. The existing external calendar safeguard remains in Layer 3 for consumers without equivalent coverage.

[EXP-013](experiments/EXP-013-unified-popups.md) attaches one application guard outside the optional tools. The guard follows the existing business lock, including the lock held during preview, and keeps a dismissing panel protected until hidden. Layer 4 reports a focused nonempty search through the existing unsettled-input contract. Its choice of incoming delivery policy is separate. Neither the configurator nor the adapter has to notify this guard.

[EXP-014](experiments/EXP-014-optional-popup-guard.md) extracts the generic behavior into an independent [optional Layer 2 library](../../src/Sivas.Personalization.PopupGuard/README.md). Place one `SivasPopupGuard` around a form that needs detached-panel protection. The wrapper connects before mounting the form. It follows `data-sivas-business` locks and uses structural evidence to identify panels. There is no workflow hook or vendor callback. The application owns the choice to enable the guard, report unsettled input or request a business boundary.

### Delegating an external panel

[EXP-015](experiments/EXP-015-datepicker-delegation.md) defines a Layer 2 browser contract for editors that already protect their own popup. An editor may offer its verified panel for the duration of a form lock. The editor and optional guard share this contract without a package reference to one another. Core, foundational Blazor and the configurator have no new runtime responsibilities.

1. The editor marks its host with `data-sivas-popup-fallback`. The value is empty until the editor has verified the instance. It then identifies the exact panel ID. Unmarked trigger/panel pairs retain the EXP-014 behavior.
2. While connected, the optional owner exposes a synchronous predicate under `Symbol.for('sivas.popup.protection.v1')` on the actual `data-sivas-business` fieldset. Both the adapter and the guard use the same decision. Only a locked region with a matching trigger, target ID and role can accept a new delegated panel. The offered panel must be a direct child of the document body and free of a pre-existing inert state.
3. Before changing the panel or handling a panel event the adapter asks the nearest fieldset's predicate about that host and panel. Only an explicit true hands off protection. The guard keeps the claim during dismissal. An absent, disabled or declining provider leaves the local safeguard responsible. A runtime change is refused while the region is locked or a linked panel is open or closing.
4. Trigger restrictions, editor-local disabled or pending states and final vendor cleanup stay with the adapter under WEB-073. Normal layout and business readiness still follow the existing contract. The application continues to decide how to interpret dates and when to save, discard or defer.

Use a matching pair of libraries when combining the guards. EXP-014 predates ownership negotiation. A single wrapper can protect other linked editors on the same form while a calendar without sufficient delegation evidence retains its own protection.

The DatePicker fallback removes only an inert restriction it applied itself. An existing restriction, or a later write by the application, survives release. A guard switch with a missing browser acknowledgement leaves `StateKnown` false. Request the desired state again when safe. The [guard API](../../src/Sivas.Personalization.PopupGuard/README.md#optional-runtime-switch) describes refusal and recovery.

### Recovering a retained form

[BrowserConnection](../../src/Sivas.Personalization.Blazor/BrowserConnection.cs) pauses an interrupted browser operation. A failed module evaluation retries with a fresh URL. Retrying a later call reuses the loaded module. The form disables business input and places Retry connection outside the locked fieldset. After the circuit reconnects, Retry repeats only the interrupted call. The same lock identifier, record checks and pending presentation remain in force. A completed application Save or Discard is never invoked by Retry. A standalone screen has its own retry control.

The optional selection overlay has a separate recovery path. A failed import or connection exposes Retry and leaves Cancel available. Repeating attachment to the same overlay reuses its listeners. Keep editing restores the previous editor when available. A failed prompt Save prefers an invalid control after release. `SivasForm.HasPendingInput` reports pending browser input retained by Keep editing so an application can explain a draft before binding completes. It supplements the application's own dirty check.

The optional popup guard must attach before showing its children. Only the original mounted owner may reclaim an attachment whose reply was lost. Editor attachment and lock release also tolerate a repeated call. An expired circuit requires a new session. Applications that need durable drafts must persist them separately.

### Form transition policy

The [Layer 2 form owner](../../src/Sivas.Personalization.Blazor/SivasPersonalization.razor.cs) evaluates the same conflict rules for preview, departure, record replacement, structural updates and incoming delivery. A pending decision, active operation or unavailable browser prevents a competing request. Only preview edits and changes to the current declarations can reuse an active preview. The foundation keeps record identity, revision and lease checks in force across asynchronous calls. A continuation belongs to one request and can run once. Withdrawal retires that request and signals cancellation to a waiting resolver. Application code remains responsible for any business work it has already started.

| Application intent | Entry point | Outcome |
|---|---|---|
| Leave with a business decision | `RequestChangeAsync` | Use the configured resolution workflow for dirty input. After confirmed resolution and fresh safety checks, resume the original departure once. |
| Leave only if immediately safe | `TryChangeAsync` | Return false on dirty or unavailable editors, active preview or a refused delivery. Both departure methods settle the queue before invoking the application callback. |
| Replace a clean record on the same form | `TryRebindRecordAsync` | Keep the same mounted owner and preference scope. Refuse dirty input or preview. Retain the queue for the next eligible delivery on the new record. Never use this for unmounting. |
| Update fields on the current record | `TryUpdateStructureAsync` | Retain the mounted owner, record and preference scope. Reuse preview protection or require a clean lock. Use this for declaration changes such as adding a field. |
| Enter or change a preview | `PreviewAsync` | Acquire a clean record or resolve pending edits before entry. Retain the preview lock through presentation. |
| Supply a new layout revision | `ReceiveAsync` | Queue the newest revision. Apply only at the next safe point subject to the [readiness contract](#incoming-layout-readiness). |

A clean form with a pending attachment or editor startup failure refuses preview and departure. Preview and `RequestChangeAsync` show an unavailability notice and `TryChangeAsync` reports refusal. This retires the request without asking for a business decision. Retry once the editor is usable. A delivery veto also leaves the form mounted. A later eligible delivery can apply the layout, and leaving takes a fresh request.

Applications initiate their own navigation and record changes. The reference application uses `RequestChangeAsync` for navigation. The [continuous editing example](../../experiments/EXP-011/Components/ContinuousForm.razor.cs) uses `TryRebindRecordAsync` for Next on a retained form. Use `TryUpdateStructureAsync` for changes to declarations within the current record, including during preview.

### Choosing form workflow assistance

The [form owner](../../src/Sivas.Personalization.Blazor/SivasPersonalization.razor.cs) guards each operation, retires stale requests and verifies the rendered record before continuing. The [optional workflow](../../src/Sivas.Personalization.Blazor/SivasPersonalization.Workflow.cs) in the same library binds choices to the current request. The [notice](../../src/Sivas.Personalization.Blazor/SivasPersonalizationNotice.razor) only renders the offered choices. This keeps the same form markup and package references.

For a standard form, set `RecordKey`, `EditContext` and business state and supply `OnSave` and `OnDiscard`. Their availability enables the corresponding choices in the standard dirty prompt. Call `RecordOperation.Accept()` after the business operation succeeds. For a custom workflow, set `OnResolveDirty` and use the request's `SaveAsync` or `DiscardAsync` to execute the selected application operation under the same form guard. Return without running an operation to decline. Use the request's cancellation token to dismiss its UI when withdrawn. The application decides what validates, what constitutes business success and where to navigate.

Omit resolution callbacks to use block-only behavior. `OnSubmit`, `RunSaveAsync` and `RunDiscardAsync` support independent guarded business actions with any workflow. These actions have no implicit continuation of a previously blocked request. The façade and field declarations stay the same across modes.

### Incoming layout readiness

[EXP-010](experiments/EXP-010-layout-readiness.md) adds the optional [ILayoutReadiness](../../src/Sivas.Personalization.Blazor/ILayoutReadiness.cs) contract to `SivasForm` and `SivasPersonalization`. Without it, applications retain the existing clean-record and editor checks. With it, Layer 4 decides when its current view can safely accept a new layout. Readiness alone supplies a delivery reservation. Dirty-state decisions, business outcomes and requests to navigate still depend on the application and its chosen form workflow. Layout delivery works independently of the configurator.

1. Supply one stable policy per mounted form. Implement `TryReserve()` synchronously on the renderer. Return null while unsafe. Raise `Ready` on the renderer when the application reaches another safe point. A notification invites a retry that must pass the managed and browser checks. If only the browser vetoes delivery, another safety signal or explicit action may be needed after the browser becomes safe.
2. On success return an `IDisposable` reservation. The application must keep its safe point stable until disposal. In particular, prevent a competing transition back into editing. Use a side-effect-free refusal and avoid reentering layout delivery from `TryReserve()`.
3. Layer 2 retains the latest incoming revision. During preview even a revision identical to the entry snapshot can supersede a local change. After Save or Cancel, apply the waiting revision at the next safe point. It takes the reservation before the browser round trip and rechecks the form, record and policy before consuming the pending layout. It releases the reservation after presentation and browser unlock, or on refusal of the browser lock or teardown. A business operation or preview exit cannot independently authorize the queued layout.
4. Clean and confirmed departures share the same delivery check. If a layout is queued, acquire the same readiness reservation used for normal delivery under the existing browser lock. Settle the newest eligible delivery before the application's navigation callback captures accepted preferences. Stay leaves the delivery queued. If the policy refuses, keep the current form mounted and explain the delay. A later `Ready` can release the layout. Navigation requires a fresh request and does not repeat a confirmed business action. The application remains responsible for editors outside the form.

The [shipment example](../../experiments/EXP-010/Components/ShipmentForm.razor.cs) signals after its read-only view is presented. [EXP-011](experiments/EXP-011-continuous-editing.md) uses the same contract while the form remains editable. Layer 4 can retire the old editors at a successful business transition and keep the form inert through delivery. A screen that needs earlier delivery can offer an explicit action or observe its own interaction state. The latter approaches need a browser check that prevents new interaction until Layer 2 finishes. Treating a whole edit session as a pending input callback can prevent the very Save needed to finish the edit.

### Standalone sessions

Prefer `SivasForm` or `SivasPersonalization` with `SivasBusinessRegion` for editable screens. Both provide the business guard. The standalone `SivasConfigurator` supplies the layout view and overlay only.

A host that already owns its guard, such as [EXP-003](../../experiments/EXP-003/Components/Pages/Home.razor.cs), passes the same session to the wrapper and `SivasScreen`. The session checks readiness on both sides of the host's entry callback. The host still has to do the following work.

- Mark and lock its business fieldset, reject unsettled browser input and check `session.Editors.IsReady` before and after acquiring the business Save lock. Release any acquired lock on rejection.
- Call `session.ReplaceDraft()` when replacing the record or draft. After remounting, wait for presentation and `session.Editors.WaitForAttachmentsAsync()` before resuming the interrupted request.
- Use the optional `editorsSettled` notification to retry deferred delivery when safe. Keep all business validation and authorization in the host.

See the [WEB-067 checks](../../README.md#web-067-architecture-checks) for the four supported consumer configurations.

## Personalizer UI

**[EXP-006](experiments/EXP-006-optional-configurator.md) · [WEB-060 through WEB-062](sivas-web-requirements.md#personalizer-ui).** The configurator follows the [dependency rules](#dependency-rules). Core retains the deterministic editing and serialization rules.

- **Application.** Supply the record, declarations, authorization and business outcomes. Use `Initial` for the first layout and `ReceiveAsync` with increasing revisions for subsequent deliveries. Leave `Configurator` unset for a consumer, or supply [the default](../../src/Sivas.Personalization.Configurator/SivasConfigurator.razor) or [a replacement](../../experiments/EXP-006/Components/CompactEditor.razor).
- **Blazor.** Keep one screen owner and stable protected fieldset. The owner coordinates input, pending requests, locks, presentation, external delivery and the standard business decision prompt. It also owns acceptance, cancellation and authorized layout export. Removing the editor retires its requests. An already started business operation can still acknowledge its own result.
- **Editor.** A [LayoutConfigurator](../../src/Sivas.Personalization.Blazor/LayoutConfigurator.cs) describes action, tool and instruction fragments. Share the description, keep UI state per instance. The action fragment receives `LayoutCommands` for entry, reset and exit. Tools render beside the protected fields only during preview. The add-on owns selection state and gesture JavaScript.

### Public editor contract

[LayoutEditorView](../../src/Sivas.Personalization.Blazor/LayoutEditorView.cs) publishes a snapshot through `Current` and signals `Changed` on publication or withdrawal. Rebind the subscription when the view changes. Unsubscribe from the previous view and on disposal. A null snapshot means the targets are unavailable, including during an asynchronous declaration refresh. A new generation retires the previous selection.

Read the resolved hierarchy and ordered visible field options from the snapshot. The first read of `Fields` inspects the captured resolution once. [LayoutEditor.InspectAll](../../src/Sivas.Personalization.Core/LayoutEditor.cs) shares group membership and position calculations in that publication. Core shares destination projections for arrivals with the same insertion rank and reorder permission. If a dormant request becomes active, a reorderable arrival can reserve the offered slot. For protected arrivals, inspection checks the same sibling order that insertion must preserve. A destination that would reverse protected arrivals is disabled. A rejected selection returns to its effective value. The resolver reuses group slot buffers for editing, reset and export. Live export and Save share the serialized document until the next resolution. The configurator publishes one table of position lists and destination records per snapshot. Gesture handles reference entries by index. Issue edits against that snapshot with `ApplyAsync`. The framework rechecks freshness, preview and field permissions. A returned message explains rejection. Await `WaitForPresentationAsync` before using updated geometry. UI authors receive no mutable owner session. An application that manages its own guarded session can still use the standalone wrapper demonstrated by EXP-003.

**Command lifetime.** Each [command handle](../../src/Sivas.Personalization.Blazor/LayoutConfigurator.cs) lasts through one entry and preview. Use the latest handle supplied to the action template. Capture that handle before awaiting a user choice. A delayed Save, Reset or Cancel on an expired handle has no effect. The [owner](../../src/Sivas.Personalization.Blazor/SivasPersonalization.razor.cs) withdraws the old commands and pending write before notifying subscribers on editor removal, replacement or disposal. The input guard checks readiness again before applying a waiting layout.

**Business decisions.** An application awaiting its own dialog can use `await review.Task.WaitAsync(request.CancellationToken)`. The [checklist](../../experiments/EXP-005/Components/Pages/Checklist.razor.cs) dismisses only that dialog when its request is withdrawn. The token covers the pending choice. The application still controls a business operation already started.

**Keyboard behavior.** Supply `Instructions` for the framework to focus the preview notice, or provide a focus target directly before the editor controls as in [CompactEditor](../../experiments/EXP-006/Components/CompactEditor.razor). When presets exist, they receive entry focus. Restore focus to the entry button once the form is ready. Scope IDs with `LayoutCommands.IdPrefix` and keep any rejection message visible when the selected target disappears.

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

[Export](proposals/personalization-v1.md#exporting-orders) omits rejected orders and redundant default reservations. Record skipped requests and their reasons in diagnostics. Leave the source dataset intact when loading. A temporarily unavailable field can recover its preferences when it returns. A previously incompatible request can also become valid again. Migration and permanent cleanup are deferred until persistence enters scope.

The [earlier proposal](proposals/functional-specification.md#104-application-updates) and [EXP-001 observations](experiments/EXP-001-dataset-switching.md) provide historical context. See the [EXP-003 datasets](verification-plan.md#datasets) and [browser evidence](experiments/EXP-003-personalization-mode.md).

## Scope boundaries

- [Q-008](open-questions.md#core-contract) is settled for the MVP. Use the [existing rendering design](mvp-design.md#registration-and-rendering) and the [paired-page baseline](verification-plan.md#implementation-overhead) to assess the next iteration.
- The [original EXP-003 proposal](proposals/EXP-003-sivas-field-layout.md) describes possible ways to supply field content. The [verification plan](verification-plan.md) describes the completed comparison. Reparenting during preview may recreate disabled editors. Verify normal form behavior after exit.
- The framework targets SIVAS Web. Portability to other UI frameworks, arbitrary vendor support and retrofitting existing forms are outside this experiment. Production architecture remains undecided.

## Research history

The [draft-preserving implementation](experiments/EXP-003-blazor.md#research-baseline) records the costs of switching layouts mid-edit. The [original scope](proposals/vision-and-scope.md), [functional draft](proposals/functional-specification.md) and [roadmap](proposals/roadmap.md) preserve the earlier universal framework proposal. Its portability goals and optional vendor layer belong to that proposal. The [demo architecture](demo/architecture.md) describes the [archived implementation](../../archive/attribute-demo/README.md) used for the initial experiments.
