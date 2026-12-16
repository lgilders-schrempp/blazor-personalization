# Functional specification — Blazor UI personalization

**Status** · Initial draft v0.1  
**Scope** · Component-library-independent UI personalization for Blazor applications

## 1. Objective

Allow users to adapt existing application screens to their workflows within developer-defined boundaries. Developers should be able to enable personalization incrementally, with minimal changes to existing markup and without introducing a dependency on a particular component vendor.

## 2. Design principles

- **Opt in.** Existing screens and elements retain their behavior until explicitly enabled.
- **Developer control.** Developers specify which changes users may make and under what conditions.
- **Component-library independence.** Personalization operates on logical elements and containers.
- **Declarative configuration.** Keep capabilities and constraints close to the UI definitions.
- **Recoverability.** Users can restore current application defaults.
- **Incremental adoption.** A single field, section or entire screen can participate.
- **Business logic preservation.** Personalization cannot override application behavior, validation or authorization.
- **Minimal integration overhead.** Common operations should require little additional markup.

## 3. Terminology

| Term | Definition |
|---|---|
| Personalization manager | Coordinates discovery, editing, application and persistence of preferences |
| Scope | Independently identifiable and configurable UI area |
| Container | Element responsible for arranging its children |
| Item | Individually personalizable UI element |
| Capability | Operation an element supports |
| Constraint | Restriction on a capability |
| Definition | Developer-provided description of an element |
| Preference | Persisted modification to an element |
| Effective layout | Result of applying valid preferences to current definitions |
| Personalization mode | Interactive editing state of the application |

## 4. Functional model

The manager operates on a logical hierarchy of scopes, containers and items. A container can itself be a personalizable item in a parent container.

```text
Application
└── Customer details                         Scope
    ├── Toolbar                             Container
    │   ├── Save                            Item
    │   └── Export                          Item
    ├── General information                 Container / Item
    │   ├── Customer number                 Item
    │   ├── Name                            Item
    │   └── Address                         Item
    └── Contact information                 Container / Item
        ├── Telephone                       Item
        ├── Email                           Item
        └── Fax                             Item
```

A field, its label and its validation message should move together as one logical item.

## 5. Developer integration

### 5.1 Personalization scopes

Developers shall be able to define independently configurable UI areas using stable identifiers. A scope may represent a page, dialog, dashboard, reusable form or independently configurable section. Nested scopes shall support independent configuration.

All API examples in this draft are illustrative.

```razor
<PersonalizationScope Id="Customer.Details">
    @* Existing application content *@
</PersonalizationScope>
```

### 5.2 Personalizable elements

Developers shall be able to associate metadata with existing UI elements. The prototype should evaluate three approaches, prioritizing reliable Blazor-native integration.

**Declarative component wrapper**

```razor
<PersonalizationItem Id="CustomerName"
                     Movable
                     Resizable
                     MinSpan="3"
                     MaxSpan="12">
    <RadzenTextBox @bind-Value="Customer.Name" />
</PersonalizationItem>
```

**Class-based annotation**

```razor
<div class="p-item p-movable p-resizable"
     data-p-id="CustomerName"
     data-p-min-span="3">
    <RadzenTextBox @bind-Value="Customer.Name" />
</div>
```

**Strongly typed configuration**

```csharp
[Personalizable(
    Movable = true,
    Resizable = true,
    Hideable = false)]
public string Name { get; set; }
```

Support class-based annotations where their behavior can be guaranteed without interfering with Blazor rendering. The prototype shall identify operations requiring explicit Blazor integration.

### 5.3 Element identification

Every persisted item shall have a stable identifier unique within its scope. Identifiers shall survive changes to display labels, language, vendor and position. Reusable components shall support distinct identities in different contexts.

Missing or duplicate identifiers shall produce developer diagnostics. The manager shall skip ambiguous preferences.

## 6. Personalization capabilities

Developers shall explicitly enable each capability. Resetting an existing preference is available by default.

| Capability | Description | Priority |
|---|---|---|
| `Hideable` | Hide and restore an element | MVP |
| `Movable` | Change position within a container | MVP |
| `Resizable` | Change allocated layout space | MVP |
| `Resettable` | Restore an element's default configuration | MVP |
| `Transferable` | Move between compatible containers | Later |
| `Renamable` | Override the displayed label | Later |
| `Collapsible` | Collapse or expand a section | Later |
| `Pinnable` | Keep an element in a designated position | Later |
| `Groupable` | Create or modify logical groups | Later |
| `Styleable` | Modify approved visual properties | Later |

## 7. Constraints

### 7.1 Element constraints

Developers shall be able to restrict permitted values and operations.

