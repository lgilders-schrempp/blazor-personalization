# SIVAS Web personalization

The framework lets users resize fields, reorder them and move them between groups on a Blazor form. The application declares its fields once and retains control of business data, validation and access. Core and Blazor are the primary libraries.

**MVP 01 is frozen at `mvp-01`.** The [MVP 02 roadmap and open findings](docs/project-state.md) track the review in progress.

## Run the reference application

From the repository root, with the .NET 10 SDK and the existing local NuGet cache, run the following in PowerShell.

```powershell
dotnet restore samples/Sivas.Personalization.Reference --source "$env:USERPROFILE\.nuget\packages" -p:NuGetAudit=false
dotnet run --project samples/Sivas.Personalization.Reference -c Release --no-restore -- --environment Development --urls http://127.0.0.1:5340
```

Open [SIVAS on localhost](http://127.0.0.1:5340/). The three screens share one Interactive Server session. Save record and Save layout have separate effects. Switching screens keeps accepted changes in memory. Reloading starts over.

| Screen | Try it |
|---|---|
| [Sales order](samples/Sivas.Personalization.Reference/Components/OrderFields.razor) | Edit the customer and select Personalize. The modal blocks the form and navigation. Press Escape to keep editing. After Save or Discard, select Personalize again. Move or resize a field and save the layout. Switch between Radzen and native editors to replay it. Expand Layout JSON to download or preview a saved layout. |
| [Receiving checklist](samples/Sivas.Personalization.Reference/Components/ReceivingFields.razor) | Change a check and personalize before saving the record. Move the note into Checks. Verify that layout Save leaves the record modified. Return to the order to verify its independent layout. |
| [Shipment](samples/Sivas.Personalization.Reference/Components/ShipmentFields.razor) | Select **Receive dispatch**. Save or discard a record change. Pickup stays in place. Switch screens and reopen Shipment to see Pickup in Route. Select **Receive standard** and **Apply now** for an immediate change. Try it with unsaved edits before and after granting permission. Shipment has no configurator. |

## Run regression checks

After the [Release build](docs/verification.md#setup), run `node checks/regression.cjs` for the active suite or `node checks/regression.cjs configurator PendingPress` for one gesture scenario. The runner manages its own local hosts. See [verification](docs/verification.md#current-checks) for browser prerequisites and other focused commands.

## Framework guides

| Task | Start here |
|---|---|
| Add a form, choose libraries or migrate an older integration | [Integration guide](docs/integration.md) and [sample workspace](samples/Sivas.Personalization.Reference/Components/Workspace.razor) |
| Check agreed behavior, planned features and acceptance criteria | [Requirements](docs/requirements.md) |
| Locate a responsibility or understand a layout change | [Architecture](docs/architecture.md) |
| Read, validate or persist a preference | [JSON v1](docs/personalization-v1.md) and [schema](docs/personalization-v1.schema.json) |
| Build, run checks, publish packages or reproduce recorded results | [Verification](docs/verification.md) |
| Find decisions, review evidence or historical experiments | [Project state](docs/project-state.md#historical-records) |

For a comparison with SIVAS Standard, use the [native inventory](docs/reference/sivas-personalization-requirements.md) and [Web proposals and ratings](docs/reference/sivas-web-requirement-ratings.md). The ratings are estimates. Agreed scope lives in the requirements.
