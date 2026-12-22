# SIVAS Web personalization

Start with [project state](docs/project-state.md) for the current phase, open findings and decisions. [README](README.md) runs the sample and indexes the guides. Keep each decision in one place and link to it from elsewhere.

| Task | Authoritative source |
|---|---|
| Define agreed behavior, scope and observable acceptance | [Requirements](docs/requirements.md), including [architectural separation](docs/requirements.md#architectural-separation) |
| Review responsibilities or change an internal design | [Architecture](docs/architecture.md#four-layers) |
| Consume the libraries or migrate an earlier form | [Integration](docs/integration.md), [reference workspace](samples/Sivas.Personalization.Reference/Components/Workspace.razor) and package guides for [Native](src/Sivas.Personalization.Native/README.md), [Radzen](src/Sivas.Personalization.Radzen/README.md) and [PopupGuard](src/Sivas.Personalization.PopupGuard/README.md) |
| Change placement, compatibility or export | [JSON v1](docs/personalization-v1.md) and its [schema](docs/personalization-v1.schema.json) |
| Build, check or record evidence | [Verification](docs/verification.md), [regression runner](checks/regression.cjs), [configurator checks](checks/Configurator/browser.cjs), [current form checks](checks/Reference/lifecycle.cjs) and [sample checks](checks/Reference/browser.cjs) |
| Select a Web capability | [Native evidence and gaps](docs/reference/sivas-personalization-requirements.md) and [provisional Web assessment](docs/reference/sivas-web-requirement-ratings.md#scoring-method) |

## Recording changes

- Start with one user outcome. Agree on minimum scope, acceptance and key uncertainties before implementation. Keep proposals and assumptions separate from decisions. Identify what would verify them.
- Use the reference app and the smallest appropriate fixture. Record what existing components handle, what requires application work and the integration cost. Use experiments for specific design comparisons. Verify functionality before measuring performance. Use browser evidence for rendering, focus and keyboard order.
- Record the scenario, expected and actual results, gaps and links to checks. Flag earlier evidence that needs rechecking. Update only the affected guides and the next decision in project state. Leave completed research in Git history.
- Preserve native IDs and the `WEB-###`, `FEAT-###`, `EXP-###`, `Q-###` and `LIM-###` sequences. Check [historical records](docs/project-state.md#historical-records) for the next unused number. Keep IDs stable, link replacements and never reuse retired IDs. Trace the user objective to requirements, acceptance and evidence, including relevant native checks.
- During research, keep decisions beside the affected work. Separate ADRs and progress logs resume in `docs/production/` only after an explicit production transition establishes scope, specification, architecture and acceptance.

Use the [active checks](docs/verification.md#current-checks) for shipping behavior. Keep the active solution independent of experiment sources. Preserve `mvp-01` as the [historical baseline](docs/verification.md#historical-checks). The [historical fixture](experiments/Mvp01/) and [archived demo](archive/attribute-demo/README.md) reproduce earlier behavior. Keep new work outside the demo. For changes inside it, follow [its local guide](archive/attribute-demo/Demo/AGENTS.md).
