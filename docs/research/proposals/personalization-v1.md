# JSON personalization format v1

**Agreed MVP format · 16 December 2026 · [Q-007](../open-questions.md#core-contract)**

[JSON Schema](personalization-v1.schema.json) · [Compatibility rules](../scope-and-architecture.md#preference-compatibility) · [Web requirements](../sivas-web-requirements.md)

One document applies to one screen selected by the host. [Screen-wide coordination](../mvp-design.md#screen-ownership) matches each ID once across all sections. The required `version` is 1. The required `components` object maps stable field IDs to deviations from application defaults. Omit unchanged properties and empty field entries. Resolve each dataset against current defaults independently of the previous dataset.

```json
{
  "version": 1,
  "components": {
    "customerName": { "widthPercent": 50 },
    "deliveryDate": { "container": "shipping", "order": 2 }
  }
}
```

| Optional property | Meaning when present | When omitted |
|---|---|---|
| `widthPercent` | [Percentage of the resolved container’s width](../scope-and-architecture.md#component-width), greater than 0 and at most 100. Respect the field’s declared bounds. | Start with the current default and apply the [width precedence rules](../mvp-design.md#width-precedence). |
| `container` | ID of an existing permitted destination. | Use the current default container. |
| `order` | Positive integer requesting a one-based slot within the resolved destination. | Keep the default relative order. Place incoming fields after the remaining local fields in free slots. |

## Resolving placement

Follow the [design rules](../mvp-design.md#resolution-rules) for permission inheritance, section boundaries, width adjustment and fixed items.

1. Start with current, authorized declarations. Omitted and unauthorized fields supply no slots. A temporarily hidden field that remains declared and authorized still counts.
2. Resolve permitted container changes within the original section. If a move is rejected, ignore its associated order and retain any valid independent width. If only reordering is prohibited, use the default incoming position.
3. Reserve [fixed resident slots](../mvp-design.md#fixed-residents) for anonymous items and named items that cannot reorder. Preserve their relative order when a smaller group requires compaction. Assign the remaining requested slots. Earlier declarations win ties. Report blocked, conflicting or out-of-range requests and ignore only the affected order. JSON key order never controls placement.
4. Fill open slots in sequence with the remaining local fields in default order, then incoming fields in declaration order.
5. Apply temporary visibility. Render only visible fields in the resolved sequence.

## Worked cases

- **Reset.** `{"version":1,"components":{}}` restores current defaults.
- **Reorder.** With defaults `A B C D`, setting `"D": {"order": 2}` produces `A D B C`. Temporarily hiding A leaves `D B C`.
- **Collision.** If C and D both request slot 2, C wins by declaration order. The result is `A C B D` with a diagnostic for D.
- **Outdated layout.** If `shipping` no longer exists, `deliveryDate` keeps its default placement. If the destination is allowed but has only one slot after the move, keep the move and ignore the request for slot 2.
- **Partial failure.** For `{"widthPercent":150,"container":"shipping"}`, report the invalid width, retain the default width and honor a permitted move.

## Evolution

Add optional properties under version 1 only when older readers can safely ignore them. Skip unknown properties with a diagnostic and leave the input intact. Change the version when an existing property changes meaning or ignoring a new property would change required behavior.

Use the schema to check authored datasets. Runtime resolution can recover valid parts of a document that fails a property check. The current screen determines which IDs, destinations, positions and widths are allowed.

## Ordering options

**Decision** — One-based positions require no rank metadata or sibling references. The [framework comparison and visibility experiment](component-ordering.md) explain why the resolver assigns positions before filtering temporarily hidden fields. [EXP-003 Core](../experiments/EXP-003-core.md) verified slot preservation. Browser visibility and focus checks remain open.

The table compares the agreed slot rule with the earlier alternatives for moving D between A and B. Each row changes the original defaults independently. Assume default ranks 10, 20, 30 and 40. When B is absent, the sibling proposal restores D’s default placement.

| Change | Defaults | Slot 2 | Rank 15 | Before B |
|---|---|---|---|---|
| Original defaults | `A B C D` | `A D B C` | `A D B C` | `A D B C` |
| Insert X first, rank 5 | `X A B C D` | `X D A B C` | `X A D B C` | `X A D B C` |
| Remove B | `A C D` | `A D C` | `A D C` | `A C D` |
| Move B after C, rank 35 | `A C B D` | `A D C B` | `A D C B` | `A C D B` |
| Multiply default ranks by 10 | `A B C D` | `A D B C` | `D A B C` | `A D B C` |

- **Position** preserves a slot. Inserting a field earlier can change the neighbors. No per-field sort keys or reference cycles are involved.
- **Rank** preserves a position between stable numeric keys. Maintaining those keys adds screen metadata. Renumbering defaults can move an override even when the default sequence stays the same.
- **Sibling reference** follows the neighbor when defaults change. It needs rules for missing siblings, conflicting targets and cycles.
