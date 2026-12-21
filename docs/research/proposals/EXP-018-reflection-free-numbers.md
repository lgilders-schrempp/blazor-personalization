# EXP-018 · Reflection-free numeric validation

[EXP-017 finding](../experiments/EXP-017-trimming.md#core-layout-import) · [Version 1 numeric limits](personalization-v1.md#input-limits) · [WEB-069](../sivas-web-requirements.md#independent-adoption-and-thin-wrappers)

## Objective

A Core consumer must read the same layout with the same diagnostics whether JSON reflection is available or disabled by full trimming. Preserve the existing public API, layout format and numeric limits. Production changes stay in Layer 1. AOT and the two native editor warnings remain outside this experiment.

## Approach

Keep the decimal conversion and exact JSON number comparison in `PersonalizationJson.Number`. Format the candidate decimal with the invariant culture and parse that number directly as a JSON element. Check that the conversion accepts equivalent spellings and still rejects rounded values. Keep version, width and order rules at their existing call sites.

## Acceptance

- Accept `1`, `1.0` and `1e0` as version 1. Reject invalid or inexact versions with the existing diagnostics.
- Test exact width limits, exponents, excessive precision, nonnumeric inputs and order boundaries. A rejected setting must leave unrelated settings and the original source intact.
- Compare exact requests, diagnostics and serialized round trips across cultures in ordinary and fully trimmed Core consumers.
- Require the EXP-017 40% layout to load in every publish variant and reject any new Core trimming warning. Run the existing full regression suite.
