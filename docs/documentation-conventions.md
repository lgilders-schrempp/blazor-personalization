# Documentation conventions

Keep the [project state](research/project-state.md) short. It identifies the current decision, next deliverable and active work. Follow its [planning cycle](research/project-state.md#planning-cycle) and keep each fact in one authoritative place. Link to it wherever else it matters.

## Where information belongs

| Information | Authoritative record |
|---|---|
| Native behavior, sources and coverage gaps | [SIVAS Standard inventory](reference/sivas-personalization-requirements.md) |
| Candidate Web behaviors, priorities and effort estimates | [Web proposals and ratings](research/sivas-web-requirement-ratings.md). These remain provisional research. |
| Agreed Web behavior and scope | The living [Web requirements specification](research/sivas-web-requirements.md) |
| User-visible behavior and observable acceptance criteria | The corresponding feature definition in `docs/research/`, starting with [FEAT-001](research/acceptance-criteria.md) |
| Unresolved issues and tentative designs | [Open questions](research/open-questions.md) and [proposals](research/proposals/) |
| Observations, measurements and limits | [Experiment reports](research/experiments/) |

Create records as evidence or decisions become available. A table row and a link are often enough.

## Documenting an iteration

Use the reference application for agreed features. Record the outcome with its acceptance checks and verification evidence. A separate proposal and experiment report are useful when a specific open question needs a comparison.

Start with one user outcome. The native inventory and ratings help identify relevant capabilities. An iteration can cover just part of a native check. Reviewing the entire inventory or defining the full MVP up front is unnecessary.

- **Before implementation**, record the objective, minimum agreed behavior, observable acceptance checks and key uncertainty. Keep proposals separate from agreed requirements.
- **During implementation**, note where existing components suffice, where SIVAS needs additional logic and how much integration work the screen requires. Keep design choices provisional until supported by evidence.
- **After evaluation**, link results and gaps to the affected requirements. Revise the living specification, features and architecture as needed. Update project state with the next decision.

Document meaningful changes once. A brief entry with links can cover the entire iteration. Keep the existing inventory and earlier ratings as reference material.

## Selecting Web requirements

Use [SIVAS Standard](reference/sivas-personalization-requirements.md) as a reference for user needs. SIVAS Web can change, replace or drop native behavior when it is impractical, requires disproportionate workarounds or conflicts with usable Web interaction. Full desktop parity is optional. Preserve business rules, authorization and data integrity across all alternatives.

### Disposition

When a native check informs an objective, record its disposition or link the existing assessment. Explain the Web interaction, what users gain or lose and the reason for the choice. When a check combines several behaviors, identify the retained and omitted parts. Split them into linked Web requirements later if they need separate acceptance criteria.

| Disposition | Meaning |
|---|---|
| Adopt | Keep the behavior substantially as specified. The underlying technology may differ. |
| Adapt | Keep the workflow and adjust its controls, constraints or supported cases for the Web. |
| Replace | Meet the underlying need through a different workflow or mechanism. |
| Omit | Propose no Web capability for this need. Explain why and what could justify reconsideration. |

### Scope and responsibility

Disposition describes **how** to address a need. Classification describes **where and when** it belongs. Record a proposed lead owner and a brief reason alongside the classification. A replacement can belong to another subsystem. A deferred item still has a possible Web solution.

| Classification | Meaning |
|---|---|
| MVP | Essential to the first useful set of Web personalization features. |
| Planned | Valuable and feasible beyond the MVP. |
| Deferred | Valuable, but cost, dependencies or feasibility justify waiting. Note what would prompt reconsideration. |
| External | Relevant to SIVAS Web and owned outside the personalization framework. Name the responsible subsystem if known. |
| Excluded | Outside Web scope or unsuitable for the intended workflow. |
| Undecided | Evidence or a scope decision is missing. Identify the open question. |

### Scoring the Web proposal

Use scoring when comparing options or revisiting priorities. Score the proposed Web behavior, including the cost of making it reliable and testing it. Reassess affected estimates when scope or evidence changes. Consider frequency of use, importance, dependencies, maintenance, compatibility with existing application behavior and simpler alternatives.

| Level | U · Expected utility or importance | D · Predicted implementation difficulty |
|---|---|---|
| 5 | Essential to frequent workflows, access control or data integrity | Complex lifecycle, migration, rule evaluation or coordination across systems |
| 4 | Substantial recurring benefit across roles or screens | Interacting components, permissions, state transitions or host dependencies |
| 3 | Useful for a distinct workflow or audience | Multiple state changes and edge cases within one feature |
| 2 | Occasional or module-specific benefit | A small extension using existing control behavior or straightforward storage |
| 1 | Little demonstrated Web need | One local option or presentation rule |

Use **score = U ÷ D**. Sort by the unrounded quotient and display two decimals. Identify assumed prerequisites and any work shifted to another owner. A high ratio alone cannot set scope, waive a restriction or establish feasibility.

For **Omit**, keep a separate comparison score for the smallest meaningful Web implementation if reconsidered. Exclude it from the delivery ranking. There is no planned implementation cost for an omission and no division by zero.

### MVP and experiments

The **functional MVP** identifies what users need in the first useful release. **Architectural feasibility experiments** test uncertainties that could change the design. A deferred feature may warrant an early experiment without changing its delivery priority.

## IDs and traceability

Preserve native IDs such as `FM-03`. Number Web requirements as `WEB-###` and features as `FEAT-###`, starting at `001`. Continue the existing `EXP-###`, `Q-###` and `LIM-###` sequences. Assign the next unused number within each series. Keep IDs stable across edits, renaming and reordering. Never reuse a retired ID.

**User objective → Web requirement → Feature → Experiment → Evidence**

Build the links as records become available. Reference relevant native IDs and identify the specific behavior in scope. A Web need may emerge from an experiment without a native equivalent. Link acceptance checks to observed outcomes. An early feasibility experiment can reference its motivating question directly.

## Status and evidence

- **Assumption** — An unverified premise. State how to check it.
- **Proposal** — An option under consideration. Identify the question it addresses.
- **Decision** — An agreed choice. Record the reason and any supporting evidence.
- **Verified finding** — An observation from a reproducible check. Record the scenario, expected and actual behavior, and remaining gaps.

Verify Web features against their agreed acceptance criteria. Record deviations explicitly when comparing with the native product. Follow the [native coverage rules](reference/sivas-personalization-requirements.md#how-to-apply-this-specification) for parity claims. Use browser evidence for rendering, focus and keyboard order. Verify functionality before measuring performance.

## Revisions and history

Update the affected requirements, feature criteria and links when decisions or evidence change. Flag earlier results that need rechecking. If an item splits, merges or is replaced, retain its ID and link to its successors. Keep prior scores traceable when the assessment basis changes. Preserve earlier observations in their original context.

Keep new work outside the [archived demo](../archive/attribute-demo/README.md). Its checks reproduce historical behavior. Preserve the [original proposals and demo records](research/project-state.md#historical-research).

During research, record decisions beside the affected work. Suspend separate ADRs and progress logging. After an explicit transition to production, establish the agreed scope, specification, architecture and acceptance criteria in `docs/production/`. Resume ADRs and implementation logging there.
