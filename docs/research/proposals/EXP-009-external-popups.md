# EXP-009 · External popup ownership

[Q-022](../open-questions.md#application-integration) · [Architecture](../scope-and-architecture.md#personalizer-ui) · [Popup acceptance](../live-configurator-acceptance.md#popup-editors) · [EXP-008 baseline](../experiments/EXP-008-radzen-integration.md#external-calendar-exception)

## Objective

Start personalization with a calendar or list open. The draft must remain unchanged from lock acquisition through preview, with a working editor on exit. Determine whether the optional configurator can cover external popups without adding any Layer 3 JavaScript.

## Comparison

1. Reproduce the unprotected behavior and compare the EXP-008 calendar exception.
2. Test generic ownership and dismissal through standard DOM and ARIA relationships. Use the same optional actions template for Radzen.Blazor 13.6.1 DatePicker and DropDown. No vendor selectors or API calls in Layer 2.
3. Only on demonstrated failure, evaluate a generic dismissal callback with the control's public C# method. Record the added contract and overhead. Keep all prototype code isolated.

## Decision criteria

Exercise keyboard, pointer and programmatic entry, including events at acquisition. Test movement, resize, reset, Save, Cancel, reopening, two forms with identical local IDs, lazy rendering, replacement, removal and withdrawal. Count model changes, callbacks and submits. Check ordinary Save and incoming layouts with the configurator absent. Repeat the full regression and inspect dependencies, assets and integration effort.

A replacement requires both editors to pass without new screen wiring, changes to Core or foundational Blazor, vendor-specific configurator behavior or reduced protection without the add-on. Keep WEB-067 and WEB-069 through WEB-074 in force. Distinguish the feasibility of generic preview protection from the decision to remove the existing exception.
