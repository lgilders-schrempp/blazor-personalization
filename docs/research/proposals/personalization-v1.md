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
| `widthPercent` | [Percentage of the resolved container’s width](../scope-and-architecture.md#component-width), greater than 0 and at most 100. Apply the [v1 precision limit](#input-limits) and the field’s declared bounds. | Start with the current default and apply the [width precedence rules](../mvp-design.md#width-precedence). |
| `container` | ID of an existing permitted destination. | Use the current default container. |
| `order` | Integer from 1 through 2,147,483,647 requesting a one-based slot in the destination. | Keep the default relative order. Place incoming fields after the remaining local fields in free slots. |

## Input limits

- **Width precision.** The value must be exactly representable as a decimal with a 96-bit coefficient and a scale from 0 through 28. Equivalently, write it as `n / 10^s` with integer `n` from 1 through `79228162514264337593543950335` and integer `s` from 0 through 28. Trailing zeros and exponent notation do not change the value. For example, `1e-28` is valid and `1e-29` is too small. The reader rejects any width that would require rounding.
- **Order.** The largest encodable slot is `2147483647`. The reader rejects `2147483648` as an invalid property. A valid slot beyond the resolved group size instead produces `OrderOutOfRange` during placement.
- **Nesting.** Count the root object as depth 1. Each nested object or array adds one level, including inside unknown properties. Depth 64 is valid. At depth 65 the reader rejects the entire document with `InvalidDocument` and uses application defaults.

[EXP-018](../experiments/EXP-018-reflection-free-numbers.md) verifies these numeric limits in ordinary and fully trimmed .NET 10 consumers with the same public reader.

A rejected width or order produces `InvalidProperty` for that property. Independent valid settings still apply. In every case the original input remains available.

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

Add optional properties under version 1 only when older readers can safely ignore them. Within the [input limits](#input-limits), skip unknown properties with a diagnostic and leave the input intact. Change the version when an existing property changes meaning or ignoring a new property would change required behavior.

Use the schema to check authored datasets. Its three width alternatives cover scales up to 26, 27 and 28 within the coefficient limit. Some validators round numbers before checking them. Pass the original JSON to the reader to verify exact precision and maximum nesting. Runtime resolution can recover valid parts of a document that fails a property check. The current screen determines which IDs, destinations, positions and widths are allowed.

## Exporting widths

[WEB-041](../sivas-web-requirements.md#feat-006--configuration-generation) uses the resolver's decision for the actual placement. Export preserves the requested percentage for a permitted deviation. A temporary bound and a resize prohibition have different effects.

| Example | Effective result | Export |
|---|---|---|
| Request 60% and move to a group capped at 50% with resizing allowed | 50% in the new group | Keep 60% and the move. |
| Request 40% on a 45% default and move to a group that prohibits resizing but accepts 45% | 45% in the new group | Keep the move and any winning order. Omit the denied width. |
| Request 40% and a prohibited move | 40% at home if permitted there | Keep 40% alone. Drop the move and its associated order. |
| Request the declared default or violate the source bounds or resize permission | Use the default subject to destination rules | Omit the width. |

Temporarily hidden authorized items keep their eligible preferences. Unauthorized items are excluded. Export leaves the working document and original import intact. If resizing is later allowed, the original request can become active again. Reopening an export that omitted it cannot restore it.

## Exporting orders

WEB-041 describes the current authorized layout. Export drops denied, blocked, out-of-range and losing slot requests. A resident requesting its declared slot keeps that reservation only if removing it would change placement. A winning explicit change of slot or an explicit position in a new container remains a preference. The replay must give the same placement on the same declarations.

WEB-043 preserves the original import separately. For example, when two fields request slot 2, removing the winner in a later declaration can make the original losing request valid. Reopening the exported JSON does not restore that losing request. Keep the source if later re-evaluation matters.

## Ordering options

**Decision** — One-based positions require no rank metadata or sibling references. The [framework comparison and visibility experiment](component-ordering.md) explain why the resolver assigns positions before filtering temporarily hidden fields. [EXP-003 Core](../experiments/EXP-003-core.md) verified slot preservation. [EXP-003 Blazor](../experiments/EXP-003-blazor.md) verified visibility and focus in Chrome.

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
