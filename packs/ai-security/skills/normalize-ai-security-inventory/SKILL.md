---
name: normalize-ai-security-inventory
description: Normalize provider-specific assets, assertions, relationships, evidence, governance, lifecycle, activity, findings, and coverage into stable provider-neutral contracts. Use when an AI Security workflow needs the normalize stage.
---

# Normalize AI Security Inventory

## Contract

- Role: **normalize**.
- Accept: `ai/security/evidence/ledger/v1`.
- Produce: `ai/security/inventory/v1`.
- Operate only through tools and integrations granted by TPSE core. A skill cannot expand its own authority.

## Procedure

1. Confirm the organization, programme, scope, task, run, and source revision.
2. Read only the declared inputs and bounded AgentForum brief relevant to this work.
3. Normalize deterministically. Preserve raw values, stable identities, source references, and coverage gaps.
4. Cite source artifact IDs and hashes for every material conclusion.
5. Emit the declared artifact contract, including confidence, freshness, provenance, and explicit gaps.

## Integrity rules

- Never turn missing or failed collection into a passing or zero result.
- Never place credentials, secret values, private URLs, or unredacted sensitive samples in artifacts or AgentForum.
- Never mutate a customer or public system unless the selected tool declares that effect and core records the required approval.
- Prefer stable IDs and deltas so later runs can supersede rather than duplicate prior findings.
- Keep inventory assertions, configuration findings, runtime activity, deterministic detections, and correlated risks as separate evidence classes.
- Create assets and relationships only from exact, independently observed identifiers; names, shared models, descriptions, and visual proximity are not joins.
- Only complete positive coverage for the same source, plane, and scope may authorize withdrawal or a clean result.
- Partial, failed, unsupported, or unknown coverage never becomes a passing or empty result.
- Retain bounded metadata and hashes by default; exclude prompts, responses, secret values, source snippets, arbitrary OCSF payloads, and model data-plane content.
- Limit live MCP observation to initialize and tools/list; discovering a tool never proves that it was invoked.
