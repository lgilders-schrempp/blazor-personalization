# Vision and scope

Users should be able to adapt existing Blazor screens to their workflows within developer-defined boundaries. Developers should be able to opt in incrementally and preserve application behavior, validation and authorization across component libraries.

## Current feasibility MVP

Apply switchable JSON preferences to a simple editable business form using `@attributes`. Compare plain HTML and Radzen. Evaluate reliability, the limits of the declaration mechanism and the effort to integrate with existing screens. The [evaluation criteria](../acceptance-criteria.md) also cover performance, maintainability and accessibility.

The current experiment excludes the interactive editor, drag-and-drop and persistent storage. Vendor-specific code can remain in the application during the evaluation.

## Broader functional scope

The [original draft](functional-specification.md) comes from `blazor-radzen-demo/Blazor-UI-Personalization.md`. Its [initial MVP](functional-specification.md#14-initial-mvp) includes an editing session, undo and redo, save and cancel, local storage and verification with a second Blazor component library. That checklist describes a later level of functionality than this feasibility exercise. The draft's original examples and open recommendations are preserved.
