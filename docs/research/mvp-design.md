# MVP 01 · Declarative form layout

**MVP design · 16 December 2026 · [Core verified](experiments/EXP-003-core.md) · [Personalization mode results](experiments/EXP-003-personalization-mode.md)**

A screen declares an editor once. A JSON dataset can resize it, reorder it or move it to another group in the same section. The application finishes active editing before permitting a runtime layout change. It can leave the record unsaved. A standalone resolver calculates the layout. Blazor renders it. A SIVAS editor built on Radzen uses the same rules as a wrapped native editor.

[Requirements](sivas-web-requirements.md) · [Acceptance criteria](acceptance-criteria.md) · [JSON v1](proposals/personalization-v1.md) · [EXP-003 plan](verification-plan.md)

## Developer contract

The fixed hierarchy is **section → group → item**. Only items are personalizable in this MVP. Sections and groups keep their declared structure. A section coordinates registrations and rendering for its groups. No move crosses a section boundary.

| Component | Responsibility |
|---|---|
| `SivasSection` | Collect declarations and content for its groups. Render the [screen coordinator’s](#screen-ownership) section result and optionally publish it through `OnResolved`. |
| `SivasGroup` | Define a destination and constraints on descendants and incoming items. |
| `SivasLayoutItem` | Register one unit of content. Keep its label, editor, help and validation together. Wrap ordinary HTML and third-party controls in managed groups. |
| `SivasTextBox` | Compose a `SivasLayoutItem` around a Radzen editor internally. The page supplies a single declaration. |

Composition keeps registration and layout behavior in one place. A separate `IPersonalizable` interface is deferred. Bindings, authorization, validation and business callbacks remain with the application.

### Example

Illustrative field declarations inside a form. The parent and sibling order in the markup supply the defaults. This example omits the host’s mode controls. Use one stable [PersonalizationSession](../../src/Sivas.Personalization.Blazor/PersonalizationSession.cs) per screen. See the [form examples](scope-and-architecture.md#form-markup) for the revised integration.

```razor
<SivasSection Id="order" LayoutSession="@session" OnResolved="@HandleResolution">
    <SivasGroup Id="details">
        <SivasLayoutItem Id="deliveryDate" Layout="@dateLayout">
            <label for="delivery">Delivery date</label>
            <InputDate id="delivery" @bind-Value="model.DeliveryDate" />
            <ValidationMessage For="@(() => model.DeliveryDate)" />
        </SivasLayoutItem>
    </SivasGroup>
    <SivasGroup Id="shipping" Layout="@shippingRules">
        <SivasTextBox Id="carrier" @bind-Value="model.Carrier" />
    </SivasGroup>
</SivasSection>

@code {
    private LayoutOptions dateLayout = new() { WidthPercent = 75, CanMove = true };
    private LayoutOptions shippingRules = new() { MaxWidthPercent = 50 };
}
```

```json
{
  "version": 1,
  "components": {
    "deliveryDate": { "container": "shipping", "order": 2 }
  }
}
```

With the above declarations, Delivery date follows Carrier at 50% width. Reset previews it in Details at 75%. Cancel returns to the layout from entry. The declaration and source dataset remain intact.

### Identity and options

A stable `Id` opts a field into personalization. IDs must be unique within the screen for preference lookup. Never reuse a retired ID. An item without an ID remains functional and fixed. Give it a temporary internal identity that JSON cannot address. A group needs a stable ID to be a named destination.

Use the optional `Layout` parameter to supply `LayoutOptions`. Explicit options and current application restrictions apply before framework defaults.

| Option | Applies to | Effective rule |
|---|---|---|
| `WidthPercent` | Item | Default percentage, local to the item. Otherwise use component sizing. |
| `MinWidthPercent`, `MaxWidthPercent` | Item and ancestors | Intersect declared ranges with the percentage domain and component limits. |
| `CanResize`, `CanReorder` | Item and ancestors | Each defaults to true for participating items. Evaluate independently. |
| `CanMove` | Item and ancestors | Permission to leave the group. Defaults to false. |
| `CanReceive` | Containers | Permission to accept incoming items. Inherited by containers. Defaults to true. |
| `AllowedContainers` | Item and ancestors | Intersect supplied sets of destination IDs. An omitted set imposes no extra restriction. |

A permission can be unset, true or false. Any explicit false in its inheritance chain wins. Otherwise an explicit true wins. Apply the default only when all values are unset. For example, an item can enable movement under two unset ancestors but cannot override a group veto. Component logic may narrow the available operations as application state changes.

## Screen ownership

The existing Blazor host owns a single coordinator for each screen instance. The layout hierarchy stays section → group → item. A standalone section passes its `LayoutSession` to an implicit screen. Multiple sections share one session on the outer `SivasScreen`. Keep that session stable for the lifetime of the editable form. Raw `Preferences` can supply a static initial layout or drive a screen outside an `EditForm`. For subsequent changes on an editable form, the application chooses a safe time and [explicitly applies the layout](scope-and-architecture.md#incoming-layout-readiness).

- **Collect.** Each section contributes its current declarations and keeps its rendering content local. The coordinator combines changed declarations with the current snapshots of unchanged sections and validates one screen-wide index of explicit IDs. Duplicate IDs in different sections are the same developer error as duplicates in one section. Reject the ambiguous batch before publishing a layout.
- **Resolve.** Pass the combined declaration and dataset to the pure resolver once. Match each preference against the full index. An unknown or unauthorized ID produces one generic screen diagnostic without revealing whether the field exists. A move to a known group in a different section produces one rejected-move diagnostic for the source item.
- **Distribute.** The host receives the complete result and handles screen-level diagnostics once. Each participating section receives only its own layout and local diagnostics. Notify each attached section callback once per completed resolution. A parent rerender with unchanged inputs cannot trigger a new resolution.

## Framework-independent contract

```text
Resolve(LayoutDeclaration declaration, Personalization preferences) → ResolutionResult
```

The resolver has no persistent state or dependencies on Blazor or Radzen. The same immutable inputs produce the same result. Keep render fragments, live editors, bindings and callbacks in the Blazor layer.

| Value | Contents |
|---|---|
| `LayoutDeclaration` | Flat collection of sections, groups and items. Each entry supplies identity, kind, parent reference, default sibling order, applicable defaults, constraints and current eligibility. Preserve declaration order for tie breaking. |
| `Personalization` | Parsed [v1 deviations](proposals/personalization-v1.md) for the current screen. Never merge with the previous resolved layout. |
| `ResolvedLayout` | Ordered hierarchy of sections, groups and items. Each item carries its identity, effective width (percentage or automatic) and one-based order within its resolved group. |
| `ResolutionResult` | The complete resolved layout and structured diagnostics. Each diagnostic has a code, severity, component ID and property where applicable, and a message. |

Treat duplicate IDs and contradictory declaration bounds as developer errors. Fail explicitly during development. For invalid preferences, preserve usable changes and report rejected requests. Unreadable JSON or an unsupported version yields the default layout with diagnostics. The [compatibility rules](scope-and-architecture.md#preference-compatibility) apply when the application changes.

### Result reuse

`LayoutEditor.Inspect`, `InspectAll` and `Apply` may reuse the original `ResolutionResult` from `LayoutResolver.Resolve` for the same immutable declaration and preference instances. With either input changed, a manually constructed result, a section-only result or a record copy, Core resolves again. This applies to successful edits, no-ops and refusals. An old result cannot restore a revoked target or supply obsolete diagnostics.

The resolver records two private identity tokens on the result. They do not retain the source JSON or declaration. Public data, value equality and JSON v1 stay unchanged. Blazor still retires obsolete editor commands when the view changes.

## Resolution rules

1. **Start from current declarations.** Exclude omitted and unauthorized fields. Declared, authorized fields that are temporarily hidden still occupy layout slots.
2. **Check moves.** Require outbound permission, a destination allowed by the source, the same section and inbound permission. Retain the original restrictions and intersect them with the destination restrictions. Moving an item cannot relax its original constraints.
3. **Resolve width.** Use the [width precedence rules](#width-precedence) to determine whether the move can succeed. Preserve the source data.
4. **Separate movement from ordering.** A rejected move invalidates its associated order. Keep any valid independent width in the original group. An accepted move with reordering disabled uses the default incoming placement. A rejected order alone does not cancel a valid move.
5. **Place items in each destination.** [Reserve fixed residents](#fixed-residents) before assigning permitted one-based requests. Earlier declarations win ties. Report blocked, conflicting or out-of-range requests. Fill gaps with unplaced locals in default order, then incoming items in declaration order. See [worked examples](proposals/personalization-v1.md#worked-cases).
6. **Apply temporary visibility.** Render visible content in resolved order. Preserve the correspondence between visual order, DOM order and keyboard navigation.

### Width precedence

Calculate the source outcome independently. Use a valid requested width when the source permits resizing. Otherwise keep the item’s declared default or its automatic component sizing. Report invalid or prohibited requests. If a move fails, apply this source outcome and ignore the order tied to the move.

For a proposed destination, intersect the original and destination ranges. Reject a move with no overlap. Select the applicable width below, then check whether it fits.

1. **A resize veto protects the declared default.** If the source or destination prohibits resizing, test the default against the intersection. Accept the move at that default if it fits. If the move succeeds, report any suppressed width override once. If fitting the default requires resizing, reject the move. A smaller requested width cannot bypass that veto.
2. **Resizing permitted.** For a numeric source outcome, use the nearest value in the intersection. Only the effective width changes. Resolve from the original inputs again when the restrictions change.
3. **Automatic sizing.** When the value to check is automatic, retain it if the destination adds no tighter bounds or if the component guarantees a range wholly within them through its declared bounds. Otherwise reject the move with a diagnostic. The resolved item carries the effective automatic minimum and maximum to the Blazor renderer. The field wrapper enforces them against its current container and keeps its intrinsic size within that range. The resolver never guesses a percentage from rendered pixels.

For a 75% default and an allowed 40% request, a destination capped at 50% with `CanResize=false` rejects the move. The item stays at 40% in its source. With a 45% default, the move succeeds at 45%. See the [acceptance cases](acceptance-criteria.md#audit-cases).

### Fixed residents

An anonymous item and a named resident with effective `CanReorder=false` both reserve their original slots. Another request cannot displace them. When membership shrinks, keep fixed slots wherever possible and compact only as necessary without gaps or reversing fixed items.

An independently permitted move releases the resident’s old slot. An incoming item with reordering disabled has no reserved destination slot. Ignore its explicit order with a diagnostic and place it with the other unpositioned arrivals. With defaults A B C and B locked, C requesting slot 1 produces C B A.

## Registration and rendering

**Declaration phase.** The section collects metadata and render fragments from its descendants before any editor content is mounted. Batch additions, removals and changed constraints into a complete immutable declaration. Keep the content associated with stable identities.

**Rendering phase.** After [screen resolution](#screen-ownership), each section renders its visible editors once at the resolved locations. Reuse existing editors where possible. The application controls diagnostics presentation and logging.

| Trigger | Rebuild declarations | Resolve layout |
|---|---|---|
| Initial registration or a change to membership, constraints or eligibility | Yes, once per batch | Yes |
| Different preview, reset, Cancel or safe external update | No | Only if the effective preference input changes |
| Enter mode, accept an already displayed preview or refuse a competing update | No | No |
| Ordinary input edit with unchanged layout rules | No | No |

Ordinary value and validation updates still render normally. Preserve the [declaration order cache](experiments/EXP-003-blazor.md#declaration-order-cache) when only preferences or values change. Rebuild the declaration when application rules change, including during preview.

### Editing guarantees

[WEB-009 and WEB-012](sivas-web-requirements.md#personalization-mode) separate business edits from preview. Under the [current contract](scope-and-architecture.md#form-transition-policy), Layer 4 keeps the application ready throughout layout changes. It owns any pending input, callback policy, business locking and detached panels. Layer 3 preserves the control's ordinary event and binding semantics.

**Layer 2 behavior.** One coordinator per screen holds the accepted preferences and the current preview. At permitted entry, expose active personalization state through release and retain the accepted preferences. In preview, block direct interaction with protected controls and form submission and display each selected dataset through the existing resolver. Reset selects empty deviations. Save accepts the preview. Cancel resolves the entry preferences under current restrictions. Exit restores normal interaction according to current application rules. Keep this state out of the v1 document.

Layer 4 schedules [incoming updates](scope-and-architecture.md#incoming-layout-readiness) for the current preference scope. Layer 2 refuses competing operations without queuing them. After preview the host decides whether to apply a newer revision explicitly. [Q-014](open-questions.md#personalization-mode) records the historical conflict policy.

A layout move may recreate a disabled editor. Layer 4 owns any preservation of transient text, parsing errors, selection or caret it requires. The framework cannot commit or discard the record. After exit, bindings, validation, focus traversal and business callbacks must work on the current record. The [prior experiment](experiments/EXP-003-blazor.md#research-baseline) tested stronger guarantees during editing. [EXP-019](experiments/EXP-019-editor-identity.md#closure) retained group-local keys. Named slots preserved instances and geometry but added a second layout mechanism without removing the need for lifecycle safeguards.

### Temporary hiding

An authorized, still-declared field retains its layout slot while hidden. If shown during preview it appears once in its resolved position and remains disabled. Its value and any applicable messages come from the current application binding. Application validation continues to govern business editing.

Removal, changed bindings and revocation take effect independently of preference changes. A preview, reset or cancellation cannot reintroduce unauthorized content or carry values and errors into a different record. The application owns any business input affected by its own visibility changes outside personalization.

## Design review coverage

The table records the original design rounds. The updated [editing guarantees](#editing-guarantees) supersede earlier decisions on carrying drafts and focus through layout changes.

| Review round | Decisions captured |
|---|---|
| 1 · 1–7 | Hierarchy, capabilities, inheritance, pure resolution, input errors and centralized rendering |
| 2 · 2, 8–9 | Composition, permission defaults and full resolution |
| 3 · 10–15 | Layout options, opt-in, destination rules, flat declarations and two phases |
| 4 · 16–22 | Fixed slots, inherited constraints, compatibility, independent permissions, reuse, output and focus |
| 5 · 23–29 | Section boundaries, wrapper participation, compaction, width adjustment, batching, editor state and result notification |
| 6 · 30–37 | Recovery, identity, visibility, repeated application, diagnostics and design confirmation |

The [earlier wrapper proposal](proposals/blazor-declarations.md) records the design that preceded this review. The [architecture](scope-and-architecture.md) sets the boundaries between layers. Production adoption remains a separate decision.
