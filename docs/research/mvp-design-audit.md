# MVP 01 · Independent design audit

**16 December 2026 · Blind document review · No runtime evidence**

**Verdict.** The design is ready for a focused feasibility experiment. The reviewer recommends settling findings 1–3 before implementing the resolver. Finding 4 needs an expected outcome before testing temporary visibility.

A separate agent reviewed the repository documents in a fresh context. Its brief omitted the design conversation and the author’s assessment. It assessed the [design](mvp-design.md), [Web requirements](sivas-web-requirements.md), [acceptance criteria](acceptance-criteria.md), [architecture](scope-and-architecture.md), [verification plan](verification-plan.md), [v1 format](proposals/personalization-v1.md) and [schema](proposals/personalization-v1.schema.json). The reviewed files remain unchanged after the audit.

The reviewer found the stateless resolver, deviation-only preferences, independent recovery of valid settings, explicit state preservation criteria and paired-page comparison sound.

## Findings

### 1. High · Screen-wide identity and section ownership

[The format](proposals/personalization-v1.md) scopes preferences to a screen. [Sections](mvp-design.md#developer-contract) register their own descendants and publish [results](mvp-design.md#registration-and-rendering). The design requires unique IDs across the screen without assigning ownership of that check.

If two sections declare `carrier`, both local registries can accept it. If only one declares it, the other could report an erroneous missing ID. The same issue affects routing of genuinely unknown IDs.

### 2. High · Resize vetoes at the destination

The [width and movement rules](mvp-design.md#resolution-rules) and [WEB-003 and WEB-006 checks](acceptance-criteria.md#functional-checks) leave the order of two decisions open. An item defaults to 75%, requests 40% and moves to a group capped at 50% with `CanResize=false`.

Applying the request first yields 40% and a successful move. Applying the destination veto first protects 75%, which cannot fit, and rejects the move. There is also no numeric value to compare when the item uses automatic component sizing.

### 3. Medium · A named resident with reordering disabled

[Fixed-slot examples](acceptance-criteria.md#design-checks) cover anonymous items. The [placement rules](proposals/personalization-v1.md#resolving-placement) do not say whether another item can displace a named resident with `CanReorder=false`. Given A B C, with B restricted and C requesting slot 1, two implementations could produce C B A and C A B respectively.

### 4. Medium · Drafts across temporary hiding

[WEB-009 and WEB-010](acceptance-criteria.md#functional-checks) cover editing and eligibility separately. If a still-authorized editor holds invalid input, is hidden, changes group and reappears, its slot is defined. The expected draft and validation state on return are unclear.

## Proposed resolutions for review

These responses are recommendations from the document author, separate from the independent findings. They do not change the agreed design.

| Finding | Proposed rule | Verification case |
|---|---|---|
| 1 | Let the Blazor screen host collect section declarations for one batch, check IDs and route preferences before section rendering. Report screen-wide errors once and keep section callbacks local. | Use two sections. A valid ID reaches only its owner. An unknown ID produces one diagnostic. Duplicate declarations across sections fail explicitly during development. |
| 2 | Let a destination resize veto protect the declared width. Reject the example move and apply the independent 40% request in the original group if permitted. If automatic sizing prevents a required bounds check, reject the move with a diagnostic unless the component can supply a usable width or range. | Check the 75/40/50 case with the veto enabled and disabled, then repeat without a numeric default. Verify the input stays intact. |
| 3 | Reserve the local slot of a named resident with reordering disabled. Keep default incoming placement for a permitted move without reordering. | Expect C B A for the resident example. Verify the incoming case separately. |
| 4 | Preserve the raw draft and error for an authorized, temporarily hidden editor subject to application validation rules. Honor the application’s state policy if access is revoked. | Hide, switch layout and show the field. Check raw text, last valid model value and error, then correct and submit once. Exercise revoked access separately. |

## What EXP-003 still needs to demonstrate

- **Moving an edited field.** Use a real parse error in the native editor so its displayed text differs from the model. Exercise invalid, uncommitted text in the Radzen path. Move each field out and back. Check the draft, error, focus, callbacks and submitted value. [Blazor scopes keys to siblings under one parent](https://learn.microsoft.com/en-us/aspnet/core/blazor/components/element-component-model-relationships?view=aspnetcore-10.0#scope-of-key), so stable keys alone cannot establish continuity across parents.
- **Registration and batching.** Mix a direct wrapper and an internally composed editor in both declaration orders. Change membership and constraints together, then cause a parent rerender from `OnResolved`. Check the resulting order, live bindings, registration counts and callback count. An unchanged rerender should not start another resolution.

Treat these as experiments. The audit established no runtime defects or performance results.
