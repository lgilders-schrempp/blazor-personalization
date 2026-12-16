# EXP-003 — SIVAS Web field layout and lifecycle

**Proposal · Planning only · 15 December 2026**

Can a screen declare each editor once and let the [three layers](../scope-and-architecture.md) move it between groups while preserving its bindings, validation and application rules?

## Why this case

[EXP-002](../experiments/EXP-002-existing-form-integration.md) showed that a parent could reorder keyed fields within one form. It left movement between parents untested. The next decision is how SIVAS components should register their content and who owns the state when a field moves.

The local `web-standard` working tree at `ff2add8` provides a concrete example.

- `3-Programme/BdeTerminal/BdeTerminal/Shared/ArbeitsgangContent.razor` (243–265) renders finished and rejected quantities as separate `SwfNumericDialogField` controls. Each has its own binding and availability condition.
- Under `5-Core/Swf.UI/Swf.UI/`, `Components/Field/SwfNumericDialogField.razor.cs` exposes `CurrentValue` and `CurrentValueChanged`. `Base/SwfComponentBase.cs` exposes `IsVisible` and `IsReadOnly`. `Components/SwfForm.razor` wraps a MudBlazor form.

Use these behaviors as a reference for an isolated in-memory form. The two groups below are an experimental layout. Confirm the available SIVAS package version before relying on local component behavior. Record any stand-in explicitly.

## Proposed experiment

```text
Quantity form                    owns draft, permissions and validation
└── Personalizable layout        owns registration and resolved placement
    ├── First group              finished quantity, rejected quantity
    └── Second group             destination for an eligible field
```

1. **Establish the control.** Run the same editors in their default layout. Record bindings, validation, focus, callbacks and submitted values. Give each field a stable identity.
2. **Try registration.** Have each component supply its defaults, capabilities and renderable content once. Let the core resolve the permitted layout and the Blazor engine render it. Keep the form model outside the layout. Use fixed preference inputs so an editor and persistence can wait.
3. **Change the hierarchy.** Reorder within the first group, then move one edited field to the second group and back. Repeat with a validation error, a read-only field and a conditionally unavailable field. Reapply defaults. Observe registration, disposal, focus, callback counts and model values at each step.
4. **Compare only if needed.** If component registration requires mounting editors twice or loses state, compare an explicit field template owned by the layout. Record the extra screen code and whether it solves the observed failure.

## Decision after the experiment

Use the [verification plan](../verification-plan.md) to decide whether to retain component registration, switch to explicit templates or limit the initially supported moves. A visible move alone does not establish that the binding and validation survived. Distinguish editor recreation from actual state loss.

The result should include a small screen example, observed outcomes and unresolved risks. The [native checklist](../../reference/sivas-personalization-requirements.md) provides related cases in FM-03, FM-05, DX-01 and FC-09. This experiment addresses parts of those cases only.
