# AI Security capability pack

**Status:** proposed
**Source review:** 2026-08-30

## Outcome

The AI Security pack turns Denali's evidence-led AI security model into a
declarative TPSE capability pack. It can answer five common job questions:

1. What AI systems exist?
2. Which AI security controls are weak or unverified?
3. Which proven identity, agent, tool, data, and deployment paths matter?
4. What runtime activity and deterministic detections occurred?
5. Which AI frameworks, models, MCP servers, tools, packages, and artifacts
   create supply-chain risk?

All five jobs use the standard `Collect → Normalize → Know → Model → Decide →
Package` workflow. Four typed artifacts make the transitions explicit: bounded
evidence ledger, normalized AI inventory, exposure model, and outcome. The jobs
reuse that contract and one small accountable team rather than duplicating
provider- or risk-specific agents.

## Agent boundary

| agent | owns |
|---|---|
| AI Evidence Curator | bounded collection, stable identity, normalization, provenance, freshness, and coverage |
| AI Security Analyst | versioned control knowledge, exact-identifier correlation, deterministic detections, prioritization, and outcomes |

TPSE remains the principal engineer and scheduler. Provider connectors remain
governed tools. This avoids translating Denali's connector list or the
community AI threat-testing catalogue into a large permanent agent roster.

## Evidence model retained from Denali

- Assets, relationships, findings, activity, detections, and correlated risks
  remain different evidence classes.
- Assets carry declared, inferred, observed, or externally verified assertions;
  active, withdrawn, or unknown lifecycle; approved, unreviewed, or unwanted
  governance; confidence; and direct evidence references.
- Capability, influence, and topology edges are distinguished. An action-group
  description, shared model, display name, or visual proximity never becomes an
  authority edge.
- Code-to-cloud and activity-to-inventory correlation require exact identifiers
  independently observed on both sides.
- Coverage is recorded per source, plane, and scope. Only complete positive
  coverage at that boundary can authorize withdrawal or a clean result.
- Runtime activity is not itself a finding. Rules are deterministic and retain
  stable fingerprints and supporting evidence.

## Authority and privacy

The pack is declarative and read-only. Source inspection and live MCP metadata
observation have separate named decisions. MCP observation is limited to
`initialize` and `tools/list`; it never invokes a discovered tool.

Collection stores bounded security metadata and hashes by default. It excludes
prompts, responses, secret values, source snippets, arbitrary OCSF payloads, and
model data-plane content. Missing, partial, failed, unsupported, and unknown
collection remain visible instead of becoming successful-looking zeroes.

## Community pack choices

The implementation follows the community authoring guidance used by
Transilience tools: keep the canonical workflow brief, use progressive
disclosure, separate concerns, prefer a minimal reusable footprint, generate
deterministically, validate schemas and permissions, and test the resulting
behavior. The pack has six canonical skills and no copied executable connector
code.

## Source provenance

The two repositories supplied for review were byte-identical at commit
`e9265f3808c783ae8f2ab0d69d73b3b12a5679df`:

- [transilienceai/denali](https://github.com/transilienceai/denali)
- [kkmookhey/denali](https://github.com/kkmookhey/denali)

Denali is Apache-2.0 licensed. This pack adapts its public domain contracts and
security semantics; it does not copy or execute Denali's Python implementation.
The community contribution and skill-structure guidance reviewed from
[transilienceai/communitytools](https://github.com/transilienceai/communitytools)
was at commit `95fdc128af4ca1ae16b3226f9430f1bad97b0656` and is MIT licensed.
