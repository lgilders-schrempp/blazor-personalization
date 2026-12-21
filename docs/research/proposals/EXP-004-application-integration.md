# EXP-004 · Moving personalization work out of the page

**Proposed migration · 17 December 2026 · Planning only.** A screen author should be able to add personalization by declaring fields, supplying preferences and connecting the form’s existing business operations. [WEB-051 through WEB-059](../sivas-web-requirements.md#integration-requirements) define the agreed outcome. The design below is a proposal to test against the [integration checks](../live-configurator-acceptance.md#application-integration).

Keep [EXP-003](../experiments/EXP-003-live-configurator.md#closeout) as the comparison. Use commit `f479564` to reproduce the tested page, framework and checks together. Use a separate experiment for the migrated order form and a second workflow. Preserve JSON v1, Core resolution, field declarations and all working configurator interactions. Defer both packaging the UI separately and designing a public API for other configurators.

## Where the page work went

Estimated classification of the [EXP-003 plain-to-live comparison](../experiments/EXP-003-live-configurator.md#integration-observations), using the [page](../../../experiments/EXP-003/Components/Pages/Home.razor) and [code-behind](../../../experiments/EXP-003/Components/Pages/Home.razor.cs). The last column identifies the intended owner.

| Recurring work | Added | Removed | Owner after migration |
|---|---:|---:|---|
| Session setup and state | 10 | 3 | Layer 2 creates one session per mounted screen. |
| Render timing, browser coordination and focus | 21 | 1 | Layer 2 attaches the guard and waits for presentation. |
| Enter, reset and finish preview | 20 | 0 | Layer 2 runs one transition at a time. |
| External layout delivery | 6 | 0 | Application supplies updates. Layer 2 decides when they apply. |
| Toolbar and conditional markup | 18 | 3 | Default controls render workflow state. Application places business actions. |
| Business Save, Discard and navigation coordination | 16 | 6 | Layer 2 resumes a pending layout request. Application owns business outcomes and navigation. |
| **Workflow total** | **91** | **13** | **Net +78** |

The first four rows account for 53 net lines and offer the clearest opportunity for reuse. Actual savings depend on the replacement wiring. Declarations and defaults contributed −9 net lines, bringing the earlier estimate to +69. The 48-line [browser guard](../../../experiments/EXP-003/Components/Pages/Home.razor.js) was present in both versions and invisible in the diff.

## One owner per screen

Extend [SivasConfigurator](../../../src/Sivas.Personalization.Configurator/SivasConfigurator.razor) to own an internal coordinator above the keyed form. Put the toolbar, prompt and business region under that owner so they can share a cascading reference. Keep the business region stable while editors remount. Two screens on the same page get separate owners.

- [PersonalizationSession](../../../src/Sivas.Personalization.Blazor/PersonalizationSession.cs) remains the source of accepted, preview and waiting preferences. The coordinator sequences operations and owns their lifetime.
- [SivasScreen](../../../src/Sivas.Personalization.Blazor/SivasScreen.razor.cs) continues to register fields, resolve changes and report presentation. [ConfiguratorState](../../../src/Sivas.Personalization.Configurator/ConfiguratorState.cs) continues to manage selection and gestures. Avoid mirroring any of these in page flags.
- The application identifies the record, reports unsaved changes, validation and pending work, and specifies permitted actions. Its existing Save and Discard operations return explicit outcomes. It supplies preferences and receives accepted changes if needed. Derive common state from the form where reliable. A read-only screen needs no dummy callbacks. A composite form can report aggregate readiness and save as a unit.
- Distinguish the logical record from the current editor mount. A successful discard can replace the edit context on the same record. A real record switch invalidates old work even on A → B → A. Track a generation internally and recheck ownership after each await because [Blazor components can be re-entered](https://learn.microsoft.com/en-us/aspnet/core/blazor/components/synchronization-context?view=aspnetcore-10.0).

## Browser protection

Move the guard into a Blazor library module. [Attach after render](https://learn.microsoft.com/en-us/aspnet/core/blazor/components/lifecycle?view=aspnetcore-10.0) using the business region’s element reference. Require no application script, global form selector or per-field event wiring.

1. Track edits and outstanding input separately for each root, including composition. The first edit stays dirty even after retyping the original value. Clear it only for a matching confirmed save, discard or new record. Store no draft text. Check focus only inside owned surfaces.
2. Distinguish [unparseable input](https://developer.mozilla.org/en-US/docs/Web/API/ValidityState/badInput) from a [valid empty optional number](https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/input/number). Check optional dates too. Required values and business validity remain application decisions.
3. Check and lock in one browser call before waiting for a server render. Guard input, change and submission, including the actual form target. Keep the toolbar outside the locked region. Gate business callbacks independently. Associate release with the acquiring operation so a stale reply cannot unlock a later one.
4. Use reusable editor adapters (Layer 3 for vendor controls) where [programmatic updates bypass input events](https://developer.mozilla.org/en-US/docs/Web/API/Element/input_event), a value is buffered, or a popup lives outside the region. An adapter reports pending work and secures its owned surfaces. If a known editor cannot confirm readiness or isolation, explain why entry is blocked and preserve the edits.
5. Detach handlers, release owned locks and dispose interop references on replacement or teardown. Provide [client-side DOM cleanup](https://learn.microsoft.com/en-us/aspnet/core/blazor/javascript-interoperability/?view=aspnetcore-10.0) for removal without a working circuit.

The reusable guarantee covers controls that participate in this protocol. A browser guard alone cannot infer a widget’s private state, enforce authorization or detect every programmatic business change.

## Controls and prompts

Reuse the [toolbar](../../../src/Sivas.Personalization.Configurator/SivasConfiguratorToolbar.razor), panel and overlay in the existing library. Give the default controls the coordinator through their parent. A screen can position the toolbar once without supplying session references, busy flags or handlers for individual layout actions.

| Situation | Default UI and Layer 2 | Application |
|---|---|---|
| Editing or previewing | Switch Personalize, Save layout, Cancel and Reset. Show instructions, the panel and selection only when relevant. Manage keyboard focus. | Place the controls and declare restrictions. |
| Dirty record on local entry | Show one accessible prompt. Offer permitted Save and Discard actions plus Keep editing. Show pending, rejected and waiting states. | Supply allowed actions, localized business labels where needed, validation feedback and operation results. |
| Business actions elsewhere | Protect the business region and expose whether business interaction is available for controls outside it. | Own New record, navigation confirmation, record-specific messages and conditional business UI. Recheck permissions in the action. |
| Experiment diagnostics | Keep them out of the default controls. | The experiment owns dataset shortcuts, counters, simulated delays and the JSON inspector. |

Use the same business commands for ordinary submission and the entry prompt. Let only one workflow ask for a decision at a time. Avoid a general dialog service or custom toolbar API until the second form demonstrates a need.

## Transitions and configuration updates

1. **Entry.** Check business readiness and acquire the browser lock. Recheck the record and edit revision. On dirty input retain one local request and leave editing available. Keep editing cancels that request. Busy or unsupported states explain the block without prompting for an unrelated save.
2. **Business outcome.** Save waits for settled input and runs application validation and persistence once. A failed, cancelled or stale operation cannot start preview. Preserve input and release only the matching lock. Explicit Discard may abandon invalid input without parsing it. After success, keep protection across any remount and resume the original request once if that record is still clean. The application remains responsible for ensuring a late save only affects its intended record. Route ordinary business saves through the same guard so the coordinator can acknowledge the matching edit revision.
3. **Preview.** Reset changes the preview. Layout Save accepts it and Cancel restores entry preferences. Neither calls business Save. Apply permission and declaration changes immediately and cancel invalid gestures.
4. **External input.** Deliver complete snapshots with a preference scope and revision. Ignore older revisions, duplicate deliveries and echoes of accepted changes. Retain the latest waiting snapshot per scope while unsafe. Never prompt or save business data for an external update. Retry at the next [safe point](../sivas-web-requirements.md#personalization-mode), including after Save or Cancel under [Q-014](../open-questions.md#personalization-mode). Changing preference scope invalidates old deliveries. Storage and durable conflict policy stay outside the experiment.
5. **Presentation.** Wait for the current outlet and layout revision using the existing presentation checks, including after a same-layout remount. A resolution callback alone is insufficient. Restore focus and editing only on the current mount. Invalidate pending work on disposal.

## Migration and verification

Advance only after each gate passes. Use the [integration questions](../open-questions.md#application-integration) to record remaining limits.

| Stage | Deliverable | Gate |
|---|---|---|
| 1 · Guard and session | Start the successor order form. Move the browser module, session lifetime and presentation checks behind the screen owner. Keep the existing default UI working. | WEB-051, WEB-053, WEB-055, WEB-059. Test pre-blur entry, retyping, incomplete and optional inputs, concurrent submit, delayed render, two screens and disposal. Inspect for page interop. |
| 2 · Workflow and controls | Bind the default controls internally. Move local requests, business continuations and external updates into Layer 2. Remove page lifecycle work. | WEB-052, WEB-054, WEB-056 through WEB-058. Test rejection, retry, discard, duplicate clicks, interrupted saves, A → B → A, update echoes, deferred precedence and focus. Replay the full Core and migrated native and Radzen browser scenarios. |
| 3 · Reuse and cost | Pair each personalized form with its plain equivalent. Try a checklist with a working copy whose parent saves a batch, an optional value and a buffered editor. Simulate persistence. | Verify WEB-051–059 on both forms. Confirm that returning a batch alone cannot mark it saved. Run both screens together and inspect all application helpers. Repeat the [overhead comparison](../verification-plan.md#implementation-overhead). |

Report additional nonblank wiring lines and removals separately for each form. Include screen-specific helpers even when moved to a base class. Record reusable library cost, declarations and fixtures separately. Check directly for zero application JS. The [provisional target](../live-configurator-acceptance.md#application-integration) is fewer than 20 added wiring lines per screen. Explain any residual work and which owner needs it before expanding the API.
