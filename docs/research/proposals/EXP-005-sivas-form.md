# EXP-005 · Simplify Layer 2 with SivasForm

**Implementation plan · 17 December 2026 · [Results and limits](../experiments/EXP-005-sivas-form.md).** A screen author should be able to declare a personalizable business form once and use its existing business workflow. This iteration extends FEAT-007. The [requirements](../sivas-web-requirements.md#sivasform-and-dirty-state) and [acceptance criteria](../live-configurator-acceptance.md#sivasform-and-dirty-state) define the outcome. The screen API below is the agreed target. Internal design and build order remain subject to the stage checks.

The [EXP-004 review](../experiments/EXP-004-application-integration.md#integration-cost) found repeated setup on both forms. Test whether one form removes that work while retaining [the audit safeguards](../experiments/EXP-004-application-integration.md#audit-regressions). The two uncertainties are [recurring cost and safe confirmation outside a standard prompt](../open-questions.md#application-integration).

## Target screen API

```razor
<SivasForm RecordKey="@Order.Id"
           EditContext="@Context"
           IsDirty="@HasChanges"
           IsSaving="@IsSaving"
           OnSave="SaveAsync"
           OnDiscard="Discard"
           Initial="@Preferences"
           OnLayoutChanged="SavePreferencesAsync">
    <SivasSection Id="order">
        <SivasGroup Id="details" Title="Order details">
            <SivasTextBox Id="customer" Label="Customer"
                          @bind-Value="Order.Customer"
                          Layout="@(new LayoutOptions(100, CanMove: true))" />
            <SivasTextBox Id="reference" Label="Reference"
                          @bind-Value="Order.Reference"
                          Layout="@(new LayoutOptions(50, CanMove: true))" />
        </SivasGroup>
        <SivasGroup Id="shipping" Title="Shipping">
            <SivasTextBox Id="carrier" Label="Carrier"
                          @bind-Value="Order.Carrier"
                          Layout="@(new LayoutOptions(50, CanMove: true))" />
        </SivasGroup>
    </SivasSection>
</SivasForm>
```

The example assumes an application order, edit context, readiness queries, business operations and preference store. `Initial` supplies the starting preferences. `OnLayoutChanged` receives the accepted document once on layout Save. Preview, Cancel and replaying a received document never write it back. The application decides where to store it.

Aim for one form declaration, optional layout settings and zero screen-specific coordination code or scripts. Keep the existing binding, validation, declaration and JSON v1 semantics. Allow application content such as a validator, navigation action or submit button without introducing another HTML form. Shorthand editor parameters and deriving IDs from bindings are future Layer 3 candidates.

| Entry configuration | Proposed behavior |
|---|---|
| Standard, as above | Present available business actions and Keep editing. Route the choice through the same operation as ordinary form actions. |
| Custom | Replace the two prompt callbacks with `OnResolveDirty="ResolveDirtyAsync"`. Let the application show its existing dialog, coordinate a batch or decline the request. |
| Block only | Omit resolution callbacks. The application can still save or discard from its own controls. A blocked request ends immediately. |

Use one decision per request. If a custom resolver is present, it alone handles dirty entry. Ordinary business actions remain available through the form. Otherwise show only supported standard actions. With neither, block. Exercise mixed and partial callback configurations before settling this convention.

## Composition and ownership

Keep the [Blazor library](../../../src/Sivas.Personalization.Blazor/) and its lower-level components usable by EXP-004. Compose them behind `SivasForm` in the same interactive subtree.

```text
SivasForm
└── SivasPersonalization · one screen owner
    ├── Actions and notice · toolbar, status and standard prompt
    └── SivasBusinessRegion · configurator around the protected region
        ├── Selection layer and property panel · outside the business lock
        └── EditForm · keyed to the current edit context
            └── SivasScreen · application sections, groups and fields
```

- **Form.** Forward the edit context once. Connect submit, validation, session and controls internally. Keep the owner above form replacements. Preserve labels, ARIA references and focus on paired screens. Reuse scoped browser IDs without prefixing saved layout keys.
- **Coordinator.** Extend the [existing owner](../../../src/Sivas.Personalization.Blazor/SivasPersonalization.razor.cs) and its browser guard. Keep one pending request and one protected transition. Both the standard prompt and custom resolver feed that transition.
- **Application.** Keep order navigation, authorization, validation, persistence and batch acceptance in the screen. The default UI can present a business decision. It cannot infer whether a record was saved.

## Resolution and safety

1. Try normal clean entry. Check the record, edit context and browser. If the owner is starting, saving, navigating or already resolving, prevent competing work. Only a user entry request with pending edits selects a workflow.
2. Scope each decision to its request, mounted screen, record generation and edit revision. A custom decision can await application UI. Recheck identity before invoking a business operation. A closed or superseded decision loses authority.
3. Reuse the guarded Save and Discard path and [explicit acknowledgement](../../../src/Sivas.Personalization.Blazor/RecordOperation.cs). Prototype a request context with guarded Save and Discard methods that accept the application’s operation. Expose that same path to ordinary submit and discard controls without starting preview or requiring a dirty-state resolver. A partial number blocks Save. Only an explicit Discard can abandon it.
4. After confirmation and rendering, verify the record and revision again. Clear only the matching input marker. Recheck business and browser readiness before resuming the exact request once. A same-record restore may rebuild the edit context. A replacement record invalidates the request, even if its key later returns.
5. On rejection, cancellation, failure or disposal, retire the decision and release only its own lock. Preserve newer edits. Keep the latest external layout waiting until the ordinary safe point. Delivery never initiates a business decision.

## Implementation sequence

Proceed in order. Record the change, checks, result and remaining gap at each stage. Resolve a failed gate before moving on.

| Stage | Deliverable | Gate |
|---|---|---|
| 0 · Establish the comparison | Preserve the EXP-004 project and checks. Start a dedicated EXP-005 host from the audited forms at `cc34736`, reusing fixtures. Record the starting diff and existing evidence. Keep the baseline and integration changes separately reviewable. | Identify the plain and audited page pairs. Confirm the new host reproduces native and Radzen order editing, checklist submission and paired-screen isolation before changing integration. |
| 1 · One guarded decision path | Separate resolution from prompt rendering in the owner. Exercise confirmed, declined, missing and stale outcomes with a small fixture. | WEB-055 through WEB-057 and WEB-066. Test clean entry, duplicate actions, invalid numbers, late results, same-record restoration, replacement and disposal. Preserve the existing standard workflow. |
| 2 · Compose the standard form | Build `SivasForm` from the existing components. Move the order to it. Remove redundant owner, form, session and control wiring. | WEB-062 and WEB-063. Exercise Save, Discard and Keep editing. Verify ordinary submission, validation, navigation, focus, Reset, layout Save and Cancel with native and Radzen editors. |
| 3 · Reuse on the checklist | Migrate the checklist with the standard workflow first for a like-for-like comparison. Then use its parent decision to exercise `OnResolveDirty`. | WEB-064 and WEB-066. Verify paused, staged, rejected and confirmed batches, cancellation, newer edits and a callback returning without confirmation. Count resolver calls and preview entries. |
| 4 · Independent resolution | Exercise both forms with resolution callbacks omitted. Complete ordinary Save and Discard from application controls. Run different workflows side by side. | WEB-065 and WEB-066. Prove blocking, independent confirmation and fresh entry. Check shortcuts, delayed updates, lock isolation, labels, remounts and stale completions across workflows. |
| 5 · Evaluate | Run the [integration and configurator checks](../live-configurator-acceptance.md#application-integration). Measure both forms after functional verification. Record results against each requirement and revisit [Q-025 and Q-026](../open-questions.md#application-integration). | Map the [141 EXP-004 cases](../experiments/EXP-004-application-integration.md#audit-regressions), including the [11 audit regressions](../../../checks/EXP-004/audit.cjs), to the migrated forms. Run the new workflow matrix. Verify the Release build and Core checks. Report failures and untested cases separately before evaluating cost. |

## Measure integration cost

- Use the [same counting rule](../verification-plan.md#implementation-overhead) for the order and checklist separately. Compare against plain `995e4b1` for total overhead and audited `cc34736` for the reduction. Match the corresponding page files across project directories. Recount the audited forms first. The published 35 and 20 additions describe `ea4fd1d`.
- Compare standard workflows first. Report custom and block-only differences separately. Count additional nonblank lines of recurring wiring, including callbacks, configuration, per-screen helpers and any extra coordination needed for independent confirmation. Report removals separately. Identify declarations, repeated ID expressions, fixtures, business logic and one-time setup separately.
- Charge the built-in configurator to reusable Layer 2 work. Check for application JavaScript, interop, lifecycle code and duplicated state. Moving a handler to a page-specific helper still counts.
- Retain the provisional target of fewer than 20 recurring additions per form. Review any excess by responsibility. Functional acceptance depends on the workflow checks. Defer performance comparisons until correctness is established.

Keep Core, JSON v1 and the current Radzen comparison in scope for regression checks only. Further vendor integrations, layout features, replacement UI APIs and separate packaging remain deferred.
