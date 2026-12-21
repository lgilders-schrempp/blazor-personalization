# EXP-008 · Radzen integration and application testing

**Plan · 18 December 2026** · [Results](../experiments/EXP-008-radzen-integration.md) · [Layer boundaries](../scope-and-architecture.md#three-layers) · [Q-022](../open-questions.md#application-integration) · [Requirements](../sivas-web-requirements.md#integration-requirements) · [Acceptance](../live-configurator-acceptance.md#popup-editors)

## Objective

A user can edit a record through a Radzen popup, personalize the form and resume editing without losing input or triggering a business action. A screen author uses the same declarations, bindings and business callbacks as for a native editor.

## Layer 3 · Integration

1. Keep the existing [text wrapper](../../../src/Sivas.Personalization.Radzen/SivasTextBox.razor) as a control. Start with a Radzen date picker on the order's delivery date. Verify where the installed version renders its popup and how typing, selection, blur and dismissal affect the bound value. If the popup stays inside the protected region, identify a control that actually exercises Q-022 before claiming coverage.
2. Run the existing form guard against the control first. Record any failing behavior before introducing a reusable adapter. Keep vendor-specific interaction safeguards in Layer 3. Preserve vendor-independent Core, JSON v1, optional configuration and zero screen-specific personalization JavaScript.
3. Check how the form learns of pending input and how the adapter protects its own popup during preview. If readiness cannot be confirmed, preserve the draft and explain why preview is blocked. Document any missing public contract before broadening the integration.

## Layer 4 · Application testing

Use a dedicated Interactive Server host with the EXP-005 order and a second independent form. Exercise the same business outcomes with a native control and the Radzen candidate. The application owns the record, authorization, input interpretation, parsing, validation and save decisions. Under [WEB-074](../sivas-web-requirements.md#application-input-rules), an application component implementing these rules belongs to Layer 4. Use the [revised popup checks](../live-configurator-acceptance.md#popup-editors) to assess the [original results](../experiments/EXP-008-radzen-integration.md#web-074-reassessment).

| Scenario | Expected observation |
|---|---|
| Edit normally | Type, select, clear and validate. Each accepted change reaches the intended field once. Disabled and read-only state remain effective. |
| Compare default picker behavior with a stricter Layer 4 component using the same input | Each matches its own behavior without personalization. Only the application decides whether the value is acceptable. The framework adds no date rule. |
| Request entry with an open popup, a reported input error or an outstanding change | The clean-record workflow protects pending and rejected edits. Keep editing restores usable focus. The user can correct the value or explicitly discard the draft through the application. |
| Resize, move and reset during preview | Neither the field nor its popup can commit a value, invoke a business callback or submit the record. The field, label and validation display move together. |
| Save or cancel the layout | The expected layout appears. Resume keyboard editing, reopen the popup and validate the same record. Check callbacks, focus, authorized export and replay. |
| Replace the record or remove the editor while work is pending | A late result cannot affect a new record or preview. No orphan popup or lock remains. A queued layout waits for readiness. |
| Two forms with the same local field IDs | Opening, locking or disposing one form leaves the other form's popup, input and focus behavior independent. |

## Evidence and limits

Capture the popup's actual DOM location, values, callback and submit counts, focus, validation, layout JSON and per-screen wiring. Reuse the current browser checks and add cases for the observed vendor behavior. Verify release builds, Core checks and dependency isolation. Report uncovered cases and any change needed to the framework contract. A standalone application test alone cannot establish production SIVAS Web compatibility.

Library selection for future configurator features remains [open](../open-questions.md#layout-investigations).
