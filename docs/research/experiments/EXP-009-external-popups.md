# EXP-009 · External popup ownership

**18 December 2026** · [Plan](../proposals/EXP-009-external-popups.md) · [Run instructions](../../../README.md#run-exp-009) · [Q-022](../open-questions.md#application-integration)

## Decision

**Keep the EXP-008 calendar exception.** One optional, vendor-independent configurator module protected both the DatePicker dialog and the filterable DropDown panel. Neither trial editor required JavaScript. Removing that module also removed protection during ordinary business Save and incoming layout delivery. The optional configurator alone cannot replace the [WEB-073 exception](EXP-008-radzen-integration.md#external-calendar-exception).

The prototype is isolated. The default configurator, Core, Blazor, Radzen integration library, JSON format and application input policy are unchanged. The two trial components exercise fixed settings and shared binding protection. They do not extend the supported Layer 3 API.

## What was compared

| Path | Configuration | Observed behavior |
|---|---|---|
| `/baseline` | EXP-008 calendar with its own module and the stock configurator | The calendar closed, stayed protected and reopened after exit. The existing EXP-008 suite covers the remaining baseline cases. |
| `/control` | Thin trial editors and stock configurator | Both detached popups still accepted events during preview when entry bypassed outside mouse-down dismissal. |
| `/`, `/lazy`, `/pair` | Approach A, generic protection in the optional configurator | Both controls closed and remained protected through entry and preview. Attachment after opening, keyboard use, search, on-demand reopening and independent forms passed. |
| `/plain` | Same trial editors without the add-on | Normal edits, submit and incoming layout delivery with popups closed worked. An open popup escaped the lock in both Save and layout delivery. |

**Approach B was unnecessary for dismissal.** Both tested controls handled a non-bubbling Escape event dispatched to their panel. Adding a callback to invoke `Close()` or `ClosePopup()` would still require an active caller. It cannot cover the missing configurator. No callback contract was introduced.

## Mechanism and boundaries

The [optional RCL](../../../experiments/EXP-009.Configurator/PopupActions.razor) supplies an actions fragment through the existing configurator template. The actions mount before layout entry. Selection tools mount too late. One connection per form reports its attachment through the owner's existing readiness API. The business guard alone decides when to lock. The editor sees neither business values nor vendor APIs.

The [module](../../../experiments/EXP-009.Configurator/PopupActions.razor.js) locates the following protected content in the standard form, follows `aria-haspopup` and `aria-controls`, and checks that the referenced role matches. The calendar references its dialog directly. The list references a nested listbox. The script protects the surrounding body child only after observing it leave that form or finding a search field that controls the same list. This second check fixed attachment when the list was already open.

When the form becomes inert or disabled, the module makes the associated panel inert before requesting dismissal. Capture handlers also check the lock synchronously because synthetic events can arrive before mutation observers run. Disposal releases owned state and removes listeners. The module preserves a pre-existing inert state. Filtering, parsing and validation remain outside the configurator.

### Why the add-on cannot replace the exception

The [reproductions](../../../checks/EXP-009/browser.cjs) deliberately bypass ordinary outside-click dismissal. They use the actual controls and the existing framework lock.

- **Paused Save.** The open calendar and list remained interactive. Shared binding protection rejected a late selection, keeping the draft and saved value unchanged. The DropDown nevertheless displayed South while the model still held North. The same Save with the generic guard attached closed the popup and retained the displayed value.
- **Incoming layout.** The runner activated a choice synchronously just after the browser acquired the lock. Both unprotected controls delivered the change to the draft. The date moved from 21 to 23 December and the carrier from North to South in separate cases. In one run the date edit deferred the layout. With the optional guard present, neither selection reached its target and the layout applied.
- **Startup failure.** The prototype holds a readiness veto when its module fails to connect. This also blocks Save until the add-on is withdrawn. The failure and recovery are tested. This coupling is an additional reason to keep the prototype experimental.

### Implementation effort

[Measured source and asset counts](../../../checks/EXP-009/dependencies.cjs) use nonblank lines including comments and gzip the checked-in JavaScript. The figures cover the attachment and guard only. They exclude the common framework, outer editor declarations, fixtures and vendor runtime.

| Implementation | Razor lines | JS lines | JS bytes | gzip bytes | Scope |
|---|---:|---:|---:|---:|---|
| EXP-008 DateInput | 26 | 67 | 3,696 | 1,319 | One connection per calendar |
| EXP-009 PopupActions | 65 | 111 | 5,008 | 1,743 | One connection per configured form |

The generic module adds 424 compressed bytes over the calendar module in this comparison. It shares one set of listeners across editors. A screen substitutes `PopupActions.Editor` for `SivasConfigurator.Default`. It supplies no popup IDs, registration callbacks or JS. The trial [date](../../../experiments/EXP-009/Components/TrialDate.razor) and [list](../../../experiments/EXP-009/Components/TrialList.razor) use the ordinary `SivasEditor` reservation and binding tracker.

## Verification

.NET SDK 10.0.400, Interactive Server, Radzen.Blazor 13.6.1 and Chrome 158.0.8127.91. The Release build completed with zero errors and warnings. All 66 Core checks passed. The existing graph, footprint and parameter checks, invalid-width compilation fixture and new optional library boundary check passed.

| Browser acceptance cases | Passed |
|---|---:|
| EXP-003, 004, 005 and 006 | 475 |
| EXP-007 baseline, variants and shared checks | 616 |
| EXP-008 and the architecture suite | 42 + 7 |
| EXP-009 | 35 |
| **Total** | **1,175** |

Count each case once per target. The two EXP-008 control observations, six EXP-009 gap reproductions and 18 EXP-007 comparison runs are separate. The existing `parameterParity` case initially inspected the formatted input before its render followed the model update. The test now waits for the expected input value and passed on rerun.

The [browser suite](../../../checks/EXP-009/browser.cjs) checks pointer, keyboard, synthetic and programmatic entry, event delivery at acquisition, Save, incoming layouts, Reset, resize, move, Save layout, Cancel, focus, isolation, removal, replacement, withdrawal, attachment, failure, filtering and reopening. The [boundary check](../../../checks/EXP-009/dependencies.cjs) verifies the compiled project graph, asset ownership and source separation.

## Limits and next step

These results apply to the standard `SivasForm` structure and tested Radzen settings. They rely on reliable ARIA ownership, a body-level popup, a compatible Escape handler and a stable form region following the actions. Shared portal roots, custom form structures, nested popups, other vendors, touch, assistive technology and production SIVAS workflows remain unverified.

[EXP-010](EXP-010-layout-readiness.md) demonstrated a safe point for incoming delivery when the application leaves editing. Continuously editable screens still need a reliable policy. Keep the existing safeguard until both ordinary Save and incoming delivery pass with no editor installed.
