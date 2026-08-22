# 0038 — Organizing the TPSE capability packs repository

**Status:** agreed
**Last changed:** 2026-08-21
**Builds on:** [0036](0036-plugins-without-stopping-the-product.md) plugin
migration and [0037](0037-plugin-developer-and-test-guide.md) plugin development

## The problem, in the user's terms

TPSE needs to find domain expertise such as source-control assurance, cloud
assurance, marketing research or incident response without compiling each
domain into the application. A developer should be able to add that expertise,
test it independently, publish it, and let Hermes discover it as a capability.

The ten initial capability packs already prove the content shape, but placing
them permanently inside the TPSE runtime repository would couple domain release
cadence to the application. Splitting every pack into its own repository would
create the opposite problem: duplicated tooling, inconsistent contracts and a
large maintenance surface before independent ownership requires it.

We need a repository boundary that gives a new pack quick time to value while
preserving TPSE's authority over installation, permissions, execution and
outcomes.

## The decision

Create one repository named **`tpse-capability-packs`** for the official,
declarative capability packs. Use a monorepo for the packs and version each pack
independently.

The product language and implementation language are intentionally different:

| audience | term | meaning |
|---|---|---|
| User and agent | capability pack | A discoverable unit of domain outcomes, skills, workflows and evidence contracts |
| Runtime and operator | plugin | The installable, versioned, permissioned and auditable package boundary |
| Catalog | capability | One outcome or transformation the pack can provide |

For now, one capability pack is one plugin. Keeping those concepts distinct
lets TPSE later support a plugin containing several related capability packs,
or an organization composing private packs, without changing how Hermes talks
about capabilities.

Do not name the repository `tpse-plugins`. Plugins are the mechanism and may
eventually include UI shells, storage adapters or compute providers. This
repository is specifically the official catalog of agent-facing capabilities.

## Repository boundaries

### `tpse`

The existing TPSE repository owns:

- the plugin manifest and artifact contracts;
- `@tpse/plugin-api`, validation and compatibility rules;
- the plugin loader, registry, permission enforcement and lifecycle;
- task, goal, decision, run, provenance and artifact engines;
- capability discovery interfaces and the Capability Scout policy;
- the generic UI shell and declarative artifact renderers;
- a deliberately small external-pack conformance fixture.

It must not become the source of truth for official domain skill content.

### `tpse-capability-packs`

The new repository owns:

- all official domain pack manifests, schemas, skills and agent adapters;
- the deterministic pack generator;
- pack-level contract, schema, permission and workflow tests;
- the generated capability catalog;
- independent pack versions, release notes and immutable release artifacts.

It must not contain TPSE runtime code or bypass runtime permission checks.

### Future `tpse-capability-registry`

Do not create a third repository yet. When distribution needs it, a registry
may own signed catalog metadata, checksums, revocations, compatibility status
and release locations. The source packs and their generator remain in
`tpse-capability-packs`.

Private organizations can keep their own capability-pack repositories using the
same contract. Proprietary executable tool adapters may also live separately;
the declarative pack references their governed tool capabilities rather than
embedding arbitrary executable code.

## Repository layout

```text
tpse-capability-packs/
├── README.md
├── package.json
├── package-lock.json
├── catalog.json
├── packs/
│   ├── business-context/
│   ├── source-control/
│   ├── code-assurance/
│   ├── data-security/
│   ├── cloud-assurance/
│   ├── identity-assurance/
│   ├── compliance-assurance/
│   ├── threat-risk/
│   ├── cost-assurance/
│   └── delivery/
├── scripts/
│   ├── generate-capability-packs.mjs
│   ├── build-catalog.mjs
│   └── compute-pack-digest.mjs
├── tests/
│   ├── contract/
│   ├── permissions/
│   ├── schemas/
│   ├── workflows/
│   └── generation/
└── .github/
    ├── CODEOWNERS
    └── workflows/
        └── validate.yml
```

