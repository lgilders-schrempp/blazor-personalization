# EXP-012 · External popups during business operations

[Q-022](../open-questions.md#application-integration) · [EXP-009 gap](../experiments/EXP-009-external-popups.md#why-the-add-on-cannot-replace-the-exception) · [EXP-011](../experiments/EXP-011-continuous-editing.md) · [Layer boundaries](../scope-and-architecture.md#editor-readiness)

## Objective

Can a Layer 4 application protect a detached calendar and filterable list throughout an asynchronous business operation without a configurator or additional Layer 3 JS? Keep the existing libraries unchanged. Compare the EXP-008 calendar and EXP-009 unprotected controls with three application policies.

| Policy | Approach | Risk to measure |
|---|---|---|
| A · Replace | Render read-only values while the operation runs. No new JS | A detached panel may still accept input before the callback. A rejected operation must restore the editor and draft |
| B · Refuse | Use interaction detection to require closed popups before work begins | Programmatic requests, explicit Discard and panels appearing after the check |
| C · Protect | Follow the actual business fieldset and protect panels linked by ARIA throughout its lock | Ownership, synchronous activation before observer delivery and late panels |

## Verification

Run the DatePicker and DropDown with Save, Discard, navigation, validation, rejection, cancellation and pending layout changes. Hold the operation, acquire and release independently. Cover keyboard and programmatic submission, delayed panels, replacement, independent forms and cleanup. Count callbacks and writes and compare the visible values against the draft and saved record. Measure implementation overhead and usability. Keep reproduced limitations separate from passing cases.

Run the full regression and report the evidence needed to retain or retire the WEB-073 exception. A successful experiment alone does not remove a shipped safeguard.
