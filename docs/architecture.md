# Architecture

MVP 01 personalizes a declared Blazor form by resizing or reordering fields and by moving them between groups in the same section. This document describes the frozen design. See [requirements](requirements.md) for committed behavior and planned capabilities, [integration](integration.md) for host and component usage, and [project state](project-state.md) for open review findings.

## Four layers

| Owner | Responsibility |
| --- | --- |
| 1 · Core | Parse JSON v1, validate declarations, resolve layouts, inspect edit capabilities, apply edits and export authorized deviations. Its inputs describe layout, independent of UI frameworks and business values. |
| 2 · Blazor | Collect declarations and render the resolved layout. Coordinate accepted and preview preferences, layout commands, direct interaction isolation, presentation and recovery. The optional configurator supplies the editing UI. The optional popup guard protects external panels at the application's request. |
| 3 · Editor adapters | Register one layout item per editor and preserve the underlying control's API, binding, validation association, callbacks and templates. Keep vendor-specific adaptations local. |
| 4 · Application | Declare content and authorization. Own input meaning, validation, draft and record lifetime, business operations, async results, external UI, navigation, preference selection, delivery timing and persistence. A shared document component that implements these policies remains in Layer 4. |

Core and Blazor are the primary deliverables. Core has no UI dependencies. Blazor depends on Core. The configurator, popup guard and Native adapter packages depend on Blazor and can each be adopted independently. The Radzen adapter also depends on Radzen.Blazor. Framework libraries have no dependency on applications or experiments. The base renderer supports generic fields and explicit layout application without adapters. The same layout can be consumed with or without the configurator.

## Core resolution

`LayoutResolver.Resolve` takes an immutable `LayoutDeclaration` and `Personalization`. A flat declaration records sections, groups and items in declaration order, with stable IDs, parent references, defaults, constraints and eligibility. Preferences supply deviations from those defaults. The output is a `ResolutionResult` containing the ordered `ResolvedLayout` and diagnostics with codes, severity, applicable IDs and properties, and messages. Items carry an effective percentage or automatic width and a one-based order in their resolved group. The resolver is deterministic and stateless. Render fragments, live controls and callbacks stay in Blazor.

A developer supplies a valid declaration. Duplicate IDs or contradictory bounds are declaration errors. Core applies usable preferences independently and diagnoses rejected requests. The [JSON v1 specification](personalization-v1.md) defines inheritance, move and width precedence, placement, reset and export. An item keeps its source constraints after a move and takes on destination constraints as well. A percentage is relative to the field's current container, so it remains meaningful across editor vendors. For automatic widths, the resolver carries effective bounds and the renderer constrains the intrinsic size within them. The application sets bounds appropriate for its content. MVP 01 uses natural wrapping.

`LayoutEditor` is the authoritative source of allowed widths, destinations and positions. `Inspect`, `InspectAll` and `Apply` can reuse the original full `ResolutionResult` only for the same immutable declaration and preference instances. Changed inputs, manually built results, section results and record copies are resolved again, including on no-ops and refusals. The resolver uses private identity tokens that preserve public data, value equality and JSON and avoid retaining the original inputs. Blazor separately retires commands for obsolete views.

## Registration and rendering

The fixed hierarchy is **section → group → item**. `SivasSection` contributes registrations and presents its section result. `SivasGroup` supplies a placement container and inherited restrictions. `SivasLayoutItem` registers one unit of content, keeping its editor, label, help and validation together. Adapters compose the same item. A stable item `Id` opts it into personalization. An anonymous item reserves a fixed slot and has a private identity. Named groups are potential destinations, with a special return path for an item's original unnamed group. Sections and groups keep their declared structure. Moves stay within a section.

Blazor collects metadata and render fragments before mounting editor content. Each standalone section has an implicit screen, while sections in a `SivasScreen` share one coordinator. It combines new section batches with unchanged registrations and validates one screen-wide index of explicit IDs before publication. One resolution produces the whole layout. An unknown or unauthorized ID gives one generic screen diagnostic without disclosing whether a field exists. A cross-section destination produces a rejected-move diagnostic on the source item. The screen host receives the complete result and handles screen-level diagnostics once. Each attached section receives its own layout and local diagnostics once per completed resolution.

