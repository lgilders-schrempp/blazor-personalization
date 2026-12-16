# EXP-003 · Implementation plan for layers 1 and 2

**16 December 2026 · [Core steps 1–4 verified](experiments/EXP-003-core.md) · [Blazor steps 5–7 exercised](experiments/EXP-003-blazor.md)**

Build the independent resolver first. Then use it in one small native Blazor form. **Introduce the first Radzen editor as soon as the native form can move a live field to another group and back.** Run the remaining lifecycle checks on both paths before expanding the form. This tests vendor integration early while keeping both framework layers independent of Radzen.

[Design specification](mvp-design.md) · [Requirements](sivas-web-requirements.md) · [Acceptance criteria](acceptance-criteria.md) · [Verification and comparison](verification-plan.md)

## Working layout

The root solution is `Sivas.Personalization.slnx`. Keep the [archived demo](../../archive/attribute-demo/README.md) isolated. The following project names and host settings are implementation choices for the experiment.

| Project directory | Responsibility | References |
|---|---|---|
| `src/Sivas.Personalization.Core` | .NET 10 library for declarations, JSON, rules, resolved layout and diagnostics | .NET base libraries only |
| `checks/Sivas.Personalization.Core.Checks` | Executable checks with named cases, explicit expected results and a nonzero exit on failure | Core |
| `src/Sivas.Personalization.Blazor` | Razor class library for registration, coordination, rendering and editor continuity | Core and the ASP.NET Core shared framework |
| `experiments/EXP-003` | Blazor Web App with the input model, seven datasets, result viewer and instrumentation | Both libraries and Radzen.Blazor 13.6.1 |
| `checks/EXP-003` | Browser verification on both editor paths | Node.js and Playwright |

Run one `InteractiveServer` form with prerendering disabled to isolate one interactive lifecycle. Verify the SIVAS host separately before making deployment claims. Plan no third-party packages for layers 1 and 2.

Keep one set of JSON files under `experiments/EXP-003/Datasets/` for the checks and the browser. The Core assembly never reads files. Pass JSON in from the host or check runner. Write expected results independently of the resolver.

## Layer 1 · Independent core

### 1. Declarations and defaults

