# Historical document workflow

The five non-packable Razor class libraries in this folder isolate the previous form and adapter contracts for EXP-003 through EXP-017. The [shared build settings](Historical.props) link unchanged production sources and the common interaction module. The local copies retain superseded behavior such as business reservations, callback tracking and calendar fallback. Core is shared. [EXP-019 staging](../../checks/EXP-019/stage.cjs) overlays these sources before applying its renderer variants.

The [experiment targets](../Directory.Build.targets) also link the original document workflow into EXP-004 through EXP-016. Those hosts serve their own browser lock at `/mvp01/documentGuard.js`. Keep historical changes limited to reproduction. For current integrations use the [migration guide](../../docs/integration.md#migrating-an-existing-form) and [reference workspace](../../samples/Sivas.Personalization.Reference/Components/Workspace.razor).