| Trigger | Layout work |
| --- | --- |
| Initial registration or changed membership, constraints or eligibility | Rebuild declarations once per batch and resolve them. |
| Changed preview, reset, Cancel or explicit layout delivery | Reuse the declaration and its order cache. Resolve if the effective preference input changes. |
| Enter preview, accept an already presented preview or refuse a competing update | Keep the current resolution. |
| Ordinary value, validation or parent rerender with unchanged layout inputs | Render ordinary updates as needed and keep the current layout. |

The nested renderer emits each visible editor once, in resolved order, so visual, DOM and keyboard order coincide. Keys are local to the group. Reparenting can recreate an editor, and even a retained editor can emit a change event. The comparison with named slots preserved geometry and instances but still required the lifecycle safeguards and introduced Shadow DOM, JavaScript and a second layout mechanism. Component identity, transient text, parsing errors, selection and caret state across moves therefore belong in the application's readiness decision.

## Preference compatibility

Store deviations so that unchanged properties follow the current declaration. For example, a width-only preference continues to apply if the default parent changes. Keep IDs stable for the same logical fields across caption or control changes and assign a new ID when a different field takes its place. Keep JSON format versions independent of component identities. Version 1 uses the current declaration for capability checks without per-component versions. Unreadable documents and unsupported versions use defaults with diagnostics.

An authorized field that is temporarily hidden keeps its resolved slot. A hidden group has no heading or visible targets. A Radzen editor appears only when its `Visible` parameter and the declaration's `IsVisible` both permit it. When shown again, an editor renders once in its resolved position with current bindings and validation. Removal and revocation take effect independently of preference changes and during a preview. Preview, reset and Cancel all respect current authorization. A preference cannot create a field or carry values to another record.

Retain source preferences when loading so temporarily unavailable fields or incompatible requests can become valid again. A rejected destination leaves the field at home and invalidates order tied to the move while preserving any valid independent width. A rejected order alone leaves a permitted move in effect. Export follows [JSON v1](personalization-v1.md) and persists only authorized deviations. Application updates can replay the existing document against new declarations. Permanent cleanup and migration as part of durable storage remain open.

## Form lifecycle

`SivasForm` owns one mounted layout scope. `Initial` seeds the scope once, with `Defaults` as the fallback. `IsPersonalizing` covers entry through release. `IsPreviewing` describes the preview itself and `IsBusy` marks transitions or unavailable layout operations. A standalone host can provide a stable `PersonalizationSession` for one mounted screen and supply its own isolation before using the public commands. In either host, the application decides when the operation is safe.

| Phase | Contract |
| --- | --- |
| Prepare | Layer 4 settles active input and waits for, defers or invalidates incompatible work. It may permit unsaved data or validation errors. It may prompt for a business decision and issue a fresh request afterward. |
| Request | The integrated form checks the current owner, availability and optional synchronous `CanPersonalize` predicate on entry, including toolbar, Reset from outside preview and programmatic entry. The predicate is side-effect free. Omitting it leaves permission to the host. A synchronous or browser veto can notify `OnPreviewRefused`. Refused requests expire. |
| Acquire | Mark the form as personalizing before the first await. Recheck the mounted generation after loading the preview module and in the browser before dispatching the cancellable `sivas-before-layout` event. Acquire the browser lease and protect direct interaction and submission before changing the layout. Layer 4 keeps the form safe during the round trip. |
| Preview | Keep editing tools active beside the isolated fields. Commands recheck freshness and current capabilities. Refuse competing layout operations. Layer 4 controls external actions, panels and async results throughout. |
| Finish | Layout Save accepts the preview locally and invokes `OnLayoutChanged` once with exported JSON when subscribed. Cancel reapplies the entry preferences under current restrictions. Layer 2 presents the result, releases isolation and attempts to restore focus. Layer 4 handles preference storage and resumes business work when safe. |
| Replace or dispose | Retire old commands and late completions. Removing the editor cancels its preview. Layer 4 invalidates stale decisions, business callbacks and deliveries for the old scope. |

