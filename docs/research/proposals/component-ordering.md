# Component ordering research

**16 December 2026 · [Q-007](../open-questions.md#core-contract) · MVP decision recorded**

How should a layout that stores [only deviations](../scope-and-architecture.md#preference-format) express a move? A number can mean a destination slot, a sorting priority or an index in a complete saved sequence. These meanings give different results when only one component has an override.

## How other frameworks handle order

| System | Observed behavior | Relevance to SIVAS Web |
|---|---|---|
| [SAPUI5 move handler](https://help.sap.com/docs/ABAP_PLATFORM_NEW/468a97775123488ab3345a0c48cadd8f/bf0f74dc55854b7abaddc31629339daa.html) | The change identifies the moved control, source and destination parents and aggregations, and indexes at both ends. | A destination index makes sense within a particular parent. This describes a move operation. It leaves the representation of our final layout open. |
| [Firefox CustomizableUI](https://source.firefox.dev/docs/browser/components/customizableui/docs/customizableui.html) | Widgets move by ID, area and position. Firefox retains placement information for widgets marked unavailable so they can return. | Separate a temporary absence from a permanent removal. |
| [Radzen Blazor DataGrid](https://github.com/radzenhq/radzen-blazor/blob/master/Radzen.Blazor/RadzenDataGrid.razor.cs) | On a column drag, the grid inserts the column and reindexes the sequence. It saves [column settings](https://blazor.radzen.com/docs/api/Radzen.DataGridColumnSettings) and matches them on restore by UniqueID, then by property. | Renumbering all columns supplies information that a single saved override does not carry. This describes the upstream source reviewed here, independent of the archived demo version. |
| [DevExpress Blazor Grid](https://docs.devexpress.com/Blazor/DevExpress.Blazor.DxGridColumn.VisibleIndex) | Within a zone, explicitly indexed columns sort first. Unset or negative indexes follow in markup order. Visibility does not change the stored index. | Giving D the only explicit index of 2 in A B C D places it first in its zone. SIVAS needs an explicit rule if 2 means the second slot. |
| [Telerik Blazor Grid](https://www.telerik.com/blazor-ui/documentation/components/grid/state) | The vendor warns that changing column count or declaration order can break restoration. It recommends retaining declared columns when toggling visibility. | Test changes to declarations separately from visibility changes. |
| [AG Grid state](https://www.ag-grid.com/javascript-data-grid/column-state/) | A sequence of column IDs can apply an order. With [maintainColumnOrder](https://www.ag-grid.com/javascript-data-grid/column-updating-definitions/), matched columns retain their places on definition updates. New ordinary columns generally join the end of their group or grid. | An ordered ID list is a practical snapshot. It needs a merge rule for new fields and can repeat unchanged defaults. |
| [Adobe Commerce layout](https://developer.adobe.com/commerce/frontend-core/guide/layouts/xml-instructions) | Sibling names support relative placement. A reference outside the parent leaves placement underdetermined. | A sibling reference needs an explicit fallback when the target disappears or moves. |
| [Figma’s published design](https://www.figma.com/blog/realtime-editing-of-ordered-sequences/) | Each child has a fractional rank. Inserting a child between two others uses a rank between theirs. | Useful for frequent collaborative insertions. It requires an ordering key for every sibling, which adds work when defaults come from markup. |

## Visibility experiment

Starting with `A B C D`, place D in slot 2 to get `A D B C`. Now hide A without changing the declared form.

| Policy | Visible result | Consequence |
|---|---|---|
| Assign slots first, then hide A | `D B C` | D stays ahead of B. |
| Hide A first, then assign visible slot 2 | `B D C` | D and B swap even though neither was hidden. |

**Small model calculation.** Start each case from the same four fields. Move one field to any other one-based slot, then hide one of the three other fields. Compare the two policies above. For each move remove the moving field and insert it at the requested final slot. If a slot is out of range, ignore that request and keep the remaining declaration order.

| Requested slot | Cases | Different visible sequences |
|---|---:|---:|
| 1 | 9 | 0 |
| 2 | 9 | 3 |
| 3 | 9 | 6 |
| 4 | 9 | 8 |

In 9 of the 27 cases where the slot still existed, the policies differed. Slot 4 became invalid in all nine remaining cases, so those results depend on the out-of-range policy. These counts describe the enumerated inputs only. Actual usage and browser behavior remain unmeasured. Multiple moves, locks and cross-container effects still need [EXP-003](../verification-plan.md).

## Decision for the MVP

Keep stable field IDs and request a one-based slot in the resolved destination. Apply the [ordering rules](personalization-v1.md#resolving-placement) before filtering temporarily hidden fields that remain part of the authorized layout. Never render a hidden field for ordering purposes. If the application omits a field entirely, it supplies no slot. Continue to apply the [compatibility rules](../scope-and-architecture.md#preference-compatibility).

This favors keeping unaffected fields in the same relative order when visibility changes. A permanently inserted field can still change the neighbors of a numbered slot. If D must always appear immediately before B, a sibling reference describes that intent better.

For future editing, distinguish a new move from a conflicting dataset. If D moves to 2 and then C moves to 2, the final sequence is `A C D B`. One representation is `C = 2, D = 3`. Saving both as 2 would lose the sequence of moves. Check that reapplying the saved deviations reproduces the intended order before adding persistence.
