# JSON personalization format v1

**Agreed MVP format · 16 December 2026 · Q-007**

[JSON Schema](personalization-v1.schema.json) · [Compatibility rules](architecture.md#preference-compatibility) · [Web requirements](requirements.md)

One document applies to one screen selected by the host. [Screen-wide coordination](architecture.md#registration-and-rendering) matches each ID once across all sections. The required `version` is 1. The required `components` object maps stable field IDs to deviations from application defaults. Omit unchanged properties and empty field entries. Resolve each dataset against current defaults independently of the previous dataset.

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
| `widthPercent` | Percentage of the resolved container’s width, greater than 0 and at most 100. Apply the [v1 precision limit](#input-limits) and the field’s declared bounds. | Start with the current default and apply the [width precedence rules](#width-precedence). |
| `container` | ID of an existing permitted destination. | Use the current default container. |
| `order` | Integer from 1 through 2,147,483,647 requesting a one-based slot in the destination. | Keep the default relative order. Place incoming fields after the remaining local fields in free slots. |

## Input limits

- **Width precision.** The value must be exactly representable as a decimal with a 96-bit coefficient and a scale from 0 through 28. Equivalently, write it as `n / 10^s` with integer `n` from 1 through `79228162514264337593543950335` and integer `s` from 0 through 28. Trailing zeros and exponent notation do not change the value. For example, `1e-28` is valid and `1e-29` is too small. The reader rejects any width that would require rounding.
- **Order.** The largest encodable slot is `2147483647`. The reader rejects `2147483648` as an invalid property. A valid slot beyond the resolved group size instead produces `OrderOutOfRange` during placement.
- **Nesting.** Count the root object as depth 1. Each nested object or array adds one level, including inside unknown properties. Depth 64 is valid. At depth 65 the reader rejects the entire document with `InvalidDocument` and uses application defaults.

The [numeric publish probe](verification.md#numeric-and-trimming-probes) verifies these numeric limits in ordinary and fully trimmed .NET 10 consumers with the same public reader.

The [reader](../src/Sivas.Personalization.Core/PersonalizationJson.cs) compares names and IDs exactly, including case. It retains the original input in `SourceJson`.

- Malformed JSON, a non-object root, missing or repeated required keys or a non-object `components` yield `InvalidDocument`. A version other than numeric 1 yields `UnsupportedVersion`. Both outcomes use current defaults.
- A blank or duplicate field ID, non-object entry or empty entry yields `InvalidComponent`. Independent entries remain usable.
- A duplicate or invalid setting yields `InvalidProperty`. A container must be a nonblank string. A malformed container also suppresses its associated order (`DependentOrder`). A valid independent width still applies. Unknown names yield `UnknownProperty`.

## Resolving placement

Intersect inherited constraints. A veto wins over permission. Resize, reorder and receipt are permitted by default. Movement requires an explicit opt-in on the item or an ancestor, a destination allowed by every applicable `AllowedContainers` list, the same section and inbound permission. A destination cannot relax source restrictions. An omitted list imposes no extra restriction.

1. Start with current, authorized declarations. Omitted and unauthorized fields supply no slots. A temporarily hidden field that remains declared and authorized still counts.
2. Resolve permitted container changes within the original section. If a move is rejected, ignore its associated order and retain any valid independent width. If only reordering is prohibited, use the default incoming position.
3. Reserve [fixed resident slots](#fixed-residents) for anonymous items and named items that cannot reorder. Preserve their relative order when a smaller group requires compaction. Assign the remaining requested slots. Earlier declarations win ties. Report blocked, conflicting or out-of-range requests and ignore only the affected order. JSON key order never controls placement.
4. Fill open slots in sequence with the remaining local fields in default order, then incoming fields in declaration order.
5. Apply temporary visibility. Render only visible fields in the resolved sequence.

### Width precedence

Calculate the source outcome independently. Use a valid requested width when the source permits resizing. Otherwise keep the item’s declared default or its automatic component sizing. Report invalid or prohibited requests. If a move fails, apply this source outcome and ignore the order tied to the move.

For a proposed destination, intersect the original and destination ranges. Reject a move with no overlap. Select the applicable width below, then check whether it fits.

1. **A resize veto protects the declared default.** If the source or destination prohibits resizing, test the default against the intersection. Accept the move at that default if it fits. If the move succeeds, report any suppressed width override once. If fitting the default requires resizing, reject the move. A smaller requested width cannot bypass that veto.
2. **Resizing permitted.** For a numeric source outcome, use the nearest value in the intersection. Only the effective width changes. Resolve from the original inputs again when the restrictions change.
3. **Automatic sizing.** When the value to check is automatic, retain it if the destination adds no tighter bounds or if the component guarantees a range wholly within them through its declared bounds. Otherwise reject the move with a diagnostic. The resolved item carries the effective automatic minimum and maximum to the Blazor renderer. The field wrapper enforces them against its current container and keeps its intrinsic size within that range. The resolver never guesses a percentage from rendered pixels.

For a 75% default and an allowed 40% request, a destination capped at 50% with `CanResize=false` rejects the move. The item stays at 40% in its source. With a 45% default, the move succeeds at 45%.

### Fixed residents

An anonymous item and a named resident with effective `CanReorder=false` both reserve their original slots. Another request cannot displace them. When membership shrinks, keep fixed slots wherever possible and compact only as necessary without gaps or reversing fixed items.

An independently permitted move releases the resident’s old slot. An incoming item with reordering disabled has no reserved destination slot. Ignore its explicit order with a diagnostic and place it with the other unpositioned arrivals. With defaults A B C and B locked, C requesting slot 1 produces C B A.

## Worked cases

- **Reset.** `{"version":1,"components":{}}` restores current defaults.
- **Reorder.** With defaults `A B C D`, setting `"D": {"order": 2}` produces `A D B C`. Temporarily hiding A leaves `D B C`.
- **Collision.** If C and D both request slot 2, C wins by declaration order. The result is `A C B D` with a diagnostic for D.
- **Outdated layout.** If `shipping` no longer exists, `deliveryDate` keeps its default placement. If the destination is allowed but has only one slot after the move, keep the move and ignore the request for slot 2.
- **Partial failure.** For `{"widthPercent":150,"container":"shipping"}`, report the invalid width, retain the default width and honor a permitted move.

A full field reset clears that field’s requests and repairs the order of the group it left. Preserve unrelated preferences and check that export replays the same placement. One-based slots keep the requested position when neighbors change without requiring rank metadata or sibling references. The original comparison is in `mvp-01:docs/research/proposals/component-ordering.md`.

## Evolution

Add optional properties under version 1 only when older readers can safely ignore them. Within the [input limits](#input-limits), skip unknown properties with a diagnostic and leave the input intact. Change the version when an existing property changes meaning or ignoring a new property would change required behavior.

Use the schema to check authored datasets. Its three width alternatives cover scales up to 26, 27 and 28 within the coefficient limit. Some validators round numbers before checking them. Pass the original JSON to the reader to verify exact precision and maximum nesting. Runtime resolution can recover valid parts of a document that fails a property check. The current screen determines which IDs, destinations, positions and widths are allowed.

## Exporting widths

[WEB-041](requirements.md#configuration-generation) uses the resolver's decision for the actual placement. Export preserves the requested percentage for a permitted deviation. A temporary bound and a resize prohibition have different effects.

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
