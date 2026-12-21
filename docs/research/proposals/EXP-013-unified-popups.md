# EXP-013 · Unified popup protection

[Q-022](../open-questions.md#application-integration) · [Business operations](../experiments/EXP-012-business-popups.md) · [Incoming delivery](../experiments/EXP-011-continuous-editing.md) · [Live configuration](../experiments/EXP-009-external-popups.md)

## Objective

Test one Layer 4 guard per form. It follows the existing business fieldset through every lock without deciding why a form is locked. Use the same trial calendar, filterable list and text field. Keep the four reusable projects unchanged. Do not mount the EXP-009 guard or the shipped calendar adapter in this experiment.

| Variant | Host | Question |
|---|---|---|
| A | Standalone, no configurator dependency | Are Save, Discard and incoming layouts protected? |
| B | Standard optional configurator | Does the same guard cover live editing without blocking the tools? |
| C | Standard configurator added and removed dynamically | Can protection survive withdrawal during use, reattachment and subsequent business operations? |

Use the EXP-008 calendar and EXP-012 business comparison as baselines. Compare immediate delivery under normal Layer 2 checks against optional Layer 4 readiness at a successful business transition. Check both choices with and without the add-on.

## Acceptance

Check the real controls and browser lock boundary, including the first synchronous selection, delayed panels, failed startup, invalid drafts, ownership, two independent forms and disposal. Exercise transitions between workflows, Save and Cancel of a layout, callback and write counts, visible and stored values, and recovery. Confirm asset isolation and measure overhead. Run the full regression. Report any limits separately before deciding whether the WEB-073 calendar safeguard can be retired or an independent optional add-on merits investigation.
