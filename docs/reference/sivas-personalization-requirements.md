# Native SIVAS personalization requirements

**15 December 2026 · Parity target · Source and documentation review**

This specification defines what [SIVAS Web](../research/scope-and-architecture.md) must demonstrate to claim functional parity with the reviewed native SIVAS personalization features. The [research criteria](../research/acceptance-criteria.md) assess feasibility separately.

**The target is 100% of applicable native behaviors. Coverage has yet to be measured.** The 89 requirements below form the initial checklist. A passing resolver or a successful five-field retrofit establishes only part of the evidence. Neither a native reference session nor a native-to-Blazor comparison was run for this review.

## How to apply this specification

- Use the stable row IDs as traceability keys. Each row gives the operation, expected outcome and a reproducible check. Exercise every listed subcase. For an enabled action also test its disabled or restricted counterpart where applicable.
- For each row record the actual module, role, native build, control version, data and starting layout, action, native observation, Blazor observation and evidence link. Use **unverified**, **pass**, **fail**, **blocked** or **not applicable**. All rows start unverified. A partial result is not a pass.
- Report passes divided by applicable rows, with blocked and unverified rows still in the denominator. List exclusions with an explicit scope decision and evidence. A row marked **Decision** needs resolution before parity sign-off. An approved departure from native behavior remains visible as a deviation.
- Separately close the [coverage gaps](#coverage-gaps). Before claiming complete product coverage, reconcile the inventory with the target release, enabled modules, installed extensions and actual menus under representative permissions. Record newly discovered capabilities as additional rows. A complete score on a partial inventory cannot establish 100% product coverage.
- Preserve business effects and authorization throughout. Never turn administrative field settings, executable lookup definitions, rights or program logic into ordinary user preference values. Where a native rule conflicts with authorization, resolve the conflict explicitly.
- Use isolated fixtures for destructive or cross-owner cases. Exercise an ordinary user, a second user, a primary role and a permitted administrator. For persisted settings check immediate application, close/reopen, restart and another user's view. Distinguish a hidden control from a control the user may not access.

## Evidence boundaries

The reference is the local `sivas-standard` working tree on `feature/db-connection-pooling-architecture` at `16f12201046ba291ae3db39f13e259c92427497f`. The WPF project references DevExpress 25.2.8 packages (`B/Basis.csproj:25–26`). The vendor checks below also use the locally cached **25.2.8** layout assembly. Shared standard documentation comes from **main**. These sources may differ from a deployed customer release. No current Oracle contents or customer configurations were inspected.

[Source keys](#source-keys) identify paths and line numbers. Source shows implemented paths. Shared manuals describe intended workflows. Vendor capabilities marked **DX** require confirmation on an actual SIVAS screen. Developer options, dormant handlers and persisted properties alone do not prove a user command is exposed.

## Forms and runtime customization

| ID | Required behavior and acceptance check | Evidence |
|---|---|---|
| FM-01 | Compare default-schema and ordinary logins. Gate **Admin → Formular** and the toolbar equivalent by `IstAdmin`. Check **Ansicht setzen**, **Ansicht speichern** and **Ansicht wechseln** against the last focused form, then focus a grid. Confirm command availability and separately test effective permissions. | B/Application/SnfApplication.cs:890–895, R:509–512,605–660, RC:293, T:346–358, B/Controls/UserControls/Toolbar/SnfToolbarUserControl.xaml.cs:291, D:840–875,890–905 |
| FM-02 | Toggle customization in the focused block. Show the checked state. On exit retain the in-session change without an implicit save. Focus the first invalid editor or the first available nested editor. Repeat with two blocks. | D:840–875, C:865–869,905–950, B/Basisklassen/SnfUserControl.cs:176–195,1296–1299 |
| FM-03 | Make application-supplied available items identifiable even when initially absent. Place and remove a conditional field. Check translated label, tooltip, bindings, current visibility, combo choices and lookup refresh. Test a nondefault Disposition field and the signature history tooltip. | C:345–376,609–650, I:46–71,268–279, W/MainUserControl.xaml:59–81, manual `beschaffung/disposition.md:163–185`, `vertrieb/unterschriften.md:450` |
| FM-04 | Give new elements unique registered `CustomItem__` names within the user control. Switch between views with nested custom groups and colliding names, then return. Ensure cleanup on the switch path removes obsolete groups and leaves one registration per current element. | C:385–394,684–753, G:261–295, V:488–498 |
| FM-05 | Round-trip root and nested hierarchy, collapse, lock, item spacing, orientation, group view and stored size. Check header, selected tab and keep-selection-on-removal at root and names on nested groups. Compare actual nested header and selected-tab behavior. Explicit overrides omit those nested properties, padding and individual item labels. Current labels must survive a stale layout. | C:409–474, G:214–295,322–350, I:268–279 |
| FM-06 | Generate metadata-defined additional fields once before restore. Exercise date, decimal, J/N checkbox and fallback text. Place and reopen each. Check stable identity, read-only defaults, metadata label, tooltip and binding to the current record. | X:5–103, C:552–581,635–638 |
| FM-07 | Offer configured plugin instances for the matching control and layout as named locked groups. Add, remove, re-add and reopen. Check current-record initialization, load/save/delete/new callbacks and no duplicate toolbar or ribbon commands. | C:651–680,982–1112,1121–1167 |
| FM-08 | Offer active BI elements for the matching table when integration is enabled or forced. Check translated BI labels, framing and current record after placement. Repeat with integration disabled. | C:982–1112,1121–1167 |
| FM-09 | Initialize plugins, BI and extra fields before first automatic load. Discover visible plugins and run control checks afterwards. Suppress automatic restore at either parent or control level. Exercise an explicit default name with null owner, ordinary startup, repeated load and manual reload. | C:552–581,1221–1231, D:890–905, P:189–248 |
| FM-10 | Verify explicitly resizable groups, horizontal and vertical spacing settings, cached tab content, collapse controls and application-specific collapsed tab height. Test a locked group beside a resizable one. | C:409–417, G:178–199,316–350, 3-Programme/SivasRechte/SivasRechte/SivasRechte/UserControls/Main/MainUserControl.xaml:175–180 |

### DevExpress interaction checks

These are conditional requirements for host controls exposing the corresponding DevExpress feature. The default SIVAS form disables direct renaming. The comment at C:360 also mentions new items, but the adjacent assignment only sets renaming. Check actual controls and environment overrides before classifying creation as enabled or disabled.

| ID | Required behavior and acceptance check | Evidence |
|---|---|---|
| DX-01 | Select an item and its parent. Move a child forward and backward among siblings and attempt both boundaries. Drag within and between compatible groups. Check order, field/label association, validation, focus, selection and locked targets. | DX controller `MoveItem`, `MoveSelectionToParent`, `ProcessSelection`, C:357–376 |
| DX-02 | Hide and restore from Available Items, including a selection containing multiple items where offered. Reinsert at a different location. Disable item movement and available-item access independently. The effective available-items option depends on both flags. | DX `AllowAvailableItemsDuringCustomization`, `AllowItemMovingDuringCustomization`, controller `MoveItemsToAvailableItems`, C:609–680 |
| DX-03 | Resize and align within the parent where enabled. Compare ordinary sizing with customization sizing and confirm disabled operations stay unavailable. Test nested and locked groups and round-trip the result. | DX `AllowItemSizing`, `AllowItemSizingDuringCustomization`, G:178–199, vendor customization guide |
| DX-04 | Where the new-item menu is enabled, create a group box and a tabbed group, add an eligible child, change tabs and reopen. Compare disabled creation and locked containers. Test direct rename separately on the standard form and Menue360, which explicitly opts in. | DX controller `GetNewItemsInfo`, `AddNewItem`, C:360–376,684–753, MN/MainUserControl.xaml:735–742 |
| DX-05 | With the customization controller receiving keys, test Escape for parent selection, digits 0–9 for group item spacing and arrows for symmetric horizontal or vertical padding, clamped at zero. Repeat locked. Distinguish temporary padding from persisted spacing. Check F2 layout inspection only in an authorized native fixture. | DX controller `OnKeyDown`, `ChangeSelectedGroupPadding`, `SetSelectedGroupItemSpace`, C:421–454, G:214–258 |

## Named views

| ID | Required behavior and acceptance check | Evidence |
|---|---|---|
| NV-01 | Snapshot the focused form or grid with program, control, payload and active description. Open **Ansichten verwalten**. Check current-owner nonempty payloads sorted by description. Use the same name on another control and another program and confirm isolation. | C:1234–1261, GC:894–925, M/Main/MainUserControl.xaml:11–36, M/Main/MainViewModel.cs:129–181, V:265–325 |
| NV-02 | Allow New without a selection. Require a nonempty name and confirmation. Expose the Standard checkbox for menu creation only. Confirm overwrite and deletion of a selected entry. Cancel without changes. Refresh the list and active name after changes. Delete the active and last entries separately. | M/Neu/NeuUserControl.xaml.cs:75–150, M/Main/MainViewModel.cs:37–43, M/Main/MainUserControl.xaml.cs:63–206, C:1250–1257 |
| NV-03 | Normal named save replaces the exact owner/program/control/description and makes it default within that scope. Repeat with the same name. Compare the legacy direct save of literal `Standard`, which can leave other defaults. **Decision** for tied defaults. | P:46–94, M/Neu/NeuUserControl.xaml.cs:138–150, V:327–359 |
| NV-04 | On ordinary startup prefer the personal default name over the schema default. Resolve a nonempty personal payload before schema content. Test a reference with no payload, an override and a missing target. Missing content leaves the current layout unchanged. A successful restore sets the active name and raises the loaded event. | P:143–169,189–248, V:373–414,469–521 |
| NV-05 | In the switcher show owner labels and personal entries first, sorting within owner. Suppress empty payloads and duplicate names. Select the active item and suppress the empty popup. Contrast this list with the management list in NV-01. | V:432–447, H:288–319, RC:2016–2049 |
| NV-06 | **Decision.** Form ribbon and toolbar selection load with null owner and cleanup, refocus and commit the selected default name. Null owner resolves to schema only. Test a personal-only entry and a same-named personal/shared pair immediately and after restart. Compare with grid selection. Resolve owner handling and the hardcoded `SIVAS` versus configured schema before sign-off. | RC:2052–2076, TC:37–57, P:44,143–169,189–248, V:407–414,432–447 |
| NV-07 | Delete just the selected owner/program/control/name. Schema deletion also removes matching null-payload references. Preserve independently saved user copies. For the separate reset handler, confirm deletion of all personal names for this control and the restart notice. Verify whether the host exposes reset. | M/Main/MainUserControl.xaml.cs:63–126, P:348–367, D:907–928, V:570–580 |
| NV-08 | Read representative saved XML and stream layouts. The native writer prefers stream, then XML. The reader prefers XML, then stream. Compare resultant state and events. Test exact-key rename for integrations using it. A general rename command is unconfirmed. Byte-compatible interchange remains a separate decision. | V:265–325,469–521, P:329–346 |
| NV-09 | **Decision.** The manual describes new table views as initially shared. The normal manager passes the current user, while selection also includes shared schema entries. Save under a non-admin account, check another account and repeat as schema owner before defining publication rights. | U:621–643, M/Neu/NeuUserControl.xaml.cs:115–147, P:46–94, V:432–447 |

## Whole views

| ID | Required behavior and acceptance check | Evidence |
|---|---|---|
| WV-01 | Show **Gesamtansicht verwalten / wechseln** on participating forms. Open the manager from the main action. In the popup deduplicate property-backed names personal-first and preselect the current view. Test a nonparticipating form and an empty list. | R:416–437, B/Basisklassen/SnfUserControl.cs:1253–1256, D:877–888, H:322–345, V:450–463, RC:1982–2009 |
| WV-02 | Capture named form layouts, grids and annotated view-model properties together. For each filtered grid test Yes, No and Cancel. Yes temporarily opts into filter saving then restores the flag. No leaves the existing flag unchanged. Cancel before the manager opens must not write a partial view. | V:66–145 |
| WV-03 | With same-name child layouts, confirm replacement or retain existing children while saving missing children and properties. Child saves specify nondefault status. Check whether an overwritten default loses that status. Null properties remove their rows. Test no children, no annotated properties and all-null properties against save and discovery separately. | M/Main/MainViewModel.cs:129–154,185–212, P:74–94,172–187,459–496, V:450–463 |
| WV-04 | Restore forms before grids and then annotated properties in ascending load priority. Observe the loading flag during assignments. Exercise missing and empty values, declared defaults, enums, booleans, numbers and dates. Verify the active name and completion hook after dependent properties settle. | V:161–258 |
| WV-05 | **Decision.** Child controls load for the current user, properties for the supplied owner. A missing property set can fall back to the maximum owner name across users. Compare conflicting child layouts and missing properties with synthetic data. Require an explicit authorized owner policy before accepting a cross-owner result. | V:168–205, P:189–225 |
| WV-06 | On confirmed deletion remove property rows and all same-name children for that owner and form. For schema deletion check null-payload references. Preserve other names and actual personal payloads. | M/Main/MainUserControl.xaml.cs:69–88,110–126, P:431–457 |
| WV-07 | Launch TermVorrat with a whole view. Suppress automatic child loads until extra grid columns exist, then verify the callback and final initialization. Without the whole view, test `P_LAYOUT_BEZ` as both form and grid default. | W/MainUserControl.xaml:36,59–81, W/MainViewModel.cs:3045–3047,3140–3149, W/MainUserControl.xaml.cs:89–97,3357–3367 |

## Administrative field configuration

These settings can affect other users, business validation and editor behavior. Keep the **Feld setzen** administration workflow separate from editing a personal layout.

| ID | Required behavior and acceptance check | Evidence |
|---|---|---|
| FC-01 | Toggle **Admin → Feld setzen** separately from form customization. While rights, function-rights or help configuration is active, check exclusion. Mark eligible items, groups, tab and grid headers. Skip explicitly styled fields. On selection suspend the mode, open ItemKonfig, refresh metadata and restore the mode on return. | R:542–551, D:985–1004, K:122–170,296–348, A:199–300, B/Style/DX/Grid/GridColumn.xaml.cs:69–168 |
| FC-02 | Require form identity, element and type. Report missing parameters and close. Derive table and column for eligible mappings. Compare direct bindings, navigation paths, unbound fields, custom button editors, grid columns and group headers. | E/MainUserControl.xaml.cs:54–79,134–149, A:201–278,310–354, B/Style/DX/Grid/GridColumn.xaml.cs:81–144, K:945–963 |
| FC-03 | Configure field and label font family, size, style and weight separately. Change label text, foreground, background, alignment, casing and text line count. Apply, reopen and inspect both preview and target. Test a numeric grid column and a group as well as a form field. | E/MainUserControl.xaml:64–286, K:741–868,882–943 |
| FC-04 | Exercise mask type and mask, required state and message, always-editable flag, editable lookup text and single or multiple selection lookup definition. Check the real editor, required validation and lookup choices after reload. | E/MainUserControl.xaml:160–390, E/MainUserControl.xaml.cs:151–194, E/MainViewModel.cs:679–695, K:741–868, GC:687–792 |
| FC-05 | Test hyperlink rendering and preview, date double-click behavior and Teams activation and type. Repeat with caller options and integration disabled. | E/MainUserControl.xaml:184–221, E/MainViewModel.cs:115–155,197–223,305–310,346–481, K:741–868 |
| FC-06 | Apply the editor eligibility matrix below in both form and grid contexts. Check explicit unknown type and missing type independently. A missing type follows the native fallback for each predicate. | E/MainViewModel.cs:346–512, E/MainUserControl.xaml:64–221,291–386, 3-Programme/ItemKonfig/ItemKonfig/ItemKonfig/Start.cs:36–51 |
| FC-07 | Enable Apply for tracked changes. A changed lookup query triggers the restart notice. Verify persistence and cleared change tracking. Test closing without applying. Exercise Reset with untouched, fully configured and lookup-only, line-count-only or editability-only settings. **Decision** where the presence predicate omits a configured property. | E/MainUserControl.xaml.cs:74–149, E/MainViewModel.cs:517–672 |
| FC-08 | Resolve shared element settings by user control, element and type. Mapped mandatory state, message, label and lookup settings also use table and column. Prefer the element label and column lookup. Reset clears colors, deletes applicable element and mapped records, initializes defaults and saves. Compare two users and two screens sharing that column before and after reset. | F:61–135,201–301,316–330, E/MainViewModel.cs:517–672 |
| FC-09 | Apply settings before evaluating rights. Confirm explicit item invisibility and read-only rights precede program restrictions. Exercise program read-only with its exception group, always-editable, item, control and group flags, inherited group and tab rights when unconfigured, and ribbon lock. Move a restricted field into a permissive group and reopen. Confirm the application still enforces access. | I:316–329, G:362–376, K:666–734, Q:37–49,75–203,207–251 |

### Editor eligibility matrix for FC-06

The native predicates distinguish form items (`I`), grid columns (`G`) and layout groups (`L`). Use the caller's additional flags and mapping checks as well as these type tests.

| Setting | Type check to exercise |
|---|---|
| Font | Exclude SONSTIGE and a CHECK form item. Compare a grid CHECK. |
| Alignment | Also exclude ANZEIGE. |
| Casing | TEXT, BUTTON or unspecified. |
| Lines and link | TEXT or unspecified. Lines require a form item. Link requires the caller flag. |
| Teams | TEXT, COMBO, BUTTON or unspecified, subject to activation. |
| Mask | TEXT, ZAHL, DATE, BUTTON, SPIN or unspecified. Exclude groups. |
| Mandatory | Exclude SONSTIGE and check actual mapping constraints. |
| Lookup | Exclude CHECK, DATE, SPIN, SONSTIGE and ANZEIGE. Check caller permission. |
| Editable lookup text | Exclude CHECK, SPIN, SONSTIGE and ANZEIGE. Compare DATE separately. |

## Grid and table views

The manual describes available actions. Verify each on a supporting host, then save and reload to establish which settings persist. Do not infer persistence for every menu operation.

| ID | Required behavior and acceptance check | Evidence |
|---|---|---|
| GR-01 | Move and resize columns. Best-fit a column and all columns. Change parent bands where allowed. Test within a restricted band, out of it and into it via column and band targets. | U:783–832,923–935, TV:146–153, CL:290–338, GB:51–57 |
| GR-02 | Show the column and band chooser. Add, remove and reinsert individual columns and whole bands via selection and drag. Retain the application's current band caption when restoring an older view. | U:902–921, GB:62–69 |
| GR-03 | Fix a band or column left or right, scroll horizontally, then release it. Respect the configured availability of the fixing menu. | U:1041–1063, TV:184 |
| GR-04 | Toggle sort direction through the header, select ascending or descending and remove the sort through the context menu. Check order after reload. | U:834–856 |
| GR-05 | Group by column, show and hide the panel, drag to create or reorder levels, expand or collapse all and remove one or all levels. Verify column return after ungrouping. Exercise merged grouping where enabled. | U:860–900, TV:150–153,209 |
| GR-06 | Select calendar-week grouping for a supported date column. Check week and date range labels across a year boundary. Switch back to ordinary grouping and reload. | TV:549–592, CL:140–176,340–359, GC:285–320 |
| GR-07 | Show or hide the filter row and its operator selector. Enter criteria or select distinct values. Check starts-with for text/numeric input and equality for booleans. Inspect, suspend, reapply and clear the displayed filter. | U:937–993, TV:150,476–484 |
| GR-08 | Open the filter editor from the menu and existing filter. Start with AND. Add conditions, nested groups, OR, NOT AND, NOT OR and a supported custom expression. Compare matched rows. Independently open, use and close the table search field. | U:995–1039 |
| GR-09 | Where enabled, highlight cells by greater-than, less-than, between, equality, contained text or a custom condition. Test positive, negative and boundary values. | U:1065–1102, TV:207 |
| GR-10 | Apply configurable top and bottom counts, percentages and above or below average rules. Compare data bars, color scales and icon sets with edited value ranges. Check maximum and minimum assignments. | U:1104–1184 |
| GR-11 | Create, edit, navigate, enable, disable, retarget and delete rules. Switch cell versus entire-row scope. Clear one column or all columns without altering underlying data. | U:1186–1225 |
| GR-12 | Toggle per-column and fixed total areas independently. Exercise sum, minimum, maximum, count and average with applicable fields. Customize text and sequence, remove entries and restore visibility and position. Verify fixed-area count availability separately because the manual's detailed checklist differs from its overview. | U:1227–1350, TV:486–506, GC:324–345 |
| GR-13 | Change row height among automatic, fixed one, two or three lines and maximum two or three lines. Use multiline values and restore the saved choice. | U:1352–1362, TV:516–581, GC:1474–1482 |
| GR-14 | Toggle view selector and filter operator display. Verify both control preferences return on reload independent of the named layout. Check no-view and no-current-view states, empty popup and selector refresh. | TV:476–484,508–514, GC:90–166, VS:48–112,147–172 |
| GR-15 | Save through the grid manager and check before/after notifications, including the no-name response. Switch with the inline selector and ribbon. Use the actual user for resolution, mark the selected default, restore grid focus on the ribbon path and reopen. | GC:192–211,894–925, VS:127–172, RC:2089–2143 |
| GR-16 | On load test control and parent suppression, a named default and ordinary resolution. Save a filter string with opt-in on and off, including the whole-view prompt. The default flag is false. Verify totals and row height independently of filter saving. | GC:90–106,324–345,596–606,1464–1482, WV-02 |
| GR-17 | Save with an old column set, then add a column, remove another and change a band caption. Retain new columns, drop obsolete ones and check mapping to stable column and band identities. Include runtime-generated additional columns. | GC:9–10,662–688, GB:62–69, vendor grid guide |

## Ribbon, toolbar and menu

| ID | Required behavior and acceptance check | Evidence |
|---|---|---|
| RB-01 | Add an eligible command to personal Haupt favorites and remove it, including the last entry. Check compact presentation, checked state, duplicate prevention, forbidden actions and availability after reopening. Test context-menu favorites independently. | U:589–619, RC:53–158 |
| RB-02 | Keep the generic quick-access toolbar hidden and built-in customization disabled on the standard surfaces. Exercise SIVAS commands separately. Do not count the vendor's entire ribbon designer as a native entitlement. | RC:16, R:84, B/Controls/UserControls/Toolbar/SnfToolbarUserControl.xaml:79 |
| RB-03 | In the SIVAS ribbon configurator maintain named schemas. Move eligible commands between the available and target trees, create tabs and groups, rename, move up/down and reset. Verify target structure after save, reopen and delete. | RB/MainUserControl.xaml:38–66,156–170, RB/MainUserControl.xaml.cs:166–375,409–457, RB/MainViewModel.cs:141–183,233–384,418–567 |
| RB-04 | Assign users and roles to schemas. Try a principal already assigned elsewhere. Confirm the warning and check both cancel and accepted reassignment after refresh. | RB/MainUserControl.xaml.cs:425–457, RB/MainViewModel.cs:568–662 |
| RB-05 | Exercise a direct user assignment, a primary-role assignment and the schema Standard ribbon. **Decision.** A role assigned elsewhere may qualify for lookup yet yield no payload for this form. Test which program defaults appear. Check ribbon and toolbar, main and subcontrols, repeated groups, block identity and translated captions. | P:522–585, B/Environment/SnfApplicationCache.cs:300–370, RC:283–296,419–423,446–515, B/Controls/UserControls/Toolbar/SnfToolbarUserControl.xaml.cs:288–361 |
| RB-06 | Preserve application-supplied commands, including customer buttons, page/group/block mapping and size. Compare a newly added and a removed command under a saved schema with the unconfigured program. Verify permissions at invocation. | H:99–110,144–221, RC:446–515 |
| RB-07 | Test the separate resolution-based layout path for installations using it. Compare user, primary role, fallback and horizontal resolution. Verify command binding and size from a matched command. Confirm actual consumer before treating this path as active. | RP:27–120, H:13–97 |
| MN-01 | In Menue360 populate available menu groups with stable item identities and labels. Test the explicit rename and new-item settings, choose an existing named layout, switch default and reopen. Check assigned user, primary role and schema fallback independently of form views. | MN/MainUserControl.xaml:735–742, MN/MainUserControl.xaml.cs:323–362,434–519, P:250–328 |
| MN-02 | Assign and remove menu layouts. When a previous assignment exists, confirm or decline replacement and check affected defaults. Menu assignment alone must not grant a general form assignment. | MA/MainUserControl.xaml.cs:96–162, P:369–429, 3-Programme/SivasRechte/SivasRechte/SivasRechte/UserControls/Main/MainUserControl.xaml.cs:1603–1637 |

## Start page and personal workspace

The widget-based start page is documented from release 5000. Treat it as a different layout system from Menue360. Preserve these outcomes at the application level when evaluating the scope of a reusable personalization framework.

| ID | Required behavior and acceptance check | Evidence |
|---|---|---|
| ST-01 | Add and remove personal program favorites through menu commands and reorder favorites by dragging. Verify a second user retains their own list and unavailable programs remain protected. | S:37–71 |
| ST-02 | Enter edit mode, select and remove widgets, then confirm. Re-add a removed widget and restart. Released space becomes usable and the personal layout leaves role and global templates unchanged. | S:150–249, SM/Main/MainUserControl.xaml.cs:121–134 |
| ST-03 | Show eligible widgets with selection, description, documentation, BI identity and min/max footprint. Include SIVAS and DMS favorites, signatures, day overview, calendar, workflow favorites and the personnel widget where available from 5010. Test unavailable BI content and descriptions. | S:522–562, SM/Settings/SettingsUserControl.xaml:235–308, SM/Settings/SettingsUserControl.xaml.cs:549–570 |
| ST-04 | For new placement test the preferred span, reduction to minimum, first free row/column and a full grid. Reject insufficient space with a notice. During drag highlight valid positions, preserve the span, reject overlap or overflow and clear feedback on exit. | S:192–202,251–288, WG:104–126,247–334,403–464 |
| ST-05 | Grow and shrink along either axis within the widget's allowed dimensions. Check rightward and downward expansion first, then leftward and upward when blocked. Test a boundary and an occupied neighbor. Verify the adjusted origin and span survive reload. | S:294–346, WG:127–224, SM/Main/MainUserControl.xaml.cs:311–354 |
| ST-06 | Resolve personal `WidgetGrid/USERCONFIG`, then primary-role layout, then standard. A changed role template must not overwrite an existing personal layout. Check type, widget key, row, column, spans, staff panel and minimum viewport behavior on reload. | S:565–586, SM/Main/MainUserControl.xaml.cs:121–204,311–354,779–809 |
| ST-07 | Cancel reset and retain personal state. Confirm reset, delete the personal layout, reload the role or standard layout and refresh widget selection without duplicating the staff panel. | S:588–616, SM/Settings/SettingsUserControl.xaml.cs:572–604 |
| ST-08 | As administrator load, edit, reuse and save a template to one or multiple roles. Test replacing an existing target and signing in with and without a personal override. Confirm actual access enforcement on the deployed version. | S:772–818, SM/Settings/LayoutVerwaltung/LayoutVerwaltungUserControl.xaml.cs:92–149 |
| ST-09 | Check company image, logo and accent configuration separately from personal preferences. Publish eligible BI tables, charts and KPIs, check the KPI tile prerequisite and verify visibility for permitted and excluded users. | S:820–906 |
| ST-10 | Update a personal profile picture through crop, copy, paste, remove, file load and save. Switch picture, birthday and anniversary sharing independently. Verify another account sees only released details. Select and deselect team members and sign in again. | S:348–435, SM/Settings/SettingsUserControl.xaml:38–106,195–201 |
| ST-11 | Select light/dark presentation and background color. Reopen multiple modules and sign in again. Configure the reminder dialog and interval and test against an existing reminder. | S:437–514, SM/Settings/SettingsUserControl.xaml:195–220 |
| WS-01 | Save open modules with size and position for the current user and computer. Exercise multiple screens and included pinned windows. Reject saving from a pinned module. Overwrite the arrangement, switch machines and delete the saved workspace from start settings. | U:766–781 |
| WS-02 | Detach a pinnable secondary module. Toggle foreground fixation separately from freezing data. Change the source selection with updates frozen, then resume synchronization. Verify indicator states. | U:1878–1913 |
| WS-03 | Persist suppression only for eligible messages. Reinvoke, inspect the user's suppressed list and restore the dialog. Confirm the second user's choices did not change. | U:713–725 |
| WS-04 | Change the filter-tree font toggle and verify restoration. For a program with locking enabled and write access, test saved-per-user locking versus configured initialization and hidden controls. A layout must never expand edit rights. | B/Controls/UserControls/SnfTree/SnfFilterTree.xaml.cs:231,1090–1099, RC:360–395, B/Hilfsfunktionen/SnfHelper.cs:383–407,517–539 |
| WS-05 | Star and unstar standard and advanced search results. Compare quick access in search history/favorites and the module ribbon. Check recent searches and display options separately. | U:459–485,548–564 |
| WS-06 | Save advanced search parameters under a name. Test private and public visibility, favorites, quick-access exclusion, notes, reopening for editing and deletion. Check another account's access. Saved searches and saved grid views have separate identities. | U:487–546 |

## Application-specific integration cases

Exercise these as well as the generic forms. Each demonstrates a different host dependency.

| ID | Required behavior and acceptance check | Evidence |
|---|---|---|
| AP-01 | Defer grid restoration in FpTerminliste until the program invokes it. Verify the resulting columns on both load paths. | FP/MainUserControl.xaml:254, FP/MainUserControl.xaml.cs:2011,2229 |
| AP-02 | In EdmDok change selected folders with different stored layouts. Check folder assignment, cached defaults, explicit save/load and a folder without a layout. | ED/DokLayoutVerwaltung.cs:17–143, ED/MainUserControl.xaml.cs:3007,3276,4350 |
| AP-03 | In CrmPortal switch master panels. Check the user layout, schema fallback and no-fallback case. When neither exists retain the previous columns and clear sorting and filters. | CRM/MainUserControl.xaml.cs:2630,3553–3595 |
| AP-04 | In BdeManStandard apply a supplied form payload with and without its separate grid payload. Exercise the fallback path and the tile view. | BD/Main/MainUserControl.xaml.cs:737–766, BD/TileAnsicht/TileAnsichtUserControl.xaml.cs:739–740 |
| AP-05 | In Analyzer compare new and existing dashboard edit state, loaded layout content and the archive guard. Confirm which editing commands are exposed with actual permissions. | 3-Programme/Analyzer/Analyzer/Visualisierungsobjekte/DashboardUserControl.xaml.cs:295–393,632–643 |
| AP-06 | Trace a participating dock manager with child panels. Compare save enabled and disabled. A full serializer mode and a save flag exist, while the generic direct traversal explicitly selects layouts and grids. Confirm a live save caller before requiring automatic dock persistence. | B/Controls/ExpandedControls/Docking/SnfDockLayoutManager.cs:3–15, V:307–359 |

## Coverage gaps

1. **Native qualification.** Run each row against an agreed native release and with its actual host configuration. Capture the full popup and command inventory, including context-specific restrictions. Check tab conversion, ungrouping, size reset, undo, keyboard shortcuts, popup validation and any suppressed commands. They remain open where only generic vendor support or partial code paths exist.
2. **Ownership and integrity.** Resolve NV-03, NV-06, NV-09, WV-05, FC-07 and RB-05 with application owners. Test malformed, stale and colliding identities, absent plugins, invalid property conversion, interrupted saves, rollback and stale caches. Record observed recovery and any required safety changes. No production data was queried or changed.
3. **Application inventory.** Review remaining module-specific handlers, alternate menus, customer plugins, deployment overrides and docking consumers. Traced examples establish distinct cases but do not exhaust individual applications or all controls DevExpress sells.
4. **Target evidence.** [EXP-001](../research/experiments/EXP-001-dataset-switching.md) and [EXP-002](../research/experiments/EXP-002-existing-form-integration.md) support evaluating sizing, visibility constraints, draft retention and tab order. They do not prove native equivalence for any complete row. Compare native and Blazor outcomes before marking a pass. Track integration cost and performance under the separate [feasibility plan](../research/verification-plan.md).

## Source keys

Paths below are relative to the native checkout unless marked as manuals. Expand a leading `B/` against B. Numbers after a path identify source lines in the reference snapshot. The shared manual root is `\\140.147.2.5\release_staende\ai-knowledge\docs\content\sivas-docs\standard`.

| Key | File or directory |
|---|---|
| B | `5-Core/Basis/Basis` |
| C | `B/Controls/ExpandedControls/LayoutControl/SnfLayoutControl.cs` |
| G | `B/Controls/ExpandedControls/LayoutControl/SnfLayoutGroup.cs` |
| I | `B/Controls/ExpandedControls/LayoutControl/SnfLayoutItem.cs` |
| X | `B/Controls/ExpandedControls/LayoutControl/SnfLayoutControlExtensions.cs` |
| V | `B/Frontend/SnfLayoutVerwalten.cs` |
| D | `B/Commands/SnfDefaultDelegateCommands.cs` |
| R | `B/Controls/UserControls/Ribbon/SnfRibbonUserControl.xaml` |
| RC | `B/Controls/UserControls/Ribbon/SnfRibbonUserControl.xaml.cs` |
| H | `B/Controls/UserControls/Ribbon/SnfRibbonHelper.cs` |
| T | `B/Style/DX/Ribbon/RibbonToolbarItems.xaml` |
| TC | `B/Style/DX/Ribbon/RibbonToolbarItems.xaml.cs` |
| K | `B/Controls/UserControls/Konfiguration/SnfKonfigHelper.cs` |
| A | `B/Controls/UserControls/Konfiguration/Adorner/KonfigAdorner.cs` |
| Q | `B/Hilfsfunktionen/SnfReadOnlyHelper.cs` |
| GC | `B/Controls/ExpandedControls/Grid/SnfGridControl.cs` |
| CL | `B/Controls/ExpandedControls/Grid/SnfGridColumn.cs` |
| GB | `B/Controls/ExpandedControls/Grid/SnfGridControlBand.cs` |
| TV | `B/Controls/ExpandedControls/Grid/SnfTableView.cs` |
| VS | `B/Controls/UserControls/Grid/SnfGridSichtenauswahl.cs` |
| M | `3-Programme/LayoutVerwalten/LayoutVerwalten/LayoutVerwalten/UserControls` |
| E | `3-Programme/ItemKonfig/ItemKonfig/ItemKonfig/UserControls/Main` |
| W | `3-Programme/TermVorrat/TermVorrat/TermVorrat/UserControls/Main` |
| RB | `3-Programme/SivasRibbonKonfig/SivasRibbonKonfig/SivasRibbonKonfig/UserControls/Main` |
| SM | `3-Programme/SivasMenu/SivasMenu/SivasMenu/UserControls` |
| MN | `3-Programme/Menue360/Menue360/Menue360/UserControls/Main` |
| MA | `3-Programme/Menue360LayoutZuweisung/Menue360LayoutZuweisung/Menue360LayoutZuweisung/UserControls/Main` |
| P | `1-Datenbank/4-Package/sivas_layout_verwalten.pck` |
| F | `1-Datenbank/4-Package/sivas_item_konfig_pck.pck` |
| RP | `1-Datenbank/4-Package/sivas_ribbon.pck` |
| U | Shared manual `allgemein/allgemeine-bedienung.md` |
| S | Shared manual `startseite/programmdokumentation-sivas-startseite.md` |
| FP | `3-Programme/FpTerminliste/FpTerminliste/FpTerminliste/UserControls/Main` |
| ED | `3-Programme/EdmDok/EdmDok/EdmDok/UserControls/Main` |
| CRM | `3-Programme/CrmPortal/CrmPortal/CrmPortal/UserControls/Main` |
| BD | `3-Programme/BdeManStandard/BdeManStandard/BdeManStandard/UserControls` |
| WG | `B/Controls/ExpandedControls/Widget/SnfWidgetGrid.cs` |

**DX** means `DevExpress.Xpf.LayoutControl.v25.2.dll` from local `devexpress.wpf.layoutcontrol/25.2.8/lib/net8.0-windows`. Members refer to `LayoutControl` and `LayoutControlCustomizationController`. Compare the vendor's [available items guide for 25.2](https://docs.devexpress.com/WPF/9253/controls-and-libraries/layout-management/tile-and-layout/layout-and-data-layout-controls/available-items-list?v=25.2) with the effective host flags. The [grid persistence guide for 25.2](https://docs.devexpress.com/WPF/6797/controls-and-libraries/data-grid/miscellaneous/save-and-restore-layout?v=25.2) describes vendor options. The [customization overview for 26.2](https://docs.devexpress.com/WPF/8154/controls-and-libraries/layout-management/tile-and-layout/layout-and-data-layout-controls/customization-mode?v=26.2) supplies interaction examples only. Version-specific claims must be checked against the installed 25.2.8 components.