| Constraint | Example |
|---|---|
| Minimum width | 3 grid columns |
| Maximum width | 12 grid columns |
| Minimum height | 100 px |
| Maximum height | 400 px |
| Allowed containers | General, Contact |
| Fixed position | First item |
| Mandatory visibility | Always visible while applicable |
| Allowed resize increments | 1 grid column |
| Allowed operations | Move and resize only |

### 7.2 Container constraints

Containers define available columns, permitted child types, maximum child count, accepted incoming elements, movement directions, gap handling, reordering and nesting rules. Each constraint applies when the related capability is supported.

### 7.3 Dynamic constraints

Capabilities may depend on application state.

```razor
<PersonalizationItem Id="TaxNumber"
                     Hideable="@(!Customer.RequiresTaxNumber)">
    <RadzenTextBox @bind-Value="Customer.TaxNumber" />
</PersonalizationItem>
```

Reevaluate saved preferences when applying them and when relevant constraints change. If a customer requires a tax number, the field must remain visible even if the user previously hid it. Retain the preference so it can apply again when permitted.

### 7.4 Constraint precedence

Apply the following precedence from highest to lowest.

1. Application authorization and business rules.
2. Developer-defined constraints.
3. Administrative restrictions, when supported.
4. User preferences.
5. Default layout values.

Lower-priority configuration cannot relax higher-priority restrictions.

## 8. Layout management

### 8.1 Supported layout types

| Layout | Operations | Priority |
|---|---|---|
| Vertical stack | Reorder, hide | MVP |
| Horizontal stack | Reorder, hide | MVP |
| Responsive grid | Reorder, resize, hide | MVP |
| Dashboard | Reposition, resize | Later |
| Tabs | Reorder, hide | Later |
| Toolbar | Reorder, hide | Later |
| DataGrid columns | Reorder, resize, hide | Later |
| Free positioning | Absolute positioning | Out of scope |

### 8.2 Responsive layouts

The system shall preserve responsive behavior. The initial grid shall support relative sizing through configurable column spans.

```text
Default layout — 12 columns

┌───────────────────────┬───────────────────────┐
│ Name              6   │ Street            6   │
├───────────┬───────────┴───────────────────────┤
│ ZIP   3   │ City                          9   │
└───────────┴───────────────────────────────────┘

Personalized layout

┌───────────────────────────────────────────────┐
│ Name                                     12   │
├───────────────────────────────────────────────┤
│ Street                                   12   │
├───────────────┬───────────────────────────────┤
│ ZIP       4   │ City                      8   │
└───────────────┴───────────────────────────────┘
```

Resolve preferences according to available space and current constraints. Breakpoint-specific personalization is deferred.

## 9. Personalization mode

### 9.1 Activation

Applications shall be able to activate and deactivate personalization programmatically or through a shared UI command. Activation shall identify participating elements, display available operations, preserve the current configuration, create a temporary editing session and prevent unintended business actions.

### 9.2 User interface

```text
┌─────────────────────────────────────────────────────────────┐
│ Personalization        Undo  Redo  Reset    Cancel    Save │
├──────────────────────────────────────┬──────────────────────┤
│                                      │ Properties           │
│  Customer details                    │                      │
│                                      │ Customer name        │
│  ┌────────────────────────────────┐  │                      │
│  │ Customer name                  │  │ Visible       Locked │
│  │ [ Example GmbH              ]  │  │ Width         6 / 12 │
│  └───────────────────────────────◢┘  │ Position      2      │
│                                      │                      │
│  ┌───────────────┐ ┌──────────────┐  │ Reset element        │
│  │ Street        │ │ City         │  │                      │
│  │ [           ] │ │ [          ] │  ├──────────────────────┤
│  └──────────────◢┘ └─────────────◢┘  │ Hidden elements      │
│                                      │ + Fax                │
│                                      │ + Website            │
└──────────────────────────────────────┴──────────────────────┘
```

### 9.3 Editing operations

| Operation | Expected behavior |
|---|---|
| Select | Highlight the element and display its properties |
| Move | Preview and apply a valid new position |
| Resize | Preview and apply a permitted size |
| Hide | Remove an element from the visible layout |
| Restore | Make a previously hidden element visible |
| Undo | Revert the most recent editing operation |
| Redo | Reapply a reverted operation |
| Reset element | Remove preferences for the selected element |
| Reset scope | Remove all preferences for the active scope |
| Cancel | Discard unsaved modifications |
| Save | Validate and persist modifications |

### 9.4 Interaction feedback

Visually distinguish selected elements, drag and resize handles, valid and invalid drop targets, locked elements, hidden elements and unsaved changes. Omit unavailable operations or disable them with an explanation.

### 9.5 Accessibility

Provide keyboard-accessible alternatives for moving, resizing, hiding and restoring elements. The effective layout shall preserve meaningful focus and reading order.

## 10. Persistence

### 10.1 Storage abstraction

