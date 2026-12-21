# EXP-012 · External popups during business operations

**18 December 2026** · [Plan](../proposals/EXP-012-business-popups.md) · [Run instructions](../../../README.md#run-exp-012) · [Acceptance](../live-configurator-acceptance.md#business-operations-with-external-popups) · [Q-022](../open-questions.md#application-integration)

## Decision

**Use C for a Layer 4 application that needs to keep its editors mounted.** The same application module protected the DatePicker and filterable DropDown through Save and Discard. The host needed no configurator, Radzen integration library or extra Layer 3 JS. The reusable projects remained unchanged.

Retain the [WEB-073 calendar exception](EXP-008-radzen-integration.md#external-calendar-exception) for the shipped adapter. This application opted into its own protection. Removing the default safeguard would leave other consumers exposed. Before changing that default, verify one owner per panel across business operations, incoming layouts and live personalization, including consumers that omit the configurator.

## Comparison

| Policy | User experience | Result |
|---|---|---|
| Shipped EXP-008 calendar | Protects its own panel automatically | The existing calendar passed the paused Save comparison. It covers one editor |
| A · Replace | Read-only date and carrier during work, with no new JS | Removed existing panels during the pause. A selection could still reach either editor during acquisition. Recreating controls lost raw input on rejection |
| B · Refuse | Leave the popup open, explain the refusal and require a retry | Preserved an active search and blocked standard submit, API Save and navigation. A panel appearing after the check could still receive a click |
| C · Protect | Close the associated popup and continue the operation | Blocked selection at acquisition, during work and before release. Preserved draft and displayed values on rejection and cancellation |

### Why timing matters

1. [SivasForm](../../../src/Sivas.Personalization.Blazor/SivasForm.razor.cs) routes submit and API operations through the same business guard. [SivasPersonalization](../../../src/Sivas.Personalization.Blazor/SivasPersonalization.razor.cs) first acquires the browser lock and then invokes the application's operation callback.
2. A popup moved to the document body is outside the inert fieldset. A callback that replaces editors cannot prevent a selection dispatched between acquisition and callback entry. During development the DropDown showed South while the model held North. Waiting for the replacement screen to finish presenting restored North in the final run. The click still reached the old target. The date selection changed the draft from 21 to 23 December before Save could start.
3. B uses the existing unsettled-input marker and rechecks in the callback because explicit Discard can bypass the marker. It samples current activity. A synthetic dialog attached during the paused operation accepted an immediate click.
4. C attaches before enabling the form. It reads the public business fieldset's inert and disabled state during event capture, before an observer has necessarily run. The observer also protects linked panels inserted during work. The module makes the panel inert and requests dismissal with Escape. It relinquishes only its own inert state.

A failed Discard exposed another difference. With A, the incomplete text `2026-1` reverted to the saved date and the validation error disappeared. B and C retained both. A rejected Save also cleared the search text `Sou` under A. C retained it on reopening. These failures rule out A even for a workflow where acquisition races are rare.

## Integration cost

- [BusinessForm](../../../experiments/EXP-012/Components/BusinessForm.razor) supplies application state, the editor declarations and experiment controls. The [operation code](../../../experiments/EXP-012/Components/BusinessForm.razor.cs) shares the save snapshot, validation, failure paths and stale-record checks across policies. The [delivery policy](../../../experiments/EXP-012/Components/BusinessForm.Delivery.cs) uses the EXP-011 business boundary for incoming layouts.
- A needs duplicate display markup and a presentation wait. B and C share a [form-scoped application module](../../../experiments/EXP-012/Components/BusinessForm.razor.js) adapted from [EXP-009](EXP-009-external-popups.md). B adds a notice and a browser veto. C adds event interception, ownership and cleanup. The browser module loads only for B and C. All policies use the vendor runtime and existing application date rule.
- The [dependency check](../../../checks/EXP-012/dependencies.cjs) reports 132 nonblank JS lines (6,082 bytes, 2,045 gzip), 80 Razor lines and 229 C# lines for the combined comparison including instrumentation and delivery. These counts exclude the linked trial editors, shared libraries and host shell. Application adoption still carries the cost of maintaining popup discovery and its tests.

## Verification

The [browser suite](../../../checks/EXP-012/browser.cjs) uses the established EXP-009 host for the shipped calendar baseline. The new host links the two thin EXP-009 trial editors and EXP-011 reference field. Browser interception dispatches a real choice at the lock boundary with no hooks in the application or framework. The suite also parks and reattaches actual vendor panels during Save, opens an on-demand calendar and exercises an ARIA-linked synthetic dialog.

| Risk | Representative permanent cases |
|---|---|
| Callback begins too late | `replace-date-gap`, `replace-list-gap`, `protect-date-acquire`, `protect-list-release` |
| Delayed portal or wrong owner | `refuse-late-panel`, `protect-late-panel`, `protect-reattach-list`, `protect-independent`, `protect-owner` |
| Failed operation loses input | `replace-incomplete-discard`, `replace-rejected-filter`, `protect-incomplete-discard`, `protect-rejected-filter` |
| Recovery, replacement and layouts | `protect-startup`, `protect-date-remove`, `protect-replacement`, `protect-incoming`, `protect-cancel` |

### Full regression

.NET SDK 10.0.400, Interactive Server and local Chrome. All 66 Core checks passed without skips. The Release build completed with zero warnings and errors. The dependency, footprint, API metadata, architecture and invalid-width compiler checks passed. Locally packed Core, Blazor and Radzen assemblies matched the verified binaries.

| Browser acceptance cases | Passed |
|---|---:|
| EXP-003, 004, 005 and 006 | 475 |
| EXP-007 baseline, variants, isolation and keyboard checks | 616 |
| EXP-008 and the architecture suite | 42 + 7 |
| EXP-009, 010 and 011 | 35 + 18 + 54 |
| EXP-012 baseline, A, B and C | 1 + 15 + 20 + 33 |
| **Total** | **1,316** |

The 17 diagnostic reproductions include the 12 earlier cases and five EXP-012 gaps. Four concern A and one concerns B. The 18 EXP-007 comparison runs and 24 EXP-011 timing observations also ran separately.

### Limits

C depends on identifiable ARIA relationships, a separate panel per owner and the tested controls' Escape behavior. The list filter must belong to the same panel as its controlled list. Shared overlay containers, missing or ambiguous relationships, nested dialogs, real remote operations, circuit reconnection and other vendor families remain unverified. Combining this application module with the optional configurator or the shipped calendar guard was outside this comparison.
