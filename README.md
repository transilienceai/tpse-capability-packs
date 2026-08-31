# TPSE capability packs

The official monorepo for declarative capability packs used by TPSE and Hermes.
A capability pack tells the principal engineer what outcomes it can own, which
skills and agents perform the work, what evidence moves between workflow stages,
what authority is required, and how the result can be rendered safely.

> **Status: incubating.** These packs pass the repository conformance suite but
> are not production releases. Production publishing is blocked on a named TPSE
> plugin-contract v1.1 release, external handler dispatch and install-lock
> verification. See [Repository architecture](docs/repository-architecture.md).

## Packs

| pack | purpose |
|---|---|
| `business-context` | organization portrait, applications, owners and knowledge gaps |
| `source-control` | repositories, revisions, branch protection and change assurance |
| `code-assurance` | SAST, secrets, SCA, SBOM, licenses, dataflow and code risk |
| `ai-security` | AI inventory, posture, attack paths, runtime and supply-chain assurance |
| `data-security` | metadata-first discovery, bounded classification and dataflow risk |
| `cloud-assurance` | inventory, CSPM, topology, attack surface and remediation priority |
| `identity-assurance` | identities, entitlements, access paths and access review |
| `compliance-assurance` | framework controls, evidence lineage, readiness and reporting |
| `threat-risk` | threat intelligence, attack paths and remediation leverage |
| `cost-assurance` | allocation, anomalies, commitments and verified savings |
| `delivery` | work routing, Slack/ITSM delivery, receipts and retries |

Each pack currently follows a six-skill lifecycle:

```text
Collect → Normalize → Know → Model → Decide → Package
```

The lifecycle is expressed by the pack workflow and typed artifacts, not
hard-coded into TPSE.

## Pack structure

```text
packs/source-control/
├── plugin.json
├── schemas/
│   ├── source-control-repository-catalog-v1.json
│   ├── source-control-change-model-v1.json
│   └── source-control-assurance-v1.json
└── skills/
    ├── collect-repository-state/
    │   ├── SKILL.md
    │   └── agents/openai.yaml
    ├── normalize-change-evidence/
    ├── source-control-policy-kb/
    ├── model-change-controls/
    ├── assess-change-gaps/
    └── package-source-control-evidence/
```

`plugin.json` is the package boundary. It declares compatibility,
dependencies, permission ceilings, integrations, bounded tools, skills,
accountable agents, goals, workflows, artifact schemas and declarative views.
Skills cannot grant themselves tools or permissions.

## Develop and verify

Requires Node.js 20 or newer.

```sh
npm ci
npm run generate
npm run catalog
npm run validate
npm test
npm run pack
```

Generated files are committed. CI regenerates them and rejects a dirty diff.
`catalog.json` is derived discovery metadata, never a second source of truth.

The full-pack digest covers `plugin.json`, every declared schema, each
`SKILL.md` and every provider adapter. It rejects symlinks, escaping paths and
undeclared behavior files. Release archives in `dist/` contain the complete
pack plus per-file and full-pack checksums.

## Authority boundary

Hermes and Capability Scout may inspect catalog metadata and recommend a pack.
They cannot install it, grant permissions or execute it. TPSE core owns tenant
identity, secrets, installation, permission grants, decisions, scheduling,
execution, persistence and audit.

The source-control pack demonstrates the split explicitly: repository metadata,
source content and pull-request creation are separate tools; content access and
the outward mutation have separate named decisions. Data content reads,
identity revocation, Slack publication and ITSM creation follow the same rule.

## Versioning and release

Packs version independently. Release tags use `<pack>/v<version>`, for example
`source-control/v0.1.0`. TPSE installs immutable tags or commits and pins the
repository, commit, path, version, manifest digest and full-pack digest.

Do not install a moving branch, hand-edit generated files, embed React, or add
executable integration code to this repository.