During preview the application still owns validation, parsing, draft handling and record acceptance. A clean record can be a host policy. `IsPersonalizing` can guard new actions. In-flight work needs its own record and request checks after awaits because it can finish after preview exits. A binding `:after` callback runs after assignment. Guard the setter or prevent the earlier edit when assignment itself would be unsafe. Ordinary callback forwarding preserves the full task and failure behavior.

**Incoming preferences.** Layer 4 stores the latest applicable preference per scope and supplies it to `Initial` at the next form initialization. Keep the form key stable when preferences arrive. Rerenders, record Save or Discard, replacing the edit context alone, preview exit and unlock leave the mounted preference in place. Local layout Save applies immediately. Authorization changes apply immediately. Layer 4 resolves conflicts with incoming preferences.

**Explicit changes.** Layer 4 captures one snapshot, establishes readiness and keeps it through `TryApplyLayoutAsync`. Use `TryUpdateStructureAsync` to run a controlled declaration change. A successful call confirms presentation on the current form, with individual overrides subject to Core diagnostics. A busy, previewing, unmounted or replaced target can refuse the operation. Refused structural entry skips the action. The host owns work it already performed if the target changes mid-operation. These operations bypass preview permission and issue no layout Save. They have no deferred replay. A newer preference stays available for the next initialization or a separate explicit request.

**Recovery.** Automatic ID allocation has an independent browser lifetime. Preview isolation loads on the first permitted attempt, and an import failure leaves normal editing available for a fresh attempt. Only an acquired lease installs isolation listeners and removal observation. Failed presentation or release remains visible to the host, with commands unavailable until safe recovery or retirement. Retrying cleanup can finish presentation or release without reissuing a refused request or duplicating a callback. The browser connection shares Retry among pending operations. Replacing a screen retires its failed read while a concurrent release can still need Retry. Focus restoration is best effort.

## Detached panels

A detached popup sits outside `SivasForm`'s protected business region. Layer 4 can close it, refuse the operation or protect it through dismissal with the independently optional [popup guard](../src/Sivas.Personalization.PopupGuard/README.md). The guard uses the descendant business region's `inert` or `disabled` state and scopes protection to its wrapper. It requires an unambiguous `aria-haspopup` and single `aria-controls` target with the matching role and a supported body-level ownership relationship. Missing or unsupported associations require an application decision before relying on protection.

A recognized panel stays inert through the lock and dismissal, including if it becomes visible while locked or just before unlock. The guard checks visibility through unlock, requests Escape once per observed visible opening and preserves application-owned inert state. It releases when the panel hides, detaches or explicitly reopens after release. The application needs a popup that completes dismissal or signals a new expansion. The integration contract includes optional runtime enablement. The configurator and adapters have no popup discovery, fallback or business policy.

## Editor adapters

Each wrapper combines declaration settings and the native or vendor control API in one flat parameter list. A supplied non-null setting takes precedence over its matching `LayoutOptions` preset, then inherited constraints apply. Omitted editor parameters retain control defaults as the design contract. Forward bindings, CSS, templates, typed events, validation associations and callback completion and failures. Parsing, normalization and business validation policy belong to the application, which can accept the control behavior, configure it or supply an application-specific editor. Layer 3 adds no personalization scripts, arbitrary event interception, task registry or lifetime coordination. Underlying controls may have their own script dependencies.

Replacing a control with another adapter for the same logical field preserves its stable layout ID, constraints and compatible preferences. Control-specific options and parsing stay out of JSON. A fidelity exception needs a reproducible case on the standard wrapper, the component version, a minimal documented adaptation and a focused upgrade check. Preserve both features when parameter names collide and document the mapping.

