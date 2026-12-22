# Historical document workflow

The five non-packable Razor class libraries in this folder isolate the previous form and adapter contracts for the remaining EXP-004 through EXP-017 hosts. The [shared build settings](Historical.props) link unchanged production sources and the common interaction module. The local copies retain superseded behavior such as business reservations, callback tracking and calendar fallback. Core is shared. [EXP-019 staging](../../checks/EXP-019/stage.cjs) overlays these sources before applying its renderer variants.

The [shared registration fixtures](Registration.props) preserve the earlier standalone session contract used by EXP-004, EXP-005 and EXP-007. The [active configurator host](../../checks/Configurator/Host/) now targets the shipping libraries. Use the [frozen checkout](../../docs/verification.md#historical-checks) for the original EXP-003 workflow.

The [experiment targets](../Directory.Build.targets) also link the original document workflow into EXP-004 through EXP-016. Those hosts serve their own browser lock at `/mvp01/documentGuard.js`. Keep historical changes limited to reproduction. For current integrations use the [migration guide](../../docs/integration.md#migrating-an-existing-form) and [reference workspace](../../samples/Sivas.Personalization.Reference/Components/Workspace.razor).
