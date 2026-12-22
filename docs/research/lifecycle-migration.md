# Layer 2 lifecycle migration

**Historical baseline.** The current [application-owned readiness guide](application-readiness.md) supersedes this migration. Reservations, callback tracking and waiting layouts remain only in the [historical fixtures](../../experiments/Mvp01/).

[Form API](../../src/Sivas.Personalization.Blazor/SivasForm.razor.cs) · [Layout delivery](../../src/Sivas.Personalization.Blazor/SivasForm.Delivery.cs) · [Architecture](scope-and-architecture.md#form-transition-policy) · [Run the reference app](../../README.md#run-the-reference-application)

## Decision

**Layer 4 finishes active editing before permitting a runtime layout change.** A field can finish updating the bound model while the record remains unsaved. The application decides whether that is enough. Layer 2 has no implicit clean-record test.

The layout renderer keeps nested groups. Moving fields between groups can recreate inputs. [EXP-019](experiments/EXP-019-editor-identity.md#closure) preserved instances with named slots, but did not remove the need for attachment, isolation and teardown. No projection script or Shadow DOM ships with this change.

## Before and after

| Measure | MVP 01 working baseline | Migrated |
|---|---:|---:|
| Coordinated operation categories | 9 | 3 |
| Public `SivasForm` parameters, including inherited parameters | 28 | 23 |
| Required form parameters, including child content | 3 | 2 |
| Public form methods for callers, counting overloads | 13 | 5 |
| Layer 2 lifecycle and form surface, nonblank lines | 1,614 | 815 |
| Of which C# | 1,207 | 605 |
| Of which browser guard JavaScript | 262 | 94 |
| Reference screen composition and workflow | 216 | 385 |
| Combined measured shipping and reference code | 1,830 | 1,200 |

The measured Layer 2 surface shrank by 799 lines (49.5%). The reference app added 169, including 62 lines of application JavaScript. The combined reduction is 630 lines (34.4%). The three sets of field declarations did not change. One workspace shares the policy and decision UI across screens. A host that needs the sample's business guarantees must supply or reuse that behavior.

Counts use the working files immediately before migration, including the pending audit fixes. They include comments and exclude blank lines. Layer 2 covers `SivasForm*`, `SivasPersonalization*`, `SivasBusinessRegion.razor`, `PersonalizationSession`, `ILayoutReadiness`, `EditorReadiness`, `BrowserConnection`, `LayoutConfigurator` and the former `RecordOperation` and `DirtyResolution`. CSS, unrelated rendering code and other libraries are outside this comparison. The reference measure covers both Workspace files, App.razor and documents.js. Method counts exclude component infrastructure and disposal. The counts describe source size. Runtime performance needs separate measurements.

The [historical workflow fixture](../../experiments/Mvp01/) separately retains 1,271 nonblank source lines for compatibility. This increases the test code maintained in the repository. The [experiment build import](../../experiments/Directory.Build.targets) links it into earlier hosts only. Neither the published reference app nor any distributed package uses it.

## Upgrade a form

This is a breaking change for callers of the old record workflow. Update packages and browser assets together. The normal integrated form requires an `EditContext` and child content. The [declarations](../../samples/Sivas.Personalization.Reference/Components/OrderFields.razor) and JSON format stay the same.

```razor
<SivasForm @ref="_form" @key="_context" EditContext="_context"
           Initial="_layout" OnValidSubmit="SaveOrderAsync"
           LayoutReadiness="_workflow"
           Configurator="SivasConfigurator.Default"
           OnLayoutChanged="StoreLayoutAsync">
    <DataAnnotationsValidator />
    <OrderFields Order="_order" Native="_native" />
    <button type="submit">Save order</button>
</SivasForm>
```

Omit `Configurator` and `OnLayoutChanged` to consume layouts without a live editor. Omit `LayoutReadiness` if the host already ensures safe entry. Ordinary submission and validation follow Blazor. The form does not invoke submission to make a pending layout eligible.

| Former integration | Current integration |
|---|---|
| `RecordKey`, guarded departure or rebind | The application owns navigation and replacement. Key a new form when changing preference scope. Retain the latest incoming preference in the application if it must survive unmount. |
| `IsDirty`, `IsSaving`, `NavigationPending` | Check application state in an optional [ILayoutReadiness](../../experiments/Mvp01/Sivas.Personalization.Blazor/ILayoutReadiness.cs) reservation. Keep a grant valid until disposed. |
| `OnSave`, `OnDiscard`, `RecordOperation`, guarded business methods | Use normal `OnValidSubmit` and `OnInvalidSubmit`, or use `OnSubmit` to handle validation explicitly. These handlers receive the edit context. The app supplies Discard and protects its own business work. |
| `OnResolveDirty`, `DirtyResolution`, prompt labels and pending flags | Show a host decision in `Feedback` if desired. `OnPreviewRefused` reports a refused interactive layout. A decision does not resume a request. Supply `ReservedIds` for local controls whose IDs could conflict with field IDs. |
| Direct `SivasPersonalization` markup | Use `SivasForm` for the integrated coordinator. The former owner is now an abstract region host. Low-level [standalone sessions](scope-and-architecture.md#standalone-sessions) remain available for custom composition. |
| Presets, incoming revisions, dynamic fields | Use `PreviewAsync`, `ReceiveAsync` and `TryUpdateStructureAsync`. Only accepted layout Save publishes authorized JSON. |

Keep automatic tracking for supported adapter events. A host can reserve business state while a binding is still completing in the renderer. The integrated form checks technical readiness again after its browser round trip. For raw child content use `RunEditorChangeAsync` or `Editors.BeginChange()` for tasks the framework cannot observe.

## Application policy

The [reference workspace](../../samples/Sivas.Personalization.Reference/Components/Workspace.razor.cs) implements one reservation policy. The [markup](../../samples/Sivas.Personalization.Reference/Components/Workspace.razor) owns prompts and navigation. The [document script](../../samples/Sivas.Personalization.Reference/wwwroot/documents.js) tracks local edits and protects application operations. It contains no layout placement or vendor code.

- **Sales order** requires a clean record. A refusal offers Keep editing, Save or Discard. After a successful decision the user requests personalization again.
- **Receiving checklist** permits settled changes while dirty. Save or Cancel a layout and check that the record still reports unsaved changes.
- **Shipment** has no configurator. Incoming layouts wait for a clean record by default. Allow unsaved changes to apply a waiting revision after editing finishes. Leaving the screen does not require the framework to flush its queue.

A managed readiness check alone cannot see text entered during a browser round trip. A continuously editable host can cancel the bubbling `sivas-before-layout` event synchronously before the browser changes focus. The reference host uses this optional check. A host granting only from an already protected application state needs no extra script. The application is responsible for preserving or explicitly abandoning any draft it cares about.

## Transition and failure behavior

1. Reserve once on the current form. A policy refusal ends a preview or structure request. A delivery refusal keeps only the newest revision.
2. Isolate the region, recheck scope and technical activity, then apply the layout. Refuse on failed protection. A technical failure never starts a business prompt.
3. Reuse the same reservation for preview actions. Layout Save exports the current authorized snapshot once. Cancel restores the entry layout under current restrictions.
4. Wait for presentation, unlock and release the grant once. A waiting delivery acquires fresh permission. A readiness signal cannot reopen a refused preview. Replacement and disposal retire obsolete commands.

## Verification

Run the [reference screens and form contract checks](../../README.md#form-contract-checks), [architecture checks](../../README.md#web-067-architecture-checks) and [full regression procedure](mvp-01-closeout.md#reproduction). Keep direct evidence separate from compatibility coverage.

| Risk | Representative permanent checks |
|---|---|
| An unsaved or invalid record becomes a hidden veto | `dirtyWithoutPolicy`, `validationIsNotPermission`, `browserDraft-none`, `browserDraft-grant`, `browserDraft-refuse` |
| The host loses control of requests or retry | `refuseEveryPath`, `lastMomentRefusal`, `inputDuringAcquisition`, `deliveryCannotBlockExit` |
| A grant leaks or an obsolete action survives | `freshGrant-save-layout`, `freshGrant-cancel-layout`, `editorRemovalAndTeardown`, `acquireRace-mount`, `acquireRace-policy`, `releaseRecovery` |
| Active work conflicts with a move | `callbackBlocksUntilSettled`, `acquireRace-busy`, `calendarLock` |
| Business data or queued preferences cross screens | `checklistIsolation`, `shipmentDraftPolicy`, `shipmentNavigation`, `consumerCoalesces`, `dirtyNavigation` |


## Regression results

The Release solution built all 39 projects with zero warnings and errors. The Core DLL matched across all outputs. The published application contained the same six library DLLs as the packages and no experiment assembly. Both invalid typed layout fixtures failed compilation as expected. Package and dependency checks passed.

| Coverage | Passed |
|---|---:|
| Core | 83 |
| Native and Radzen component contracts | 13 |
| EXP-003 through EXP-006 | 477 |
| EXP-007, original and projected drivers | 1,246 |
| EXP-008 through EXP-016 and WEB-067 | 648 |
| [Historical integration contracts](../../checks/Reference/contracts.cjs) | 42 |
| [Current reference screens](../../checks/Reference/browser.cjs) | 21 |
| [Current form transitions](../../checks/Reference/lifecycle.cjs) | 17 |
| **Total** | **2,547** |

Passed: 2547, Failed: 0, Skipped: 0

Each scenario counts once per intended host or variant. The 21 screen cases passed in development and again on the published app. The 17 direct form checks run independently of the sample policy. Earlier hosts still exercise shared rendering, adapters and configurator code. Their record decisions and the 42 historical contracts cover the compatibility fixture. Use the current suites to assess the replacement policy.

The totals include successful reruns. Five WEB-067 browser cases failed in the Radzen-only host during the matrix run. A module load error was reproducible before rebuilding the static assets. After rebuilding, all seven cases passed unchanged. EXP-008 `acquisition` and `preLockSelection` still intercepted the old module URL. After correcting that path, all 14 popup and 10 readiness cases passed with the original assertions.

Additional evidence outside the count includes 17 historical control reproductions, all 72 [EXP-019 observations](experiments/EXP-019-editor-identity.md), the EXP-007 comparison and large-layout measurements, and EXP-011 timings. These include expected limitations and measurements. They do not establish a performance improvement.

Both [numeric publish modes](experiments/EXP-018-reflection-free-numbers.md) passed. All five [trimming variants](experiments/EXP-017-trimming.md) met their expected outcomes, including the generated variant's untracked late event. The existing IL2060 and IL2091 warnings remain. AOT was out of scope.

The reference application demonstrates in-memory decisions. Production applications still have to define persistence, recovery from business failures and the policy for unfinished edits, including any external editors they introduce.
