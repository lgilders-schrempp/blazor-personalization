# EXP-014 · Optional Layer 2 popup guard

[Proposal](../proposals/EXP-014-optional-popup-guard.md) · [Run instructions](../../../README.md#run-exp-014) · [Usage](../../../src/Sivas.Personalization.PopupGuard/README.md) · [Acceptance](../live-configurator-acceptance.md#optional-popup-guard) · [EXP-013 baseline](EXP-013-unified-popups.md)

## Result

A screen can opt into generic detached-panel protection by wrapping its form once. The same guard protected the thin calendar and filterable list during asynchronous business operations, incoming layout changes and live configuration. The [shared shipment](../../../experiments/EXP-014.Shared/GuardedOrder.razor) has no dependency on either add-on. Core, Blazor, the configurator and the Radzen library remain unchanged.

```razor
@using Sivas.Personalization.PopupGuard

<SivasPopupGuard>
    <ShipmentForm />
</SivasPopupGuard>
```

Here `ShipmentForm` is an application component containing `SivasForm`. The wrapper can also enclose `SivasForm` directly. Removing the wrapper and its reference restores the original form. The configurator remains a separate choice on the form.

**Recommendation.** Keep PopupGuard as an optional Layer 2 library for screens with independently identifiable panels. Prefer one fixed owner for the life of each form. Retain the [WEB-073 exception](EXP-008-radzen-integration.md#external-calendar-exception) for the existing Radzen calendar. Before migrating that adapter, demonstrate a single owner and equivalent protection for existing consumers, including those without this package. Avoid combining both guards on one panel.

## What moved

| Responsibility | Owner |
|---|---|
| Identify linked panels, follow the current business fieldset lock, intercept activation, request dismissal, protect closing panels and clean up | [PopupGuard](../../../src/Sivas.Personalization.PopupGuard/SivasPopupGuard.razor.js) |
| Determine and hold the lock, coordinate focus, editor readiness and layout delivery | Existing Layer 2 Blazor framework |
| Edit a layout through the public Blazor API | Optional configurator |
| Forward editor parameters and bindings | Existing EXP-009 and EXP-011 trial editors, with no additional Layer 3 JS |
| Interpret dates, decide whether an active filter is unfinished, apply business rules and optionally defer delivery | Layer 4 shipment, [search policy](../../../experiments/EXP-014.Shared/shipmentSearch.js) and [delivery policy](../../../experiments/EXP-013/Components/GuardedOrder.Delivery.cs) |

This preserves [WEB-067](../sivas-web-requirements.md#architectural-separation), [WEB-069 through WEB-073](../sivas-web-requirements.md#independent-adoption-and-thin-wrappers) and [WEB-074](../sivas-web-requirements.md#application-input-rules). The guard uses the existing `data-sivas-business` region. It does not read values or receive business callbacks. The shipment can independently expose `data-sivas-unsettled` when a nonempty filter has focus. Removing the date and filter scripts on `/generic` leaves lock protection intact. A search can then be dismissed without applying that application rule.

## Independence and lifecycle

The [Release and asset checks](../../../checks/EXP-014/dependencies.cjs) inspected direct and transitive dependencies, served assets and source ownership. The guard depends only on the Blazor project, with Core transitive. All four hosts use Radzen.Blazor for the same trial fields. None uses the shipped adapter.

| Host | Guard module | Configurator module | Purpose |
|---|---|---|---|
| A · Foundation | Absent | Absent | Existing form and business callbacks |
| B · Guard | Loaded | Absent | Business and incoming protection independently |
| C · Editor | Absent | Loaded | Configurator still works independently |
| D · Combined | Loaded | Loaded | All three workflows with one owner |
| E · Dynamic, hosted in D | Loaded | Loaded on use | Switch either add-on without remounting the form |

A and C returned HTTP 404 for the guard asset and made no browser request for it. They establish optionality. They do not provide equivalent protection for detached panels.

The [component](../../../src/Sivas.Personalization.PopupGuard/SivasPopupGuard.razor) waits for its browser connection before mounting children. This eliminates the EXP-013 busy predicate and avoids exposing operations during startup. The trade-off is an extra render and a later child reference. A retained wrapper can switch protection through `TrySetEnabledAsync` when the region is unlocked and linked panels are closed. Disabling releases protection while leaving the module loaded. The host still decides whether it is safe to operate without protection.

The initial connection-failure tests exposed an unbound Retry button. Importing the Blazor web event namespace fixed it. A separate failure during module evaluation could persist in the browser module cache. Retry now uses a fresh URL after an import failure. Independently loaded copies check the same ownership marker.

## Cost and limits

| Nonblank source lines and module size | EXP-013 | EXP-014 |
|---|---:|---:|
| Component including C# | 56 | 94 |
| Guard JS | 142 | 181 |
| Guard bytes on disk | 6,844 | 8,398 |
| Guard bytes gzip | 2,214 | 2,602 |

The additional 388 compressed bytes cover a reusable guard with dynamic registration and withdrawal. The optional Layer 4 search rule adds 23 lines and 548 compressed bytes where used. EXP-013 included the search rule in the application module. With search enabled the total increase is 936 compressed bytes. These measurements exclude the unchanged date rule, vendor code, framework, styling and screen. The benefit is less screen integration and clearer ownership. The implementation itself grew.

The trial covered Interactive Server in Chrome with Radzen.Blazor 13.6.1. It relies on unambiguous ARIA relationships and identifiable body-level panels. Unlinked overlays, shared portal containers, other vendors, render modes and browsers need separate evidence. A dynamic switch checks the current browser state. Only the application can know about work that has yet to reach the browser.

## Regression evidence

The [shared workflow suite](../../../checks/shared/popup-workflows.cjs) ran against the original EXP-013 hosts and the extracted add-on. The [EXP-014 cases](../../../checks/EXP-014/browser.cjs) include 101 shared workflows and 17 additional checks.

| Requirement | Evidence |
|---|---|
| Independent use and absence | `foundation-graph`, `guard-graph`, `editor-graph`, `combined-graph` |
| Business, layout delivery and live editing | `standalone-list-business-acquire`, `configured-date-incoming-release`, `configured-list-preview-acquire` |
| Optional application policy | `guard-generic-list`, `combined-generic-preview`, `standalone-incoming-filter`, `configured-preview-filter` |
| Safe startup and ownership | `guard-delay`, `standalone-startup`, `configured-startup`, `import-recovery`, `nested-owner` |
| Switching, closing and teardown | `detach-date-open`, `detach-list-locked`, `guard-and-editor-toggle`, `closing-panel`, `late-list`, `configured-teardown` |

### Full regression

.NET SDK 10.0.400 and Chrome 158.0.8127.91. All 66 Core checks passed without skips. All three Radzen parameter comparisons, architecture, dependency, footprint and negative compilation checks passed.

| Browser acceptance cases | Passed |
|---|---:|
| EXP-003 through EXP-006 | 475 |
| EXP-007 baseline, variants, isolation and keyboard | 616 |
| EXP-008 and WEB-067 | 42 + 7 |
| EXP-009 through EXP-012 | 35 + 18 + 54 + 69 |
| EXP-013 | 101 |
| EXP-014 | 118 |
| **Total** | **1,535** |

Count each case once per target. An early parallel run reported `ERR_NO_BUFFER_SPACE` in `configured-list-boundary`. It passed in the full corrected EXP-014 run with unchanged assertions. The 17 historical diagnostics, 18 interaction comparison rounds and 24 delivery timing observations completed separately.

The Release solution built with zero warnings and errors. All 26 assembly hashes matched the tested outputs. Local Core, Blazor, Configurator, Radzen and PopupGuard packages contained matching assemblies. The [package check](../../../checks/EXP-014/package.ps1) also verified the guard's sole package dependency, script and README. The hosts consumed project references. Installing the package into a separate consumer was outside this trial.
