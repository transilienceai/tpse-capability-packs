---
name: package-ai-security-outcome
description: Package the selected AI security job as a concise inventory, posture, path, runtime, or supply-chain outcome with coverage, evidence, decisions, and verification. Use when an AI Security workflow needs the package stage.
---

# Package AI Security Outcome

## Contract

- Role: **package**.
- Accept: `ai/security/outcome/v1`.
- Produce: `ai/security/outcome/v1`.
- Operate only through tools and integrations granted by TPSE core. A skill cannot expand its own authority.

## Procedure

1. Confirm the organization, programme, scope, task, run, and source revision.
2. Read only the declared inputs and bounded AgentForum brief relevant to this work.
3. Render only what typed artifacts establish. Include provenance, gaps, decisions needed, and the next verifiable action.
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