The core defines the storage contract and the application selects an interchangeable provider (section 12.1). Candidates include in-memory storage, browser local storage, server-side databases and application-specific services. The personalization logic shall remain independent of the selected technology.

### 10.2 Persisted information

Persist only deviations from applicable defaults, together with the scope and schema version.

```json
{
  "schemaVersion": 1,
  "scope": "Customer.Details",
  "items": {
    "CustomerName": {
      "span": 12
    },
    "City": {
      "order": 20,
      "span": 8
    },
    "Fax": {
      "visible": false
    }
  }
}
```

Component implementations, business rules, validation, permissions, capabilities, constraints, data bindings and executable expressions remain under application control.

### 10.3 Configuration ownership

The initial implementation shall support individual user preferences. The architecture should accommodate additional configuration levels.

```text
Developer defaults
        ↓
Application / customer defaults
        ↓
Role-specific defaults
        ↓
User preferences
        ↓
Validation against current constraints
        ↓
Effective layout
```

Administrative and role-specific configuration are outside the MVP.

### 10.4 Application updates

| Application change | Expected behavior |
|---|---|
| New element | Use its current default configuration |
| Removed element | Ignore obsolete preferences |
| Changed default | Apply the new default to unmodified properties |
| Changed constraint | Revalidate affected preferences |
| Changed component library | Retain compatible preferences |
| Renamed identifier | Apply an explicit migration when available or use defaults |
| Invalid configuration | Recover using valid preferences and defaults |
| Incompatible schema | Migrate when supported or safely fall back |

Invalid personalization shall never make an application screen unusable.

## 11. Runtime behavior

### 11.1 Normal rendering

1. Resolve the active personalization scope.
2. Load applicable preferences.
3. Resolve element definitions.
4. Evaluate current constraints.
5. Calculate the effective layout.
6. Render the personalized interface through Blazor.

### 11.2 Editing session

```text
Normal operation
       │
       ▼
Enter personalization mode
       │
       ▼
Create working configuration
       │
       ▼
Edit ──► Validate ──► Preview
 ▲                       │
 └───────────────────────┘
       │
       ├── Save ───► Persist configuration
       │
       └── Cancel ─► Restore previous configuration

Both paths return to normal operation.
```

### 11.3 Component state

Personalization shall preserve application data and bound model values. Account for unsaved form values, validation state, conditional rendering, rerendering, component disposal, focus and dynamically added or removed elements. Restrict operations that cannot safely preserve required application state.

## 12. Layered architecture

The four layers below describe responsibilities and dependencies. They can share an assembly until reuse or dependency isolation justifies separate packages.

| Layer | Responsibilities |
|---|---|
| 1. Framework-agnostic personalization core | Define the versioned preference format, serialize and deserialize preferences, and expose storage contracts. Evaluate constraints, resolve the effective layout and apply editing operations in plain .NET. |
| 2. Component-library-agnostic Blazor framework | Register scopes, containers and items. Manage editing sessions, render the effective layout and provide the editor, keyboard controls and browser interactions. |
| 3. Component-library integration (optional) | Map vendor-specific parameters, events and layout behavior to the Blazor framework's item and container contracts. Isolate each vendor's implementation. |
| 4. Application | Define screens, stable identifiers, defaults, capabilities and business constraints. Enforce authorization and validation, select integrations and configure the storage provider. |

The core has no dependency on Blazor, browser APIs or component libraries. The Blazor framework depends on the core. Applications can use the Blazor framework directly for plain HTML and generic wrappers, adding a library integration only where needed.

### 12.1 Serialization and storage

The core owns the schema in section 10.2. Preferences identify logical items and properties, never vendor types or component parameters. For example, replacing a Radzen input with a MudBlazor input preserves its saved grid span when the item identifier and layout constraints remain compatible.

Storage providers implement the core contract. The MVP uses browser local storage. Changing the provider shall require no changes to the layout resolver or component integrations.

### 12.2 Blazor rendering and JavaScript interoperability

The Blazor framework translates registered elements into core definitions and renders the resolved layout. JavaScript may handle pointer interactions, element measurement, drag and resize previews, selection overlays and browser-specific functionality. Blazor shall own structural changes to the rendered component hierarchy.

### 12.3 Component-library integration

For Radzen and other component libraries, prefer public parameters, events and extension points. Where these are insufficient, evaluate component inheritance and overrides or a specialized wrapper. Preserve the existing component API where practical to minimize markup changes.

If a required behavior cannot be implemented reliably through those mechanisms, consider a narrowly scoped fork of the affected component. Keep the fork in the vendor integration and document the upstream version, changes and upgrade checks.

Specialized controls such as Radzen DataGrid columns, MudBlazor tab panels and DevExpress toolbar items may need dedicated integrations. They shall use the same preference format and constraint evaluation as generic items.

## 13. Non-functional requirements