Start with the Core and Checks projects. Define `LayoutDeclaration`, `LayoutOptions`, `Personalization`, `ResolvedLayout` and `ResolutionResult` as immutable values following the [resolver contract](mvp-design.md#framework-independent-contract). Keep a private identity for fixed anonymous items separate from the optional public ID. Preserve declared parent, sibling position and a deterministic screen traversal order for ties. Distinguish automatic width, unset permissions and an empty destination set.

Build the screen index once per declaration snapshot. Validate unique IDs, parent relationships, section → group → item structure and compatible declared bounds. Exclude unauthorized entries from preference matching. Fail invalid developer declarations before publishing a result.

**First runnable result.** One screen, one section, two groups, a movable field and a fixed sibling. Resolving empty preferences reproduces the exact declaration order, defaults and fixed position. Repeated calls agree and leave inputs unchanged. A duplicate ID in a second section fails explicitly.

### 2. Read and write v1 deviations

Use `System.Text.Json` to read the [v1 format](proposals/personalization-v1.md) one property at a time. Return recognized requests plus diagnostics. Keep the source dataset intact. Use empty preferences with a document diagnostic for unreadable or unsupported input. Localize invalid properties so independent valid settings survive. Merge read and resolution diagnostics once.

Write only intentional deviations. Do not serialize an effective layout, implicit defaults, internal IDs or a destination-adjusted width. Check the [schema](proposals/personalization-v1.schema.json) against authored examples. Check runtime recovery separately with deliberately invalid inputs. Verify a valid read/write/read round trip, reset, unknown optional properties and removal of a formerly valid field.

### 3. Resolve permissions, movement and width

Implement `Resolve(LayoutDeclaration, Personalization)` as a stateless calculation. Derive inherited permissions and intersect bounds and destination sets before applying defaults. Compute the independent source width first. Evaluate each move from the same original declaration, including the section boundary, receiving group and [resize veto](mvp-design.md#width-precedence). Finalize all group memberships before assigning positions.

**Check.** Exercise each veto separately. Use the 75%, 45% and automatic-width [audit cases](acceptance-criteria.md#audit-cases). Reject disjoint ranges. Keep an independent valid width when a move fails. A rejected request must never mutate the original preference.

### 4. Order the groups and publish the result

For each group, reserve [fixed residents](mvp-design.md#fixed-residents). Walk them from last to first, limiting each original slot to the last free position before the next fixed resident. Then allocate one-based requests in declaration order. Fill gaps with unplaced locals and incoming items. Preserve temporarily hidden slots. Produce the ordered hierarchy and diagnostics with stable codes, severity, owner and property where applicable.

**Layer 1 exit.** Build the solution and run the complete executable checks over the [seven datasets](verification-plan.md#datasets). Assert expected IDs, membership, order, effective widths and diagnostics. Verify one occurrence per eligible item, no cross-section leakage and equivalent results after reordering JSON keys. Compare a direct switch to B with A → B → reset → B. Verify Q-009 through Q-011 at the data level. Browser behavior is checked separately in Layer 2.

## Layer 2 · Blazor framework

### 5. Register content and coordinate a screen

Add the Razor class library and the experiment host. Define the registration context and immutable projection before wiring the item, group, section and host. Use the [agreed component API](mvp-design.md#developer-contract). All components inherit the host’s interaction mode.

```text
Experiment form   model, EditContext, edit-session identity, preferences
  Screen coordinator   combined snapshot, resolver call, diagnostic routing
    SivasSection   section context, content registry, local OnResolved callback
      SivasGroup   declared destination and child constraints
        SivasLayoutItem   item metadata and deferred editor content
```

- Create one coordinator per screen instance. Cascade the section and group contexts. The coordinator adds no layout level.
- Register the editor fragment without invoking it. Try reserving sibling positions in a shared group context at the outer declaration. A composed editor passes its reservation to the inner item so nesting depth cannot change its order. Validate this against markup order after insertion and removal.
- Send only the combined data snapshot to Core. Match the result to the current fragments using stable identities. Route each local result through the optional `OnResolved` callback. Handle screen diagnostics once.

**Batching experiment.** Stage additions, replacements and removals under a batch identity. Ignore late updates from a disposed registration. Try closing a synchronous registration batch in the host’s [interactive after-render callback](https://learn.microsoft.com/en-us/aspnet/core/blazor/components/lifecycle?view=aspnetcore-10.0#after-component-render-onafterrenderasync). Verify completion with mixed nesting and removals. Keep metadata equality separate from refreshed fragment delegates. Combine changed and retained section snapshots and reject stale registrations before resolving. Publish only a complete result. If collection order is wrong or incomplete, isolate the direct and composed declarations in a two-item reproduction. Test explicit completion signals from the participating groups before changing the public API.

| Change | Work |
|---|---|
| Initial registration or changed membership, eligibility or constraints | Rebuild one snapshot for the batch, resolve once and publish |
| New dataset or reset | Reuse the snapshot and resolve once |
| Ordinary edit or unchanged callback-induced rerender | Refresh live bindings without another resolution |
| Record change, removal or loss of access | Invalidate old editing state before rendering the new binding |

### 6. Prove a native move and return

Use an `EditForm`, two group containers, a wrapped `InputNumber<int>`, a text field inside a small experiment-only wrapper and a fixed item. Render the label, editor and validation as one unit under the destination group. Key siblings by stable identity and keep anonymous identities private. Preserve the form model and edit context throughout.

1. Establish the initial DOM, model values, callback counts and editor instance identities. Verify a sibling reorder first. Check actual widths, spacing, DOM order and tab order.
2. Trigger the move from a keyboard command in the experiment host so clicking a selector cannot blur or commit the field first. Move to the other group, then restore defaults.
3. Confirm a single live editor under the destination group and then under the original group. Check binding, draft and focus after each move. Edit again and verify a single submit with the expected values.

**Integration trigger.** At the first successful native round trip, start the [thin Radzen integration](#radzen-boundary). Do not wait for all the remaining Blazor checks or a polished demo. If the native move fails, isolate that failure before introducing the vendor dependency.

### 7. Stress editing continuity and coordination

Run these checks first with the native controls and then with the composed editor where applicable. Keep the native control as a comparison.

- **Invalid and uncommitted input.** Start with 7. Try a fractional value such as 1.5 in the integer editor. Confirm that the browser displays the rejected text, the model still holds 7 and an actual parse error exists before testing the move. Refocus and move the editor without committing. Return, correct and submit. Separately move a text editor before its ordinary change callback. Check the [editing guarantees](mvp-design.md#editing-guarantees), including duplicate or stale validators.
- **Temporary hiding.** Hide a still-authorized invalid field, change its group, move focus elsewhere and reveal it. Repeat with a different record and revoked access. Apply Q-012 independently of ordinary moves.
- **Coordination.** Add a second section. Reverse direct and composed declaration order, batch a removal with a constraint change, then rerender from `OnResolved`. Count registrations, resolved batches, published results and mounted editors. Check Q-009 and ensure an unchanged rerender terminates.
- **Repeatability.** Run all seven datasets, reverse transitions and reset. Capture browser evidence for DOM identity, keyboard traversal, focus, visibility, labels and errors. Compare model and callback traces with the no-change form.

**If state is lost.** [Blazor keys are scoped to siblings](https://learn.microsoft.com/en-us/aspnet/core/blazor/components/element-component-model-relationships?view=aspnetcore-10.0#scope-of-key). The [.NET 10 input implementation](https://github.com/dotnet/aspnetcore/blob/v10.0.0/src/Components/Web/src/Forms/InputBase.cs#L98-L136) keeps failed input and parsing messages on the editor. Measure recreation and loss separately. Try one reusable adapter that retains the raw draft and applicable validation state by screen, edit session and field. Restore focus only for an eligible field that held it. Clear state on binding or authorization changes. Repeat the failing case and record any extra screen markup. Passing only with an adapter leaves arbitrary wrapped editors unproven.

**Layer 2 exit.** Record the native results for WEB-001 through WEB-012 and the Blazor portions of Q-009 through Q-012. A lost draft, relaxed restriction, duplicate notification or stale binding is a failed case. Keep failed cases open until the same scenario passes. WEB-013 requires the Radzen comparison. Track unverified cases separately.

## Radzen boundary

The first vendor implementation is one `SivasTextBox` composed around `SivasLayoutItem` and `RadzenTextBox`. Keep `Id` and `Layout` on the personalization side. Forward value, change and validation bindings plus the supported editor settings to Radzen. Keep permissions, model and business callbacks in the host. Require one declaration, one registration and one active editor. Keep vendor types out of both lower layers.

Defer a broader component library, shared vendor abstractions and the final forwarding surface until this comparison produces evidence. A native pass alone cannot close WEB-013.

## Evidence and decisions

| Behavior | First evidence | Required confirmation |
|---|---|---|
| WEB-001, WEB-002, WEB-007, WEB-011, WEB-012 | Steps 1–2. Defaults, JSON and error recovery | Steps 5–7. Live registration, diagnostics and reset |
| WEB-003, WEB-004, WEB-005, WEB-006 | Steps 3–4. Permissions, widths and order | Steps 6–7. Actual group, DOM order, focus traversal and dimensions |
| WEB-008, WEB-009, WEB-010 | Steps 5–6. Resolution counts and draft continuity | Step 7. Repeated changes, invalid input and revoked access |
| WEB-013 | First composed Radzen field after step 6 | Matched native and Radzen runs in the full experiment |

Record outcomes in the EXP-003 report once results exist. For each checkpoint capture the input, expected and actual output, requirement IDs and outstanding gaps. Keep the [paired-page comparison](verification-plan.md#implementation-overhead) for the full application stage after functional verification. Performance follows functionality.

Escalate if a check requires weakening an editing guarantee, changing the single-declaration API, introducing screen-specific layout logic or narrowing supported controls. Bring the smallest failing case and the measured trade-off. Obtain separate approval for any new installation.