Keep all official packs in this repository until a pack has a genuinely
independent owner, release process or confidentiality boundary. Do not use Git
submodules and do not make the runtime clone a moving branch.

## The pack boundary

Each initial pack is a self-contained 16-file directory:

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
    │   ├── SKILL.md
    │   └── agents/openai.yaml
    ├── source-control-policy-kb/
    │   ├── SKILL.md
    │   └── agents/openai.yaml
    ├── model-change-controls/
    │   ├── SKILL.md
    │   └── agents/openai.yaml
    ├── assess-change-gaps/
    │   ├── SKILL.md
    │   └── agents/openai.yaml
    └── package-source-control-evidence/
        ├── SKILL.md
        └── agents/openai.yaml
```

The six skills implement one predictable lifecycle:

```text
Collect → Normalize → Know → Model → Decide → Package
```

The lifecycle is a convention, not six hard-coded runtime phases. A pack may
omit or extend stages when its domain requires it, but its workflow graph and
typed artifacts remain explicit.

The files have separate responsibilities:

- `plugin.json` declares identity, compatibility, dependencies, capabilities,
  integrations, tools, permission ceiling, skills, agents, goals, workflows,
  artifact types and declarative views.
- `SKILL.md` contains provider-neutral procedural instructions, including the
  accepted and produced artifact types.
- `schemas/*.json` are the contracts downstream agents, dashboards and audits
  can rely on.
- `agents/openai.yaml` adapts a canonical skill to one provider. It is optional
  adapter metadata, not the canonical capability definition.

No pack can provide arbitrary React code. Views are declarative. Executable
integrations are separately installed, permissioned tool providers.

## Naming and identity

Use one stable name at each layer:

| layer | source-control example |
|---|---|
| Repository path | `packs/source-control` |
| Manifest ID | `transilience.source-control` |
| Display name | `Source Control` |
| Product phrase | `Source Control capability pack` |
| Release coordinate | `transilience.source-control@0.1.0` |
| Release tag | `source-control/v0.1.0` |

Directory names and IDs are permanent after the first public release. Marketing
names may change without changing identity. Artifact type IDs are namespaced and
versioned, for example `source/control/assurance/v1`.

## Versioning and dependencies

Each pack has its own semantic version even though all packs share a repository:

- **patch** for instruction improvements and backward-compatible schema fixes;
- **minor** for additive skills, artifact fields or capabilities;
- **major** for incompatible artifact, workflow, permission or behavior changes.

Manifest dependencies use explicit compatible ranges. CI resolves the complete
pack dependency graph and rejects missing, circular or incompatible dependencies.
Changing a permission ceiling is always called out in release notes; increasing
authority requires a fresh operator grant even when the semantic version range
otherwise permits the update.

## Deterministic generation

The generator and generated output both live in `tpse-capability-packs`.
Generated files are committed so reviews show the exact behavioral, schema and
permission changes. CI runs the generator and rejects a dirty diff.

The generator must be deterministic. Given the same source and toolchain lock,
it produces byte-identical pack files and catalog metadata. Hand-editing a
generated file is rejected; changes begin in the generator's source definition
or template.

The generated `catalog.json` is an index, never a second source of truth. It is
rebuilt entirely from validated manifests and includes only discovery metadata:

- pack identity, description and version;
- questions the pack can answer and capabilities it provides;
- accepted and produced artifact types;
- agents, default workflow and dependencies;
- permission and data-access summary;
- source, digest and TPSE compatibility.

## Integrity and installation lock

A manifest-only digest is not sufficient. The installed pack digest covers
every behaviorally relevant file: the manifest, all schemas, every `SKILL.md`
and every provider adapter.

The canonical digest algorithm:

1. rejects symbolic links and files outside the pack directory;
2. converts relative paths to POSIX form and sorts them lexicographically;
3. hashes each normalized path and its raw file bytes with unambiguous length
   framing;
4. includes every declared file and rejects undeclared behavior files;
5. produces a stable SHA-256 digest.

The TPSE installation lock records:

- source repository URL;
- immutable Git commit and pack path;
- pack ID and version;
- full-pack digest and manifest digest;
- installation time;
- enabled state and granted permissions.

TPSE installs a tagged release or immutable commit, never repository `HEAD`.
Discovery may refresh metadata, but it cannot install, grant authority or
execute a pack.

## Agent discovery and authority

Hermes reasons in terms of outcomes, not package names:

1. infer the capabilities and artifact transitions required by the goal;
2. search installed and enabled packs first;
3. rank candidates by outcome fit, readiness, evidence quality and authority
   cost;
4. if capability is missing, ask Capability Scout to search the approved
   catalog;
5. show the user the source, version, compatibility, data access, tools,
   decisions and additional permission ceiling;
6. install and grant only after explicit approval;
7. pin the source commit and full-pack digest before execution.

Scout recommends. The plugin host validates and installs. The permission engine
grants. The workflow engine executes. An agent never acquires new tools merely
because it found a relevant pack.

## Ownership and review

The root `CODEOWNERS` assigns each pack to a domain owner. Two additional review
boundaries apply:

- domain owners approve skills, workflow meaning and artifact semantics;
- platform or security owners approve permission ceilings, data access, new
  tool requirements and mutation-capable actions.

A pack PR describes the user outcome, artifact contract change, permission
change, compatibility impact and rollback. Generated diffs are reviewed with
their source change.

## Continuous integration

The repository has one root toolchain and these required gates:

```sh
node scripts/generate-capability-packs.mjs
git diff --exit-code
npm run validate
npm run test:conformance
npm run test:permissions
npm run test:schemas
npm run test:workflows
npm run test:digests
npm run pack
```

At minimum, validation proves:

- every manifest and referenced file exists and validates;
- contribution IDs are unique across the complete registry;
- agent-to-skill and workflow-to-skill references resolve;
- workflow graphs are acyclic and artifact transitions are compatible;
- artifact type IDs resolve to their schemas;
- tool and skill permissions are subsets of the pack ceiling;
- mutations and sensitive data access name their required decisions;
- pack dependency ranges resolve without cycles;
- generation and full-pack digests are reproducible.

The TPSE repository keeps a tiny fixture outside the official packs and runs the
same conformance suite against it. This prevents the host contract from passing
only because its tests know the official packs' implementation details.

## Release flow

1. Change the source definition, schema or skill and regenerate the pack.
2. Review artifact compatibility and the machine-generated permission diff.
3. Pass the full repository CI suite.
4. Tag only the changed pack, for example `source-control/v0.2.0`.
5. Produce an immutable archive and checksums for that pack directory.
6. Sign the release when registry signing is available.
7. Update the generated catalog through a reviewed change.
8. Let Capability Scout synchronize catalog metadata without installing it.

An early release can use GitHub release archives. A package registry, OCI
artifact or dedicated TPSE registry is a later distribution choice; the pack
format and lock record do not depend on it.

## What is true now and must change first

The first ten pack directories are useful incubation content, not yet a claim
of production compatibility. The current TPSE v1 contract resolves the known
plugin contribution types, but the generated packs treat `skills` as a
first-class contribution. Loading the manifests together therefore leaves the
workflow skill references unresolved.

The current contract also does not fully enforce data-access ceilings,
per-tool permissions, decision requirements, agent-to-skill references, or all
workflow input/output constraints. Some generated artifact schemas remain too
permissive for downstream trust, and the current renderer adapter still depends
on legacy task metadata.

Before the repository publishes production-ready packs:

1. create `tpse-capability-packs` with the generated packs marked incubating;
2. add a TPSE plugin-contract v1.1 that models skills and the missing reference,
   permission and artifact checks;
3. export a versioned conformance suite that the pack repository can run;
4. make all ten packs register and resolve together without compatibility
   adapters;
5. implement and verify the full-pack digest in TPSE and the pack repository;
6. strengthen artifact schemas used for decisions and dashboards;
7. publish the first independently versioned pack releases.

Until those gates pass, Security and Marketing Hacker stay available as built-in
or compatibility plugins in TPSE. Move them to the external repository only
after external loading, handler dispatch and rollback are proven.

## Parallel development rule

The repositories integrate through published contracts, not copied source or
submodules. During the migration, `tpse-capability-packs` pins an exact
`@tpse/plugin-api` pre-release version or immutable commit. TPSE tests that same
version against its external fixture.

Contract changes land in this order:

1. add backward-compatible host support and conformance tests in TPSE;
2. publish or pin the new contract version;
3. update and release compatible packs;
4. switch TPSE's supported-version default after both sides pass;
5. remove the old contract only in a separately reviewed cleanup.

This keeps application features landing on TPSE while pack content evolves in
parallel and makes rollback a version-pin change rather than a cross-repository
reconstruction.

## Cost, blast radius and rollback

The monorepo adds one CI pipeline and one release process, while avoiding ten
copies of generator and test infrastructure. Its main risk is a broad generator
change touching every pack. Deterministic generation, per-pack versions and
path-scoped releases contain that risk.

A bad pack release is rolled back by disabling it or restoring the previous
version, commit and digest in the installation lock. A bad catalog entry is
removed or revoked without changing installed packs. A contract regression is
rolled back independently in TPSE because packs do not carry host runtime code.

## Verification

This organization is ready for production use when all of the following can be
demonstrated:

1. a developer clones only `tpse-capability-packs`, adds a sample pack, and gets
   a useful validation result without running the TPSE desktop application;
2. regenerating twice produces no diff and the same full-pack digest;
3. all official packs load into one registry and every agent, skill, workflow,
   dependency and artifact reference resolves;
4. adding a mutation tool without a decision or exceeding the permission ceiling
   fails CI;
5. TPSE installs a tagged pack, pins its commit and digest, and rejects a changed
   skill file even when `plugin.json` is unchanged;
6. Hermes can find an installed pack by requested outcome and explain why it was
   selected;
7. Capability Scout can recommend an uninstalled pack but cannot install,
   permission or run it without approval;
8. disabling or pinning the previous pack version restores the earlier behavior
   without a TPSE application rollback.

## Open decisions

These decisions do not block repository creation:

- **Public hosting:** recommend a public repository for generic official packs,
  with separate private repositories for customer-specific packs.
- **Distribution transport:** begin with immutable GitHub release archives;
  evaluate OCI only when scale or mirroring requires it.
- **Signing:** define the digest contract now and add Sigstore or registry signing
  before accepting third-party packs into an approved enterprise catalog.
- **Splitting repositories:** split a pack only when ownership, confidentiality
  or release independence is real and the shared conformance suite is published.

## Implementation update — 2026-08-21

The repository boundary described here is now implemented:

- the ten pack directories live under `packs/` and resolve as one suite;
- TPSE commit `dfa52391934c5ad2d98155661b67fd53e8c78c36` adds the
  proposed v1.1 fields for first-class skills, typed requirements, artifact
  transitions, data-access ceilings and action-level permissions;
- this repository pins that contract snapshot while retaining the additive v1
  identifier, and marks every pack incubating rather than production-ready;
- deterministic generation, the derived catalog, full-pack hashing, complete
  archives, permission tests, schema tests and workflow tests are implemented;
- the Identity pack now separates read credentials from an approval-gated
  revocation action after conformance testing exposed that missing boundary.

The remaining production gates are narrower: publish the contract under a
named v1.1 identifier, make TPSE's installation lock verify the full-pack
digest, strengthen decision-bearing artifact schemas, prove external handler
dispatch and rollback, then tag the first pack releases. The repository and
catalog may be public while incubating; an incubating pack is not an
installation or authority grant.