| ID | Requirement |
|---|---|
| NFR-01 | Screens without personalization shall remain unaffected. |
| NFR-02 | Personalization shall introduce minimal overhead during normal operation. |
| NFR-03 | Interactive editing shall provide immediate visual feedback. |
| NFR-04 | Configuration failures shall degrade gracefully. |
| NFR-05 | Treat stored preferences as untrusted input. |
| NFR-06 | Personalization shall never grant additional application permissions. |
| NFR-07 | The core shall support serialization and layout resolution tests without Blazor, a browser or vendor libraries. |
| NFR-08 | Identifiers and persisted preferences shall be independent of localization. |
| NFR-09 | Multiple scopes shall coexist without configuration collisions. |
| NFR-10 | The library shall support existing application styling and themes. |
| NFR-11 | Personalization shall remain usable with keyboard navigation. |
| NFR-12 | External storage dependencies shall be replaceable. |

Establish measurable performance targets and supported Blazor hosting models during prototyping.

## 14. Initial MVP

The first implementation should demonstrate the complete personalization lifecycle on a representative business form.

### Included

- [ ] Personalization scope
- [ ] Personalizable items
- [ ] Stack and responsive grid containers
- [ ] Stable element identifiers
- [ ] Declarative capabilities and constraints
- [ ] Interactive personalization mode
- [ ] Element selection
- [ ] Reordering within a container
- [ ] Grid-based resizing
- [ ] Hide and restore
- [ ] Undo and redo
- [ ] Save and cancel
- [ ] Reset individual elements and complete scopes
- [ ] Local storage persistence
- [ ] Configuration validation
- [ ] Compatibility with plain HTML and Radzen components
- [ ] Verification with a second Blazor component library

### Deferred

- Cross-container movement
- Administrator-managed layouts and role-based configuration
- Database persistence
- Specialized DataGrid integration
- Custom grouping and user-defined labels
- Breakpoint-specific layouts
- Configuration import, export and migration tooling

### Out of scope

- Application development through a visual designer
- Creation of arbitrary business controls
- User-defined executable logic
- Modification of business rules
- Authorization management
- General-purpose CSS editing
- Support for non-Blazor rendering frameworks

## 15. Acceptance criteria

The MVP succeeds when the following scenarios are demonstrated.

| ID | Scenario | Expected result |
|---|---|---|
| AC-01 | Open an unpersonalized screen | Original layout renders |
| AC-02 | Enable personalization | Configurable elements become identifiable |
| AC-03 | Move a permitted element | New position applies |
| AC-04 | Attempt to move a locked element | Operation is prevented |
| AC-05 | Resize beyond a permitted limit | Constraint is enforced |
| AC-06 | Hide an optional field | Field disappears and layout adjusts |
| AC-07 | Attempt to hide a field that must remain visible | Operation is prevented |
| AC-08 | Restore a hidden field | Field becomes visible again |
| AC-09 | Cancel an editing session | Previous layout is restored |
| AC-10 | Save and reload a screen | Personalization is retained |
| AC-11 | Reset personalization | Current developer defaults are restored |
| AC-12 | Introduce a new field after saving preferences | New field appears with its defaults |
| AC-13 | Remove a previously personalized field | Screen remains functional |
| AC-14 | Load invalid preferences | Invalid values are safely rejected |
| AC-15 | Trigger a Blazor rerender | Personalized layout remains consistent |
| AC-16 | Personalize a form containing unsaved data | Bound values remain intact |
| AC-17 | Save preferences, replace a component with an equivalent from another vendor and reload with the same scope and item identifiers | Compatible preferences apply without rewriting the saved configuration |
| AC-18 | Change a runtime constraint | Conflicting preferences cease to apply |
| AC-19 | Operate the editor using the keyboard | Essential operations remain accessible |
| AC-20 | Personalize two separate scopes | Changes remain isolated |

## 16. Open design decisions

Use targeted prototypes to resolve the remaining implementation choices within the layers defined in section 12.

| Decision | Initial recommendation |
|---|---|
| How are elements annotated? | Blazor wrappers with optional class-based integration |
| How are elements discovered? | Explicit registration through cascading contexts |
| How is structural reordering implemented? | Container-managed rendering of registered content |
| How are dimensions represented? | Relative grid spans initially |
| How is component state preserved? | Stable identities and controlled rendering |
| How are hidden components handled? | Compare conditional rendering with retaining component state |
| How much JavaScript is required? | Limit to browser interaction and measurement |
| Should the core be a separate assembly? | Begin with logical separation |
| Which hosting models are supported? | Evaluate Interactive Server and WebAssembly |
| Can existing markup remain largely unchanged? | Validate through a class-based annotation prototype |

**First prototype question** — Can lightweight annotations support reliable structural personalization while preserving Blazor's component lifecycle and application state?

Resolve this question before investing substantially in the editor, persistence infrastructure or advanced customization features.