HTML IDs and layout IDs serve different purposes. At browser attachment, the first unprefixed form claims the unprefixed IDs for its mounted lifetime. Additional forms receive private prefixes before input is enabled and keep them when the owner leaves. Supply a unique `IdPrefix` for predictable selectors. `SivasForm.ReservedIds` and `LayoutConfigurator.ReservedIds` reserve application and tool IDs. A field key that collides or starts with `field-` receives a numbered `field-` prefix in its DOM ID, skipping reserved candidates. An explicit HTML ID in `AdditionalAttributes` changes the input ID and label target and must be unique. JSON continues to use the stable layout key.

## Configurator contract

`LayoutConfigurator` describes actions, tools and instructions as render fragments. Share the description and keep UI state per instance. The action fragment receives `LayoutCommands`. Each handle lasts through one entry and preview, and expires at exit, replacement or disposal. Capture the handle before awaiting a user choice so a delayed Save, Reset or Cancel cannot affect a different preview. Removal withdraws the commands and pending write before notifying subscribers. The tool fragments sit beside the protected fields. The default configurator owns selection, the property panel, keyboard controls and pointer gestures. Any replacement uses the same preview isolation and edit API.

`LayoutEditorView.Current` publishes a snapshot, and `Changed` signals publication or withdrawal. Rebind and unsubscribe when the view changes or the tool is disposed. A null snapshot means targets are unavailable, including during an asynchronous declaration refresh. Retire selection for a new generation. `Fields` lazily inspects the captured resolution once per publication and lists the ordered visible fields. `InspectAll` shares group and insertion calculations. The default configurator publishes position lists and destination records once for the snapshot and references them by index in gestures. Save and live export share the serialized document until the resolution changes.

Read capabilities from the snapshot. Inspection includes dormant order requests that can reactivate after insertion, accounts for order tied to refused moves, and prevents insertion that would reverse the prescribed order of protected siblings. Submit edits using `LayoutSnapshot.ApplyAsync` on the current snapshot. Blazor rechecks freshness, preview state and field permissions. The same command gate makes `CanEdit` false during pending layout Save, including for edits from publication callbacks. Cancel stays available. A rejected edit reports a message and the editor shows the effective value. Await `WaitForPresentationAsync` before reading updated geometry. Integrated tools receive no mutable session.

Supply `Instructions` or a focus target before the editor controls. Presets receive entry focus when present. The form attempts to restore entry focus after release. Use `LayoutCommands.IdPrefix` for tool IDs and keep rejection messages visible even if a target disappears. The default keyboard resizer clamps each step using the current decimal bounds and retains fractional precision. Buffered steps continue only while focus, ownership and the expected publication match. Escape retires pending steps. An unchanged width needs no publication.

## Layout DOM

A property panel can use the snapshot alone. The pointer and keyboard overlay also measures the layout. The integrated business region and standalone configurator wrapper expose the same attributes. Presentation class names can evolve independently.

| Hook | Contract |
| --- | --- |
| `[data-sivas-region]` | Local boundary. Place the overlay directly inside it and scope targets by their nearest region. |
| `[data-sivas-content]` | Direct child containing the protected fields. Place the overlay and panel outside it. |
| `[data-sivas-section]` | Compare the nearest section of source and destination for a move. |
| `[data-sivas-group]` | Use `data-group` for a named target. Match `data-unnamed-group-key` to `LayoutSnapshot.HomeGroupKey` for return to the original unnamed group. |
| `[data-sivas-fields]` | Direct child of the group containing its ordered field wrappers. Measure widths within this container. |
| `[data-sivas-item]` | Direct child of the fields container. Visible, addressable targets have `data-item`. Use `data-order` for placement and exclude hidden wrappers from hit testing. Fixed siblings may occupy slots without an ID. |

Field labels and group headings supply display names. An unlabeled fragment falls back to its ID. Only stable IDs identify fields and groups in JSON and edit requests. Geometry guides targeting after presentation. Permissions and allowed positions come from the snapshot.
