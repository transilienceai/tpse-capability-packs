#!/usr/bin/env node
import { mkdir, writeFile } from "node:fs/promises";
import { resolve } from "node:path";

const root = resolve(import.meta.dirname, "..");
const apiVersion = "transilience.ai/plugin/v1";
const core = ">=0.1.0 <0.2.0";

const effects = (reach = "internal", changes = false, reversible = true, attributed = true) => ({
  reach,
  changes,
  reversible,
  attributed,
});
const permission = ({ network = [], secrets = [], filesystem = "none", dataAccess = [], externalEffects = effects() } = {}) => ({
  network,
  secrets,
  filesystem,
  dataAccess,
  externalEffects,
});
const artifact = (id, name, properties) => ({
  id,
  name,
  type: `${id.replaceAll("-", "/")}/v1`,
  schema: `schemas/${id}-v1.json`,
  schemaVersion: "1",
  properties,
});
const skill = (id, name, role, description, capability) => ({ id, name, role, description, capability });
const tool = (id, name, description, capabilities, permissions, requirements = undefined) => ({
  id,
  name,
  description,
  runtime: "declarative",
  providesCapabilities: capabilities,
  ...(permissions ? { permissions } : {}),
  ...(requirements ? { requirements } : {}),
});
const recordArray = (required, properties) => ({
  type: "array",
  items: {
    type: "object",
    required,
    properties,
    additionalProperties: true,
  },
});

const commonProperties = {
  summary: { type: "string" },
  items: { type: "array", items: { type: "object" } },
  gaps: { type: "array", items: { type: "object" } },
  provenance: { type: "object" },
};

const packs = [
  {
    dir: "source-control",
    id: "transilience.source-control",
    name: "Source Control",
    description: "Provider-neutral repository, branch, pull-request, and change-management evidence with separately gated write actions.",
    permissions: permission({ network: ["github.com", "gitlab.com", "bitbucket.org"], secrets: ["source-control-oauth"], filesystem: "workspace-write", dataAccess: ["metadata", "source-code"], externalEffects: effects("customer-account", true, true, true) }),
    integrations: [{ id: "source-control-account", name: "Source control account", description: "Connect selected organizations and repositories through provider consent.", runtime: "declarative", auth: "oauth2", providesCapabilities: ["source-control.connection"] }],
    tools: [
      tool("repository-metadata-reader", "Repository metadata reader", "Read repository identities, revisions, settings, protections, and pull-request metadata.", ["source-control.repository.metadata", "source-control.change-evidence.read"], permission({ network: ["github.com", "gitlab.com", "bitbucket.org"], secrets: ["source-control-oauth"], dataAccess: ["metadata"], externalEffects: effects("customer-account") })),
      tool("repository-content-reader", "Repository content reader", "Materialize an exact selected revision in an isolated workspace.", ["source-control.repository.snapshot"], permission({ network: ["github.com", "gitlab.com", "bitbucket.org"], secrets: ["source-control-oauth"], filesystem: "workspace-write", dataAccess: ["source-code"], externalEffects: effects("customer-account") }), { decisions: [{ id: "read-source-code", reason: "Repository contents may contain proprietary code or embedded secrets." }] }),
      tool("pull-request-writer", "Pull request writer", "Open a reviewable pull request without merging or deploying it.", ["source-control.pull-request.create"], permission({ network: ["github.com", "gitlab.com", "bitbucket.org"], secrets: ["source-control-oauth"], filesystem: "workspace-read", dataAccess: ["source-code"], externalEffects: effects("customer-account", true, true, true) }), { decisions: [{ id: "approve-pull-request", reason: "Creating a pull request is an attributed customer-account change." }] }),
    ],
    artifacts: [
      artifact("source-control-repository-catalog", "Repository catalog", { ...commonProperties, repositories: { type: "array", items: { type: "object" } }, revision: { type: "string" } }),
      artifact("source-control-change-model", "Change-control model", { ...commonProperties, protections: { type: "array", items: { type: "object" } }, changes: { type: "array", items: { type: "object" } } }),
      artifact("source-control-assurance", "Source-control assurance", { ...commonProperties, findings: { type: "array", items: { type: "object" } }, recommendations: { type: "array", items: { type: "object" } } }),
    ],
    skills: [
      skill("collect-repository-state", "Collect Repository State", "collect", "Collect exact repository revisions, settings, protections, and change evidence without changing provider state.", "source-control.collect"),
      skill("normalize-change-evidence", "Normalize Change Evidence", "normalize", "Normalize provider-specific repository and pull-request observations into stable source-control artifacts.", "source-control.normalize"),
      skill("source-control-policy-kb", "Source Control Policy Knowledge", "know", "Apply versioned branch, review, change-management, and provenance expectations.", "source-control.knowledge"),
      skill("model-change-controls", "Model Change Controls", "model", "Model effective review, protection, approval, and release paths at an exact revision.", "source-control.model"),
      skill("assess-change-gaps", "Assess Change Gaps", "decide", "Identify missing change controls, coverage gaps, business risk, and the smallest defensible next action.", "source-control.assess"),
      skill("package-source-control-evidence", "Package Source Control Evidence", "package", "Package concise source-control findings with revision, source, confidence, gaps, and control-ready evidence.", "source-control.package"),
    ],
    agents: [
      { id: "source-control-collector", name: "Source Control Collector", mission: "Maintain revision-scoped repository and change-management evidence.", skills: ["collect-repository-state", "normalize-change-evidence"], capabilities: ["source-control.collect", "source-control.normalize"] },
      { id: "change-assurance-analyst", name: "Change Assurance Analyst", mission: "Explain whether software changes are protected, reviewed, attributable, and evidenced.", skills: ["source-control-policy-kb", "model-change-controls", "assess-change-gaps", "package-source-control-evidence"], capabilities: ["source-control.model", "source-control.assess", "source-control.package"] },
    ],
    goal: { id: "establish-change-assurance", name: "Establish change assurance", question: "Are software changes reviewed, protected, attributable, and evidenced?" },
    view: { renderer: "findings", rowsPath: "findings", columns: ["severity", "repository", "finding", "recommendation"] },
  },
  {
    dir: "code-assurance", id: "transilience.code-assurance", name: "Code Assurance",
    description: "Commit-scoped SAST, secret detection, SCA, SBOM, license, dataflow, risk, and verification capabilities.",
    dependencies: { "transilience.source-control": "^0.1.0" },
    permissions: permission({ network: ["api.osv.dev"], filesystem: "workspace-write", dataAccess: ["source-code"], externalEffects: effects("internal") }),
    tools: [
      tool("sast-runner", "SAST runner", "Run versioned static-analysis and secret rules against an exact repository snapshot.", ["code.sast.scan", "code.secrets.scan"], permission({ filesystem: "workspace-read", dataAccess: ["source-code"] })),
      tool("sbom-generator", "SBOM generator", "Generate CycloneDX and SPDX component inventories from supported dependency manifests.", ["code.sbom.generate"], permission({ filesystem: "workspace-read", dataAccess: ["source-code"] })),
      tool("sca-resolver", "SCA advisory resolver", "Resolve dependency advisories, CVSS, fixed versions, licenses, and direct/transitive paths.", ["code.sca.resolve"], permission({ network: ["api.osv.dev"], filesystem: "workspace-read", dataAccess: ["source-code"] })),
      tool("code-dataflow-engine", "Code dataflow engine", "Build language-aware dataflow, taint, dependency, and trust-boundary graphs.", ["code.dataflow.build"], permission({ filesystem: "workspace-read", dataAccess: ["source-code"] })),
    ],
    artifacts: [
      artifact("code-source-inventory", "Source inventory", { ...commonProperties, revision: { type: "string" }, files: { type: "array", items: { type: "object" } }, dependencies: { type: "array", items: { type: "object" } } }),
      artifact("code-assurance-model", "Code assurance model", { ...commonProperties, findings: { type: "array", items: { type: "object" } }, dataflows: { type: "array", items: { type: "object" } }, sboms: { type: "array", items: { type: "object" } } }),
      artifact("code-risk-register", "Code risk register", { ...commonProperties, risks: { type: "array", items: { type: "object" } }, recommendations: { type: "array", items: { type: "object" } }, conclusion: { type: "string" } }),
    ],
    skills: [
      skill("collect-code-evidence", "Collect Code Evidence", "collect", "Collect commit-scoped files, manifests, settings, scanner diagnostics, and coverage gaps.", "code.collect"),
      skill("normalize-code-inventory", "Normalize Code Inventory", "normalize", "Normalize languages, files, dependencies, findings, confidence, and stable fingerprints.", "code.normalize"),
      skill("code-rule-kb", "Code Rule Knowledge", "know", "Apply versioned SAST, secret, license, and vulnerability-advisory knowledge without inventing a passing result when a lookup fails.", "code.knowledge"),
      skill("model-code-risk", "Model Code Risk", "model", "Build dataflow, dependency, trust-boundary, and source-to-sink models with language-tier confidence.", "code.model"),
      skill("prioritize-code-remediation", "Prioritize Code Remediation", "decide", "Rank SAST, SCA, secret, and license work by exploitability, business consequence, effort, and verification path.", "code.assess"),
      skill("package-code-assurance", "Package Code Assurance", "package", "Package SAST, SCA, SBOM, dataflow, risk, coverage, and remediation into traceable outcomes.", "code.package"),
    ],
    agents: [
      { id: "code-collector", name: "Code Collector", mission: "Maintain commit-scoped source and dependency evidence without changing repositories.", skills: ["collect-code-evidence", "normalize-code-inventory"], capabilities: ["code.collect", "code.normalize"] },
      { id: "code-assurance-analyst", name: "Code Assurance Analyst", mission: "Explain exploitable source and dataflow risk with honest language-tier coverage.", skills: ["code-rule-kb", "model-code-risk", "prioritize-code-remediation"], capabilities: ["code.model", "code.assess"] },
      { id: "software-supply-chain-analyst", name: "Software Supply Chain Analyst", mission: "Own SBOM, SCA, license, dependency-path, and fixed-version outcomes.", skills: ["code-rule-kb", "prioritize-code-remediation", "package-code-assurance"], capabilities: ["code.supply-chain", "code.package"] },
    ],
    goal: { id: "assess-software-assurance", name: "Assess software assurance", question: "What source, dependency, secret, and software-supply-chain risks matter, and what should we fix first?" },
    view: { renderer: "findings", rowsPath: "risks", columns: ["severity", "component", "why", "recommendation"] },
  },
  {
    dir: "ai-security",
    id: "transilience.ai-security",
    name: "AI Security",
    article: "an",
    description: "Provider-neutral, evidence-led AI inventory, posture, attack-path, runtime, and software-supply-chain assurance adapted from Denali's public security contracts.",
    permissions: permission({
      network: ["aws-api", "azure-api", "gcp-api", "microsoft-graph", "github.com", "approved-mcp-endpoint"],
      secrets: ["cloud-session-credentials", "identity-audit-credentials", "source-control-oauth", "mcp-connection-credentials"],
      filesystem: "workspace-write",
      dataAccess: ["metadata", "source-code", "customer-content"],
      externalEffects: effects("customer-account"),
    }),
    integrations: [
      { id: "ai-cloud-account", name: "AI cloud account", description: "Connect selected AWS, Azure, or GCP scopes with short-lived, read-only credentials for AI control-plane and bounded audit metadata.", runtime: "declarative", auth: "short-lived-credentials", providesCapabilities: ["ai-security.cloud.connection"] },
      { id: "ai-source-control-account", name: "AI source repository", description: "Connect selected repositories through provider consent; source content remains a separately approved read.", runtime: "declarative", auth: "oauth2", providesCapabilities: ["ai-security.repository.connection"] },
      { id: "ai-identity-activity-source", name: "AI identity activity", description: "Connect a selected identity audit source for AI application inventory, consent, and sign-in metadata.", runtime: "declarative", auth: "oauth2", providesCapabilities: ["ai-security.identity.connection"] },
      { id: "ai-mcp-endpoint", name: "AI MCP endpoint", description: "Register an approved MCP endpoint for metadata-only protocol observation.", runtime: "declarative", auth: "custom", providesCapabilities: ["ai-security.mcp.connection"] },
    ],
    tools: [
      tool("ai-control-plane-reader", "AI control-plane reader", "Collect bounded AI resource, relationship, configuration, governance, identity, and runtime-audit metadata from approved cloud and identity scopes.", ["ai-security.control-plane.read", "ai-security.runtime.read"], permission({ network: ["aws-api", "azure-api", "gcp-api", "microsoft-graph"], secrets: ["cloud-session-credentials", "identity-audit-credentials"], filesystem: "workspace-write", dataAccess: ["metadata"], externalEffects: effects("customer-account") })),
      tool("ai-repository-inspector", "AI repository inspector", "Inspect one exact repository revision for AI frameworks, providers, models, MCP declarations, deployment identifiers, guardrail use, and dependency manifests without executing repository code.", ["ai-security.repository.inspect"], permission({ network: ["github.com"], secrets: ["source-control-oauth"], filesystem: "workspace-write", dataAccess: ["source-code"], externalEffects: effects("customer-account") }), { decisions: [{ id: "read-ai-source-code", reason: "AI discovery may require reading proprietary source at an exact approved revision." }] }),
      tool("ai-mcp-observer", "AI MCP metadata observer", "Call only MCP initialize and tools/list against one approved HTTP endpoint; never invoke a discovered tool.", ["ai-security.mcp.observe"], permission({ network: ["approved-mcp-endpoint"], secrets: ["mcp-connection-credentials"], filesystem: "workspace-write", dataAccess: ["metadata"], externalEffects: effects("customer-account") }), { decisions: [{ id: "observe-ai-mcp-endpoint", reason: "The approved endpoint will receive a bounded protocol initialization and tool-list request." }] }),
      tool("ai-evidence-importer", "AI evidence importer", "Import bounded OCSF findings, provider-neutral activity, Syft SBOM, and Grype vulnerability evidence while discarding arbitrary source payloads.", ["ai-security.evidence.import"], permission({ filesystem: "workspace-read", dataAccess: ["metadata", "customer-content"] })),
      tool("ai-security-correlator", "AI security correlator", "Evaluate deterministic control, runtime, software-supply-chain, and capability-path rules over normalized evidence without changing external systems.", ["ai-security.correlate", "ai-security.detect"], permission({ filesystem: "workspace-read", dataAccess: ["metadata"] })),
    ],
    artifacts: [
      artifact("ai-security-evidence-ledger", "AI security evidence ledger", {
        ...commonProperties,
        observations: recordArray(["id", "source", "plane", "scope", "collectedAt", "locator", "digest", "payloadClass"], {
          id: { type: "string" },
          source: { type: "string" },
          plane: { type: "string" },
          scope: { type: "object" },
          collectedAt: { type: "string", pattern: "^\\d{4}-\\d{2}-\\d{2}T" },
          locator: { type: "string" },
          digest: { type: "string", pattern: "^sha256:" },
          payloadClass: { enum: ["inventory", "configuration_finding", "runtime_activity", "software_component", "vulnerability", "coverage"] },
        }),
        imports: recordArray(["source", "format", "digest", "state"], {
          source: { type: "string" },
          format: { enum: ["ocsf", "activity_json", "syft_json", "grype_json", "provider_native"] },
          digest: { type: "string", pattern: "^sha256:" },
          state: { enum: ["complete", "partial", "failed", "not_supported", "unknown"] },
        }),
        coverage: recordArray(["source", "plane", "scope", "state"], {
          source: { type: "string" },
          plane: { type: "string" },
          scope: { type: "object" },
          state: { enum: ["complete", "partial", "failed", "not_supported", "unknown"] },
        }),
      }),
      artifact("ai-security-inventory", "AI security inventory", {
        ...commonProperties,
        assets: recordArray(["id", "kind", "lifecycle", "governance", "assertion", "confidence", "evidenceRefs"], {
          id: { type: "string" },
          kind: { enum: ["ai_application", "ai_agent", "ai_model", "ai_model_artifact", "mcp_server", "ai_tool", "ai_guardrail", "ai_pipeline", "ai_datastore", "ai_workload", "ai_framework", "code_repository", "cloud_resource", "identity", "application_endpoint", "software_component"] },
          lifecycle: { enum: ["active", "withdrawn", "unknown"] },
          governance: { enum: ["approved", "unreviewed", "unwanted"] },
          assertion: { enum: ["declared", "inferred", "observed", "externally_verified"] },
          confidence: { type: "number", minimum: 0, maximum: 1 },
          evidenceRefs: { type: "array", items: { type: "string" } },
        }),
        relationships: recordArray(["id", "kind", "sourceId", "targetId", "category", "assertion", "confidence", "evidenceRefs"], {
          id: { type: "string" },
          kind: { enum: ["can_invoke", "can_read", "can_write", "runs_as", "reaches", "influences", "uses", "hosted_on", "defined_in", "deployed_by", "protected_by", "trains_on", "connects_to", "exposes", "contains_component", "depends_on"] },
          sourceId: { type: "string" },
          targetId: { type: "string" },
          category: { enum: ["capability", "influence", "topology"] },
          assertion: { enum: ["declared", "inferred", "observed", "externally_verified"] },
          confidence: { type: "number", minimum: 0, maximum: 1 },
          evidenceRefs: { type: "array", items: { type: "string" } },
        }),
        coverage: recordArray(["source", "plane", "scope", "state", "authorizesWithdrawal"], {
          source: { type: "string" },
          plane: { type: "string" },
          scope: { type: "object" },
          state: { enum: ["complete", "partial", "failed", "not_supported", "unknown"] },
          authorizesWithdrawal: { type: "boolean" },
        }),
        configurationFindings: { type: "array", items: { type: "object" } },
        runtimeActivity: { type: "array", items: { type: "object" } },
        softwareComponents: { type: "array", items: { type: "object" } },
        vulnerabilities: { type: "array", items: { type: "object" } },
      }),
      artifact("ai-security-exposure-model", "AI security exposure model", {
        ...commonProperties,
        findings: recordArray(["id", "severity", "assetIds", "evidenceRefs", "coverageState"], {
          id: { type: "string" },
          severity: { enum: ["critical", "high", "medium", "low", "informational"] },
          assetIds: { type: "array", items: { type: "string" } },
          evidenceRefs: { type: "array", items: { type: "string" } },
          coverageState: { enum: ["complete", "partial", "failed", "not_supported", "unknown"] },
        }),
        attackPaths: recordArray(["id", "nodeIds", "relationshipIds", "confidence", "evidenceRefs"], {
          id: { type: "string" },
          nodeIds: { type: "array", items: { type: "string" }, minItems: 2 },
          relationshipIds: { type: "array", items: { type: "string" }, minItems: 1 },
          confidence: { type: "number", minimum: 0, maximum: 1 },
          evidenceRefs: { type: "array", items: { type: "string" } },
        }),
        activity: recordArray(["id", "observedAt", "category", "outcome", "evidenceRefs"], {
          id: { type: "string" },
          observedAt: { type: "string", pattern: "^\\d{4}-\\d{2}-\\d{2}T" },
          category: { type: "string" },
          actor: { type: "string" },
          outcome: { enum: ["success", "failure", "unknown"] },
          evidenceRefs: { type: "array", items: { type: "string" } },
        }),
        detections: recordArray(["id", "ruleId", "fingerprint", "severity", "evidenceRefs", "coverageState"], {
          id: { type: "string" },
          ruleId: { type: "string" },
          fingerprint: { type: "string" },
          severity: { enum: ["critical", "high", "medium", "low", "informational"] },
          evidenceRefs: { type: "array", items: { type: "string" } },
          coverageState: { enum: ["complete", "partial", "failed", "not_supported", "unknown"] },
        }),
        vulnerabilities: { type: "array", items: { type: "object" } },
      }),
      artifact("ai-security-outcome", "AI security outcome", {
        ...commonProperties,
        jobProfile: { enum: ["inventory", "posture", "attack-paths", "runtime", "supply-chain"] },
        risks: recordArray(["id", "severity", "why", "confidence", "evidenceRefs"], {
          id: { type: "string" },
          system: { type: "string" },
          severity: { enum: ["critical", "high", "medium", "low", "informational"] },
          why: { type: "string" },
          confidence: { type: "number", minimum: 0, maximum: 1 },
          evidenceRefs: { type: "array", items: { type: "string" } },
        }),
        recommendations: recordArray(["id", "action", "priority", "verification"], {
          id: { type: "string" },
          action: { type: "string" },
          priority: { type: "integer", minimum: 1 },
          verification: { type: "string" },
        }),
        decisionsNeeded: { type: "array", items: { type: "object" } },
        conclusions: { type: "array", items: { type: "object" } },
        coverageSummary: { type: "object" },
      }),
    ],
    stageArtifacts: {
      collect: "ai-security-evidence-ledger",
      normalize: "ai-security-inventory",
      model: "ai-security-exposure-model",
      decide: "ai-security-outcome",
      package: "ai-security-outcome",
    },
    skills: [
      skill("collect-ai-security-evidence", "Collect AI Security Evidence", "collect", "Collect bounded AI control-plane, repository, identity, MCP metadata, runtime, finding, SBOM, and vulnerability evidence with independent coverage by source and plane.", "ai-security.collect"),
      skill("normalize-ai-security-inventory", "Normalize AI Security Inventory", "normalize", "Normalize provider-specific assets, assertions, relationships, evidence, governance, lifecycle, activity, findings, and coverage into stable provider-neutral contracts.", "ai-security.normalize"),
      skill("ai-security-control-kb", "AI Security Control Knowledge", "know", "Apply versioned AI asset, relationship, control, OWASP LLM, MITRE ATLAS, runtime-rule, and software-supply-chain knowledge without turning taxonomy into observed fact.", "ai-security.knowledge"),
      skill("model-ai-security-exposure", "Model AI Security Exposure", "model", "Build only evidence-backed code-to-cloud, identity-to-agent-to-tool-to-data, guardrail, runtime, and dependency paths from exact identifiers.", "ai-security.model"),
      skill("prioritize-ai-security-risk", "Prioritize AI Security Risk", "decide", "Separate inventory, findings, activity, detections, and correlated consequences; rank the few actions that remove the most evidenced AI risk.", "ai-security.assess"),
      skill("package-ai-security-outcome", "Package AI Security Outcome", "package", "Package the selected AI security job as a concise inventory, posture, path, runtime, or supply-chain outcome with coverage, evidence, decisions, and verification.", "ai-security.package"),
    ],
    agents: [
      { id: "ai-evidence-curator", name: "AI Evidence Curator", mission: "Own bounded collection, normalization, stable identity, provenance, and coverage across AI code, cloud, identity, MCP, runtime, and imported evidence.", skills: ["collect-ai-security-evidence", "normalize-ai-security-inventory"], capabilities: ["ai-security.collect", "ai-security.normalize"], owns: ["ai-security-inventory"], produces: ["ai-security-evidence-ledger", "ai-security-inventory"] },
      { id: "ai-security-analyst", name: "AI Security Analyst", mission: "Own AI control knowledge, evidence-led exposure paths, deterministic detections, risk decisions, and audience-safe outcomes.", skills: ["ai-security-control-kb", "model-ai-security-exposure", "prioritize-ai-security-risk", "package-ai-security-outcome"], capabilities: ["ai-security.model", "ai-security.assess", "ai-security.package"], owns: ["ai-security-outcome"], produces: ["ai-security-exposure-model", "ai-security-outcome"] },
    ],
    goals: [
      { id: "inventory-ai-estate", name: "Inventory the AI estate", question: "What AI applications, agents, models, MCP servers, tools, guardrails, datastores, workloads, identities, code, and dependencies exist, and what coverage is missing?" },
      { id: "assess-ai-posture", name: "Assess AI security posture", question: "Which AI configurations, permissions, guardrail, logging, confirmation, governance, and exposure controls are weak or unverified?" },
      { id: "trace-ai-attack-paths", name: "Trace AI attack paths", question: "Which evidence-backed identity-to-agent-to-tool-to-data and code-to-cloud paths create material AI security consequences?" },
      { id: "monitor-ai-runtime", name: "Monitor AI runtime", question: "What AI activity and deterministic detections occurred, what remains unresolved, and what is outside telemetry coverage?" },
      { id: "review-ai-supply-chain", name: "Review the AI supply chain", question: "Which AI frameworks, models, MCP servers, tools, packages, and deployment artifacts create provenance or vulnerability risk?" },
    ],
    integrityRules: [
      "Keep inventory assertions, configuration findings, runtime activity, deterministic detections, and correlated risks as separate evidence classes.",
      "Create assets and relationships only from exact, independently observed identifiers; names, shared models, descriptions, and visual proximity are not joins.",
      "Only complete positive coverage for the same source, plane, and scope may authorize withdrawal or a clean result.",
      "Partial, failed, unsupported, or unknown coverage never becomes a passing or empty result.",
      "Retain bounded metadata and hashes by default; exclude prompts, responses, secret values, source snippets, arbitrary OCSF payloads, and model data-plane content.",
      "Limit live MCP observation to initialize and tools/list; discovering a tool never proves that it was invoked.",
    ],
    view: { renderer: "findings", rowsPath: "risks", columns: ["severity", "system", "why", "confidence"] },
  },
  {
    dir: "data-security", id: "transilience.data-security", name: "Data Security",
    description: "Metadata-first data discovery, separately approved bounded content classification, dataflow, obligation, and risk analysis.",
    permissions: permission({ network: ["aws-api", "database-endpoint"], secrets: ["data-source-credentials"], filesystem: "workspace-write", dataAccess: ["metadata", "customer-content", "regulated-data"], externalEffects: effects("customer-account") }),
    integrations: [{ id: "data-source", name: "Data source", description: "Register S3, database, SaaS, or path-backed data sources with separate metadata and content grants.", runtime: "declarative", auth: "custom", providesCapabilities: ["data.source.connection"] }],
    tools: [
      tool("data-metadata-enumerator", "Data metadata enumerator", "Enumerate object, table, and field metadata without reading content.", ["data.source.enumerate"], permission({ network: ["aws-api", "database-endpoint"], secrets: ["data-source-credentials"], dataAccess: ["metadata"], externalEffects: effects("customer-account") })),
      tool("bounded-content-reader", "Bounded content reader", "Read only the approved bounded sample and record every content read.", ["data.content.sample"], permission({ network: ["aws-api", "database-endpoint"], secrets: ["data-source-credentials"], filesystem: "workspace-write", dataAccess: ["customer-content", "regulated-data"], externalEffects: effects("customer-account") }), { decisions: [{ id: "approve-content-read", reason: "Classification requires reading customer content rather than metadata alone." }] }),
      tool("data-classifier", "Data classifier", "Apply versioned, redacting detector packs to approved samples.", ["data.content.classify"], permission({ filesystem: "workspace-read", dataAccess: ["customer-content", "regulated-data"] })),
    ],
    artifacts: [
      artifact("data-catalog", "Data catalog", { ...commonProperties, sources: { type: "array", items: { type: "object" } }, objects: { type: "array", items: { type: "object" } } }),
      artifact("data-flow-model", "Data flow model", { ...commonProperties, nodes: { type: "array", items: { type: "object" } }, edges: { type: "array", items: { type: "object" } }, classifications: { type: "array", items: { type: "object" } } }),
      artifact("data-risk-register", "Data risk register", { ...commonProperties, risks: { type: "array", items: { type: "object" } }, obligations: { type: "array", items: { type: "object" } }, recommendations: { type: "array", items: { type: "object" } } }),
    ],
    skills: [
      skill("collect-data-metadata", "Collect Data Metadata", "collect", "Enumerate source metadata first and distinguish connected, denied, failed, and looked-found-none states.", "data.collect"),
      skill("normalize-data-catalog", "Normalize Data Catalog", "normalize", "Normalize sources, objects, tables, fields, owners, content identities, and collection coverage.", "data.normalize"),
      skill("data-classification-kb", "Data Classification Knowledge", "know", "Apply versioned sensitive-data, credential, privacy, and regulatory detector knowledge with redacted evidence.", "data.knowledge"),
      skill("model-data-flows", "Model Data Flows", "model", "Model classified data movement, identity, storage, applications, processors, and trust boundaries.", "data.model"),
      skill("assess-data-risk", "Assess Data Risk", "decide", "Assess exposure, obligation, scope, confidence, unknowns, and the safest next evidence or remediation action.", "data.assess"),
      skill("package-data-assurance", "Package Data Assurance", "package", "Package catalog, classifications, flows, risks, read audit, gaps, and recommendations.", "data.package"),
    ],
    agents: [
      { id: "data-source-collector", name: "Data Source Collector", mission: "Maintain a metadata-first inventory and an attributable audit of approved content reads.", skills: ["collect-data-metadata", "normalize-data-catalog"], capabilities: ["data.collect", "data.normalize"] },
      { id: "sensitive-data-analyst", name: "Sensitive Data Analyst", mission: "Classify sensitive data honestly and explain regulatory, control, and business implications.", skills: ["data-classification-kb", "assess-data-risk"], capabilities: ["data.classify", "data.assess"] },
      { id: "data-flow-analyst", name: "Data Flow Analyst", mission: "Explain where sensitive data moves, who can reach it, and where evidence is incomplete.", skills: ["model-data-flows", "package-data-assurance"], capabilities: ["data.model", "data.package"] },
    ],
    goal: { id: "understand-sensitive-data", name: "Understand sensitive data", question: "Where is sensitive data, how does it move, what is exposed, and what must we decide or fix?" },
    view: { renderer: "findings", rowsPath: "risks", columns: ["severity", "source", "dataClass", "recommendation"] },
  },
  {
    dir: "cloud-assurance", id: "transilience.cloud-assurance", name: "Cloud Assurance",
    description: "Multi-cloud inventory, CSPM, topology, coverage, attack-surface, delta, and remediation-priority capabilities.",
    permissions: permission({ network: ["aws-api", "azure-api", "gcp-api"], secrets: ["cloud-session-credentials"], filesystem: "workspace-write", dataAccess: ["metadata"], externalEffects: effects("customer-account") }),
    integrations: [{ id: "cloud-account", name: "Cloud account", description: "Connect selected AWS, Azure, or GCP scopes using short-lived read-only credentials.", runtime: "declarative", auth: "short-lived-credentials", providesCapabilities: ["cloud.connection"] }],
    tools: [
      tool("cloud-inventory-reader", "Cloud inventory reader", "Collect accounts, regions, resources, identities, and relationships.", ["cloud.inventory.collect"], permission({ network: ["aws-api", "azure-api", "gcp-api"], secrets: ["cloud-session-credentials"], filesystem: "workspace-write", dataAccess: ["metadata"], externalEffects: effects("customer-account") })),
      tool("cloud-posture-scanner", "Cloud posture scanner", "Run a versioned posture profile and preserve service errors and raw configuration.", ["cloud.posture.scan"], permission({ network: ["aws-api", "azure-api", "gcp-api"], secrets: ["cloud-session-credentials"], filesystem: "workspace-write", dataAccess: ["metadata"], externalEffects: effects("customer-account") })),
      tool("cloud-topology-builder", "Cloud topology builder", "Build deterministic resource, trust, network, and service relationships.", ["cloud.topology.build"], permission({ filesystem: "workspace-read", dataAccess: ["metadata"] })),
    ],
    artifacts: [
      artifact("cloud-inventory", "Cloud inventory", { ...commonProperties, accounts: { type: "array", items: { type: "object" } }, resources: { type: "array", items: { type: "object" } }, relationships: { type: "array", items: { type: "object" } } }),
      artifact("cloud-posture", "Cloud posture", { ...commonProperties, findings: { type: "array", items: { type: "object" } }, checks: { type: "array", items: { type: "object" } }, errors: { type: "array", items: { type: "object" } } }),
      artifact("cloud-assurance-outcome", "Cloud assurance outcome", { ...commonProperties, risks: { type: "array", items: { type: "object" } }, deltas: { type: "array", items: { type: "object" } }, recommendations: { type: "array", items: { type: "object" } } }),
    ],
    skills: [
      skill("collect-cloud-inventory", "Collect Cloud Inventory", "collect", "Collect read-only cloud inventory with explicit account, region, service, and permission coverage.", "cloud.collect"),
      skill("normalize-cloud-findings", "Normalize Cloud Findings", "normalize", "Normalize posture findings, raw configuration, duplicates, service errors, and scanner provenance.", "cloud.normalize"),
      skill("cloud-control-kb", "Cloud Control Knowledge", "know", "Apply versioned hardening, compliance, exposure, and provider-control knowledge.", "cloud.knowledge"),
      skill("model-cloud-attack-surface", "Model Cloud Attack Surface", "model", "Model public entry points, trust, topology, identity reach, and crown-jewel paths.", "cloud.model"),
      skill("prioritize-cloud-remediation", "Prioritize Cloud Remediation", "decide", "Rank fixes by business impact, attack-path reduction, effort, confidence, and verification.", "cloud.assess"),
      skill("package-cloud-assurance", "Package Cloud Assurance", "package", "Package posture, coverage, service errors, risk, deltas, and action with exact provenance.", "cloud.package"),
    ],
    agents: [
      { id: "cloud-inventory-collector", name: "Cloud Inventory Collector", mission: "Maintain a coverage-honest inventory and cloud topology.", skills: ["collect-cloud-inventory", "normalize-cloud-findings"], capabilities: ["cloud.collect", "cloud.normalize"] },
      { id: "cloud-posture-analyst", name: "Cloud Posture Analyst", mission: "Explain configuration and attack-surface risk and prioritize verifiable cloud fixes.", skills: ["cloud-control-kb", "model-cloud-attack-surface", "prioritize-cloud-remediation", "package-cloud-assurance"], capabilities: ["cloud.model", "cloud.assess", "cloud.package"] },
    ],
    goal: { id: "assess-cloud-assurance", name: "Assess cloud assurance", question: "What exists, what is exposed or failing, why does it matter, and what should we fix first?" },
    view: { renderer: "findings", rowsPath: "risks", columns: ["severity", "resource", "why", "recommendation"] },
  },
  {
    dir: "identity-assurance", id: "transilience.identity-assurance", name: "Identity Assurance",
    description: "Identity inventory, entitlement normalization, privilege paths, MFA/lifecycle controls, and decision-quality user access review.",
    permissions: permission({ network: ["okta-api", "microsoft-graph", "google-admin"], secrets: ["identity-read-credentials", "identity-write-credentials"], filesystem: "workspace-write", dataAccess: ["metadata", "customer-content"], externalEffects: effects("customer-account", true, true, true) }),
    integrations: [{ id: "identity-provider", name: "Identity provider", description: "Connect selected identity systems with read-only evidence scopes and separately granted action scopes.", runtime: "declarative", auth: "oauth2", providesCapabilities: ["identity.connection"] }],
    tools: [
      tool("identity-directory-reader", "Identity directory reader", "Read identities, groups, roles, grants, status, MFA, and lifecycle metadata.", ["identity.directory.collect"], permission({ network: ["okta-api", "microsoft-graph", "google-admin"], secrets: ["identity-read-credentials"], filesystem: "workspace-write", dataAccess: ["metadata", "customer-content"], externalEffects: effects("customer-account") })),
      tool("entitlement-graph-builder", "Entitlement graph builder", "Build effective direct, inherited, trust, and privilege-escalation relationships.", ["identity.entitlements.model"], permission({ filesystem: "workspace-read", dataAccess: ["metadata", "customer-content"] })),
      tool("access-review-evaluator", "Access review evaluator", "Evaluate stale, privileged, conflicting, orphaned, and policy-exception access.", ["identity.access-review.evaluate"], permission({ filesystem: "workspace-read", dataAccess: ["metadata", "customer-content"] })),
      tool("identity-access-revoker", "Identity access revoker", "Apply only named approval-bound access revocations and preserve before, after, and verification receipts.", ["identity.access.revoke"], permission({ network: ["okta-api", "microsoft-graph", "google-admin"], secrets: ["identity-write-credentials"], dataAccess: ["metadata", "customer-content"], externalEffects: effects("customer-account", true, true, true) }), { decisions: [{ id: "approve-access-revocation", reason: "Revoking identity access changes a customer identity system and may interrupt legitimate work." }] }),
    ],
    artifacts: [
      artifact("identity-inventory", "Identity inventory", { ...commonProperties, principals: { type: "array", items: { type: "object" } }, entitlements: { type: "array", items: { type: "object" } } }),
      artifact("identity-access-model", "Identity access model", { ...commonProperties, nodes: { type: "array", items: { type: "object" } }, edges: { type: "array", items: { type: "object" } }, exceptions: { type: "array", items: { type: "object" } } }),
      artifact("identity-access-review", "Identity access review", { ...commonProperties, reviews: { type: "array", items: { type: "object" } }, risks: { type: "array", items: { type: "object" } }, recommendations: { type: "array", items: { type: "object" } }, conclusion: { type: "string" } }),
    ],
    skills: [
      skill("collect-identity-state", "Collect Identity State", "collect", "Collect identities, groups, roles, grants, sessions, MFA, lifecycle, and source coverage read-only.", "identity.collect"),
      skill("normalize-identity-entitlements", "Normalize Identity Entitlements", "normalize", "Normalize principals, effective entitlements, trust, ownership, employment state, and review scope.", "identity.normalize"),
      skill("access-policy-kb", "Access Policy Knowledge", "know", "Apply versioned least-privilege, MFA, segregation-of-duties, lifecycle, and exception knowledge.", "identity.knowledge"),
      skill("model-access-paths", "Model Access Paths", "model", "Model direct, inherited, cross-account, service, and privilege-escalation paths with evidence.", "identity.model"),
      skill("perform-access-review", "Perform Access Review", "decide", "Produce review decisions with why, risk, recommendation, owner, confidence, and unresolved evidence.", "identity.assess"),
      skill("package-access-assurance", "Package Access Assurance", "package", "Package review population, exceptions, risk, conclusions, decisions needed, and exact source traceability.", "identity.package"),
    ],
    agents: [
      { id: "identity-collector", name: "Identity Collector", mission: "Maintain a current, coverage-honest identity and entitlement inventory.", skills: ["collect-identity-state", "normalize-identity-entitlements"], capabilities: ["identity.collect", "identity.normalize"] },
      { id: "access-review-analyst", name: "Access Review Analyst", mission: "Own user-access-review conclusions, risks, recommendations, decisions, and follow-up verification.", skills: ["access-policy-kb", "model-access-paths", "perform-access-review", "package-access-assurance"], capabilities: ["identity.model", "identity.assess", "identity.package"] },
    ],
    goal: { id: "review-user-access", name: "Review user access", question: "Who has inappropriate, stale, privileged, or conflicting access, why does it matter, and what should change?" },
    view: { renderer: "findings", rowsPath: "reviews", columns: ["principal", "access", "risk", "recommendation", "decision"] },
  },
  {
    dir: "business-context", id: "transilience.business-context", name: "Business Context",
    description: "Evidence-linked organization, application, owner, vendor, policy, objective, and customer-confirmed business context.",
    permissions: permission({ network: ["public-web"], filesystem: "workspace-write", dataAccess: ["metadata", "customer-content", "regulated-data"], externalEffects: effects("public") }),
    tools: [
      tool("business-document-reader", "Business document reader", "Read approved policies, procedures, architecture, vendor, and organization documents.", ["business.documents.read"], permission({ filesystem: "workspace-read", dataAccess: ["customer-content", "regulated-data"] })),
      tool("public-business-researcher", "Public business researcher", "Read public organization context without probing assets outside declared ownership.", ["business.public-context.collect"], permission({ network: ["public-web"], dataAccess: ["metadata"], externalEffects: effects("public") })),
      tool("business-portrait-builder", "Business portrait builder", "Deterministically join confirmed applications, owners, resources, findings, vendors, and objectives.", ["business.portrait.build"], permission({ filesystem: "workspace-read", dataAccess: ["metadata", "customer-content", "regulated-data"] })),
    ],
    artifacts: [
      artifact("business-entity-catalog", "Business entity catalog", { ...commonProperties, applications: { type: "array", items: { type: "object" } }, people: { type: "array", items: { type: "object" } }, vendors: { type: "array", items: { type: "object" } } }),
      artifact("business-portrait", "Business portrait", { ...commonProperties, objectives: { type: "array", items: { type: "object" } }, ownership: { type: "array", items: { type: "object" } }, topology: { type: "object" } }),
      artifact("business-knowledge-gaps", "Business knowledge gaps", { ...commonProperties, questions: { type: "array", items: { type: "object" } }, confirmations: { type: "array", items: { type: "object" } } }),
    ],
    skills: [
      skill("collect-business-context", "Collect Business Context", "collect", "Collect organisation, application, owner, vendor, policy, architecture, and objective context from approved sources.", "business.collect"),
      skill("normalize-business-entities", "Normalize Business Entities", "normalize", "Normalize applications, people, vendors, documents, objectives, observations, inferences, and confirmations.", "business.normalize"),
      skill("business-context-kb", "Business Context Knowledge", "know", "Apply organisation-specific criticality, ownership, consequence, and terminology while preserving customer corrections.", "business.knowledge"),
      skill("model-business-portrait", "Model Business Portrait", "model", "Model applications, resources, data, exposure, owners, vendors, objectives, and evidence provenance.", "business.model"),
      skill("resolve-knowledge-gaps", "Resolve Knowledge Gaps", "decide", "Ask only questions whose answers change a named scope, owner, obligation, priority, or decision.", "business.assess"),
      skill("package-business-context", "Package Business Context", "package", "Package the durable business portrait, confidence, confirmed corrections, gaps, and questions.", "business.package"),
    ],
    agents: [
      { id: "business-context-collector", name: "Business Context Collector", mission: "Maintain attributable organization, application, owner, vendor, and document context.", skills: ["collect-business-context", "normalize-business-entities"], capabilities: ["business.collect", "business.normalize"] },
      { id: "business-context-analyst", name: "Business Context Analyst", mission: "Translate technical evidence into customer-confirmed applications, objectives, criticality, ownership, and consequential questions.", skills: ["business-context-kb", "model-business-portrait", "resolve-knowledge-gaps", "package-business-context"], capabilities: ["business.model", "business.assess", "business.package"] },
    ],
    goal: { id: "know-the-business", name: "Know the business", question: "What does the organization run, why does it matter, who owns it, and what important context is still unknown?" },
    view: { renderer: "cards", rowsPath: "applications", columns: ["name", "purpose", "criticality", "owner", "confidence"] },
  },
  {
    dir: "compliance-assurance", id: "transilience.compliance-assurance", name: "Compliance Assurance",
    description: "Framework curation, scoped evidence/control lineage, deterministic assertions, readiness gaps, remediation handoffs, and signed reports.",
    dependencies: { "transilience.business-context": "^0.1.0", "transilience.cloud-assurance": "^0.1.0", "transilience.code-assurance": "^0.1.0", "transilience.data-security": "^0.1.0", "transilience.identity-assurance": "^0.1.0" },
    permissions: permission({ filesystem: "workspace-write", dataAccess: ["metadata", "customer-content", "regulated-data"], externalEffects: effects("internal") }),
    tools: [
      tool("evidence-extractor", "Evidence extractor", "Extract attributable facts from approved evidence while preserving originals and errors.", ["compliance.evidence.extract"], permission({ filesystem: "workspace-write", dataAccess: ["customer-content", "regulated-data"] })),
      tool("control-evaluator", "Control evaluator", "Evaluate versioned deterministic rules over a sealed evidence snapshot and declared scope.", ["compliance.controls.evaluate"], permission({ filesystem: "workspace-read", dataAccess: ["metadata", "customer-content", "regulated-data"] })),
      tool("assurance-report-renderer", "Assurance report renderer", "Render immutable reports from typed assurance artifacts without inventing content.", ["compliance.report.render"], permission({ filesystem: "workspace-write", dataAccess: ["metadata", "customer-content", "regulated-data"] })),
    ],
    artifacts: [
      artifact("compliance-evidence-matrix", "Evidence matrix", { ...commonProperties, frameworks: { type: "array", items: { type: "object" } }, controls: { type: "array", items: { type: "object" } }, evidenceLinks: { type: "array", items: { type: "object" } } }),
      artifact("compliance-readiness-assessment", "Readiness assessment", { ...commonProperties, verdicts: { type: "array", items: { type: "object" } }, decisionsNeeded: { type: "array", items: { type: "object" } }, workstreams: { type: "array", items: { type: "object" } } }),
      artifact("compliance-assurance-report", "Assurance report", { ...commonProperties, scope: { type: "object" }, conclusions: { type: "array", items: { type: "object" } }, signoff: { type: "object" } }),
    ],
    skills: [
      skill("collect-control-evidence", "Collect Control Evidence", "collect", "Collect reusable evidence and record missing, denied, failed, unavailable, stale, and looked-found-none states separately.", "compliance.collect"),
      skill("normalize-control-signals", "Normalize Control Signals", "normalize", "Normalize evidence, scanner, business, code, cloud, data, and identity signals into attributable control inputs.", "compliance.normalize"),
      skill("framework-control-kb", "Framework Control Knowledge", "know", "Maintain versioned framework requirements, unified controls, mappings, evidence expectations, and applicability logic.", "compliance.knowledge"),
      skill("model-control-evidence", "Model Control Evidence", "model", "Build scope-to-control-to-assertion-to-evidence lineage and preserve independent-engine disagreement.", "compliance.model"),
      skill("assess-readiness-gaps", "Assess Readiness Gaps", "decide", "Determine met, open, unknown, partial, and not-applicable states; explain what evidence establishes and what remains.", "compliance.assess"),
      skill("package-assurance-report", "Package Assurance Report", "package", "Package readiness, why, risk, recommendations, conclusion, scope, provenance, decisions, work, and sign-off.", "compliance.package"),
    ],
    agents: [
      { id: "evidence-curator", name: "Evidence Curator", mission: "Maintain reusable, attributable evidence and honest coverage gaps across programmes.", skills: ["collect-control-evidence", "normalize-control-signals"], capabilities: ["compliance.collect", "compliance.normalize"] },
      { id: "assurance-evaluator", name: "Assurance Evaluator", mission: "Own deterministic control assertions, readiness states, evidence sufficiency, and fresh-run verification.", skills: ["framework-control-kb", "model-control-evidence", "assess-readiness-gaps"], capabilities: ["compliance.model", "compliance.assess"] },
      { id: "assurance-reporter", name: "Assurance Reporter", mission: "Produce immutable, source-traceable reports and request named sign-off before publication.", skills: ["package-assurance-report"], capabilities: ["compliance.package"] },
    ],
    goal: { id: "assess-compliance-readiness", name: "Assess compliance readiness", question: "Which controls are met, open, unknown, partial, or not applicable, why, and what work or decisions close the gaps?" },
    view: { renderer: "matrix", rowsPath: "verdicts", columns: ["control", "status", "why", "evidence", "gap", "nextAction"] },
  },
  {
    dir: "threat-risk", id: "transilience.threat-risk", name: "Threat and Risk",
    description: "Threat corpus, exposure correlation, attack graphs, business risk, risk decisions, and remediation-leverage capabilities.",
    dependencies: { "transilience.cloud-assurance": "^0.1.0", "transilience.code-assurance": "^0.1.0", "transilience.identity-assurance": "^0.1.0" },
    permissions: permission({ network: ["mitre.org", "cisa.gov", "first.org", "nvd.nist.gov", "ransomware.live", "haveibeenpwned.com"], filesystem: "workspace-write", dataAccess: ["metadata", "customer-content"], externalEffects: effects("public") }),
    tools: [
      tool("threat-feed-reader", "Threat feed reader", "Read and hash configured public threat feeds with freshness and source coverage.", ["threat.intelligence.collect"], permission({ network: ["mitre.org", "cisa.gov", "first.org", "nvd.nist.gov", "ransomware.live", "haveibeenpwned.com"], filesystem: "workspace-write", dataAccess: ["metadata"], externalEffects: effects("public") })),
      tool("threat-correlator", "Threat correlator", "Join CVEs, techniques, actors, exposures, assets, packages, identities, and business applications.", ["threat.correlate"], permission({ filesystem: "workspace-read", dataAccess: ["metadata", "customer-content"] })),
      tool("attack-graph-engine", "Attack graph engine", "Build deterministic attack paths and rank remediations by chains severed.", ["risk.attack-graph.build"], permission({ filesystem: "workspace-read", dataAccess: ["metadata", "customer-content"] })),
    ],
    artifacts: [
      artifact("threat-intelligence-corpus", "Threat intelligence corpus", { ...commonProperties, vulnerabilities: { type: "array", items: { type: "object" } }, techniques: { type: "array", items: { type: "object" } }, actors: { type: "array", items: { type: "object" } } }),
      artifact("threat-attack-graph", "Attack graph", { ...commonProperties, nodes: { type: "array", items: { type: "object" } }, edges: { type: "array", items: { type: "object" } }, paths: { type: "array", items: { type: "object" } } }),
      artifact("threat-risk-register", "Threat risk register", { ...commonProperties, risks: { type: "array", items: { type: "object" } }, decisionsNeeded: { type: "array", items: { type: "object" } }, recommendations: { type: "array", items: { type: "object" } } }),
    ],
    skills: [
      skill("collect-threat-intelligence", "Collect Threat Intelligence", "collect", "Collect hashed, fresh public and tenant-private threat observations with source and legal/coverage gaps.", "threat.collect"),
      skill("normalize-threat-observations", "Normalize Threat Observations", "normalize", "Normalize CVEs, techniques, actors, exposures, sources, confidence, and freshness without losing provenance.", "threat.normalize"),
      skill("attack-technique-kb", "Attack Technique Knowledge", "know", "Apply extensible attack primitives, techniques, tactics, prerequisites, consequences, and mitigations.", "threat.knowledge"),
      skill("model-attack-paths", "Model Attack Paths", "model", "Build and rank paths from observed entry points through identity, cloud, code, and data relationships to crown jewels.", "threat.model"),
      skill("prioritize-risk-reduction", "Prioritize Risk Reduction", "decide", "Rank risk reduction by business consequence, likelihood, evidence confidence, chains severed, effort, and residual uncertainty.", "threat.assess"),
      skill("package-threat-risk", "Package Threat and Risk", "package", "Package relevant threats, attack paths, risks, why, decisions, recommendations, unknowns, and verification.", "threat.package"),
    ],
    agents: [
      { id: "threat-intelligence-collector", name: "Threat Intelligence Collector", mission: "Maintain fresh, hashed, coverage-honest threat and exposure observations.", skills: ["collect-threat-intelligence", "normalize-threat-observations"], capabilities: ["threat.collect", "threat.normalize"] },
      { id: "threat-risk-analyst", name: "Threat Risk Analyst", mission: "Explain the attack paths and business risks that actually exist and which fixes remove the most exposure.", skills: ["attack-technique-kb", "model-attack-paths", "prioritize-risk-reduction", "package-threat-risk"], capabilities: ["threat.model", "threat.assess", "threat.package"] },
    ],
    goal: { id: "prioritize-threat-risk", name: "Prioritize threat risk", question: "Which relevant threats can reach what matters, how, and which few actions remove the most risk?" },
    view: { renderer: "findings", rowsPath: "risks", columns: ["severity", "path", "businessImpact", "recommendation"] },
  },
  {
    dir: "cost-assurance", id: "transilience.cost-assurance", name: "Cost Assurance",
    description: "Cloud billing collection, allocation confidence, anomalies, commitments, waste, business impact, recommendations, and savings verification.",
    dependencies: { "transilience.cloud-assurance": "^0.1.0" },
    permissions: permission({ network: ["aws-billing-api", "azure-cost-api", "gcp-billing-api"], secrets: ["cloud-billing-credentials"], filesystem: "workspace-write", dataAccess: ["metadata", "customer-content"], externalEffects: effects("customer-account") }),
    tools: [
      tool("cloud-cost-reader", "Cloud cost reader", "Read billing usage, price, commitment, tag, and allocation data without purchasing or changing services.", ["cost.billing.collect"], permission({ network: ["aws-billing-api", "azure-cost-api", "gcp-billing-api"], secrets: ["cloud-billing-credentials"], filesystem: "workspace-write", dataAccess: ["metadata", "customer-content"], externalEffects: effects("customer-account") })),
      tool("cost-anomaly-engine", "Cost anomaly engine", "Detect changes and anomalies against attributable history and known business events.", ["cost.anomaly.detect"], permission({ filesystem: "workspace-read", dataAccess: ["metadata", "customer-content"] })),
      tool("cost-recommendation-engine", "Cost recommendation engine", "Calculate potential savings, confidence, operational risk, reversibility, and verification criteria.", ["cost.recommendations.build"], permission({ filesystem: "workspace-read", dataAccess: ["metadata", "customer-content"] })),
    ],
    artifacts: [
      artifact("cost-allocation-model", "Cost allocation model", { ...commonProperties, spend: { type: "array", items: { type: "object" } }, allocations: { type: "array", items: { type: "object" } }, confidence: { type: "object" } }),
      artifact("cost-driver-model", "Cost driver model", { ...commonProperties, trends: { type: "array", items: { type: "object" } }, anomalies: { type: "array", items: { type: "object" } }, commitments: { type: "array", items: { type: "object" } } }),
      artifact("cost-assurance-outcome", "Cost assurance outcome", { ...commonProperties, recommendations: { type: "array", items: { type: "object" } }, risks: { type: "array", items: { type: "object" } }, conclusion: { type: "string" }, verifiedSavings: { type: "array", items: { type: "object" } } }),
    ],
    skills: [
      skill("collect-cloud-costs", "Collect Cloud Costs", "collect", "Collect billing usage, prices, commitments, credits, tags, accounts, services, and source coverage read-only.", "cost.collect"),
      skill("normalize-cost-allocation", "Normalize Cost Allocation", "normalize", "Normalize spend by provider, account, service, owner, application, environment, and allocation confidence.", "cost.normalize"),
      skill("cost-policy-kb", "Cost Policy Knowledge", "know", "Apply versioned commitment, anomaly, waste, allocation, and unit-economics knowledge.", "cost.knowledge"),
      skill("model-cost-drivers", "Model Cost Drivers", "model", "Model trends, anomalies, commitments, usage drivers, business changes, and allocation uncertainty.", "cost.model"),
      skill("prioritize-cost-actions", "Prioritize Cost Actions", "decide", "Rank recommendations by savings, confidence, business risk, reversibility, effort, and required decision.", "cost.assess"),
      skill("package-cost-outcome", "Package Cost Outcome", "package", "Package the why, risk, recommendation, conclusion, allocation gaps, and fresh-run savings verification.", "cost.package"),
    ],
    agents: [
      { id: "cost-collector", name: "Cost Collector", mission: "Maintain provider-scoped billing and allocation evidence without making commitments or changes.", skills: ["collect-cloud-costs", "normalize-cost-allocation"], capabilities: ["cost.collect", "cost.normalize"] },
      { id: "cost-assurance-analyst", name: "Cost Assurance Analyst", mission: "Explain cost drivers and recommend safe, attributable, verifiable savings actions.", skills: ["cost-policy-kb", "model-cost-drivers", "prioritize-cost-actions", "package-cost-outcome"], capabilities: ["cost.model", "cost.assess", "cost.package"] },
    ],
    goal: { id: "optimize-cloud-costs", name: "Optimize cloud costs", question: "What is driving spend, what is waste or anomalous, why, what should change, and how will savings be verified?" },
    view: { renderer: "table", rowsPath: "recommendations", columns: ["priority", "action", "why", "savings", "risk", "decision"] },
  },
  {
    dir: "delivery", id: "transilience.delivery", name: "Delivery",
    description: "Internal assignment, Slack outcome delivery, Jira/ServiceNow delegation, receipts, retries, dead letters, and audience-safe summaries.",
    permissions: permission({ network: ["slack.com", "atlassian.net", "service-now.com"], secrets: ["delivery-oauth"], filesystem: "workspace-write", dataAccess: ["metadata", "customer-content"], externalEffects: effects("public", true, false, true) }),
    integrations: [
      { id: "slack", name: "Slack", description: "Connect one selected Slack destination through provider consent.", runtime: "declarative", auth: "oauth2", providesCapabilities: ["delivery.slack.connection"] },
      { id: "jira", name: "Jira", description: "Connect selected Jira projects for approved work delegation.", runtime: "declarative", auth: "oauth2", providesCapabilities: ["delivery.jira.connection"] },
      { id: "servicenow", name: "ServiceNow", description: "Connect selected ServiceNow routing scopes for approved work delegation.", runtime: "declarative", auth: "oauth2", providesCapabilities: ["delivery.servicenow.connection"] },
    ],
    tools: [
      tool("internal-work-router", "Internal work router", "Assign work to a real organization member without overwriting a manual assignment.", ["delivery.internal.route"], permission({ filesystem: "workspace-write", dataAccess: ["metadata", "customer-content"] })),
      tool("slack-outcome-publisher", "Slack outcome publisher", "Publish one concise, non-empty outcome delta with a link to full evidence.", ["delivery.slack.publish"], permission({ network: ["slack.com"], secrets: ["delivery-oauth"], dataAccess: ["metadata", "customer-content"], externalEffects: effects("public", true, false, true) }), { decisions: [{ id: "approve-slack-destination", reason: "Slack publication is an attributed external communication." }] }),
      tool("itsm-ticket-writer", "ITSM ticket writer", "Create an approved idempotent Jira or ServiceNow ticket and retain the external receipt.", ["delivery.itsm.create"], permission({ network: ["atlassian.net", "service-now.com"], secrets: ["delivery-oauth"], dataAccess: ["metadata", "customer-content"], externalEffects: effects("customer-account", true, true, true) }), { decisions: [{ id: "approve-external-ticket", reason: "Creating an external ticket changes a customer work system." }] }),
    ],
    artifacts: [
      artifact("delivery-work-routing", "Work routing", { ...commonProperties, assignments: { type: "array", items: { type: "object" } }, blockers: { type: "array", items: { type: "object" } } }),
      artifact("delivery-receipts", "Delivery receipts", { ...commonProperties, deliveries: { type: "array", items: { type: "object" } }, retries: { type: "array", items: { type: "object" } }, deadLetters: { type: "array", items: { type: "object" } } }),
      artifact("delivery-outcome", "Delivered outcome", { ...commonProperties, messages: { type: "array", items: { type: "object" } }, destinations: { type: "array", items: { type: "object" } } }),
    ],
    skills: [
      skill("collect-delivery-state", "Collect Delivery State", "collect", "Collect assignment, outbox, destination, receipt, retry, and external-status state with provenance.", "delivery.collect"),
      skill("normalize-delivery-receipts", "Normalize Delivery Receipts", "normalize", "Normalize Slack, Jira, ServiceNow, and internal work state into idempotent delivery artifacts.", "delivery.normalize"),
      skill("channel-policy-kb", "Channel Policy Knowledge", "know", "Apply audience, channel, content, confidentiality, escalation, and attribution policy.", "delivery.knowledge"),
      skill("model-work-routing", "Model Work Routing", "model", "Model accountable owners, destinations, dependencies, retries, blockers, and scheduled delivery.", "delivery.model"),
      skill("decide-delivery-path", "Decide Delivery Path", "decide", "Choose the safest useful destination, content depth, timing, fallback, and required approval.", "delivery.assess"),
      skill("package-outcome-delivery", "Package Outcome Delivery", "package", "Package a concise non-empty outcome delta with why, action, evidence link, run state, and next schedule.", "delivery.package"),
    ],
    agents: [
      { id: "work-coordinator", name: "Work Coordinator", mission: "Route work internally and preserve accountable ownership, blockers, and delivery state.", skills: ["collect-delivery-state", "normalize-delivery-receipts", "model-work-routing"], capabilities: ["delivery.collect", "delivery.normalize", "delivery.model"] },
      { id: "outcome-publisher", name: "Outcome Publisher", mission: "Deliver concise, audience-safe, non-empty outcomes with provenance, approval, and receipts.", skills: ["channel-policy-kb", "decide-delivery-path", "package-outcome-delivery"], capabilities: ["delivery.assess", "delivery.package"] },
    ],
    goal: { id: "deliver-assurance-outcomes", name: "Deliver assurance outcomes", question: "Who needs this outcome, where should it go, what approval is required, and was it delivered successfully?" },
    view: { renderer: "timeline", rowsPath: "messages", columns: ["at", "destination", "status", "summary", "receipt"] },
  },
];

function artifactRequirement(item, freshness = "latest", optional = false) {
  return { type: item.type, schemaVersion: item.schemaVersion, freshness, optional };
}

function artifactProduction(item) {
  return { type: item.type, schemaVersion: item.schemaVersion };
}

function buildManifest(pack) {
  const [defaultInventory, defaultModel, defaultOutcome] = pack.artifacts;
  const artifactById = new Map(pack.artifacts.map((item) => [item.id, item]));
  const stageArtifact = (stage, fallback) => {
    const id = pack.stageArtifacts?.[stage];
    const selected = id ? artifactById.get(id) : fallback;
    if (!selected) throw new Error(`${pack.id} references unknown ${stage} artifact ${id}`);
    return selected;
  };
  const collectOutput = stageArtifact("collect", defaultInventory);
  const normalizeOutput = stageArtifact("normalize", defaultInventory);
  const modelOutput = stageArtifact("model", defaultModel);
  const outcome = stageArtifact("decide", defaultOutcome);
  const packageOutput = stageArtifact("package", outcome);
  const agentArtifactTypes = (ids, fallback) => (ids ?? [fallback.id]).map((id) => {
    const selected = artifactById.get(id);
    if (!selected) throw new Error(`${pack.id} agent references unknown artifact ${id}`);
    return selected.type;
  });
  const goals = pack.goals ?? [pack.goal];
  const skillStages = pack.skills.map((item, index) => {
    const inputByRole = {
      collect: undefined,
      normalize: collectOutput,
      know: undefined,
      model: normalizeOutput,
      decide: modelOutput,
      package: outcome,
    };
    const input = inputByRole[item.role];
    const accepts = input
      ? [artifactRequirement(input, item.role === "normalize" || item.role === "model" ? "same-run" : "latest")]
      : [];
    const produces = item.role === "collect"
      ? [artifactProduction(collectOutput)]
      : item.role === "normalize"
        ? [artifactProduction(normalizeOutput)]
      : item.role === "model"
        ? [artifactProduction(modelOutput)]
        : item.role === "decide"
          ? [artifactProduction(outcome)]
          : item.role === "package"
            ? [artifactProduction(packageOutput)]
          : [];
    return {
      id: item.id,
      name: item.name,
      description: item.description,
      runtime: "declarative",
      entrypoint: `skills/${item.id}/SKILL.md`,
      role: item.role,
      accepts,
      produces,
      providesCapabilities: [item.capability],
    };
  });

  const steps = skillStages.map((item, index) => ({
    id: item.id,
    uses: item.id,
    ...(index ? { needs: [skillStages[index - 1].id] } : {}),
    ...(item.accepts.length ? { requirements: { artifacts: item.accepts } } : {}),
    ...(item.produces.length ? { produces: item.produces } : {}),
  }));

  return {
    apiVersion,
    id: pack.id,
    version: "0.1.0",
    name: pack.name,
    description: pack.description,
    requires: { core, ...(pack.dependencies ? { plugins: pack.dependencies } : {}) },
    permissions: pack.permissions,
    contributes: {
      ...(pack.integrations ? { integrations: pack.integrations } : {}),
      tools: pack.tools,
      skills: skillStages,
      agents: pack.agents.map((agent) => ({
        id: agent.id,
        name: agent.name,
        runtime: "machine",
        mission: agent.mission,
        ownsOutcomes: agentArtifactTypes(agent.owns, packageOutput),
        skills: agent.skills,
        providesCapabilities: agent.capabilities,
        produces: agentArtifactTypes(agent.produces, packageOutput),
      })),
      goals: goals.map((goal) => ({
        id: goal.id,
        name: goal.name,
        asks: [goal.question],
        inputs: ["scope", "deadline"],
        measures: [
          { id: "open", label: "Open", unit: "items", direction: "decrease" },
          { id: "unknown", label: "Unknown", unit: "items", direction: "decrease" },
          { id: "verified", label: "Verified", unit: "items", direction: "increase" },
        ],
        outcomeTypes: [packageOutput.type],
        defaultWorkflow: `${pack.dir}-workflow`,
        recommendedAgents: (goal.agents ?? pack.agents).map((agent) => typeof agent === "string" ? agent : agent.id),
      })),
      workflows: [{
        id: `${pack.dir}-workflow`,
        name: `${pack.name} workflow`,
        description: goals.map((goal) => goal.question).join(" "),
        steps,
        outcomes: [packageOutput.type],
        metadata: { phases: ["collect", "normalize", "know", "model", "decide", "package"], agentIds: pack.agents.map((agent) => agent.id) },
      }],
      artifactTypes: pack.artifacts.map(({ id, name, schema, schemaVersion }) => ({ id, name, schema, schemaVersion })),
      views: [{
        id: `${pack.dir}-dashboard`,
        name: `${pack.name} outcome`,
        accepts: [packageOutput.type],
        renderer: pack.view.renderer,
        options: { title: `${pack.name} outcome`, summaryPath: "summary", rowsPath: pack.view.rowsPath, columns: pack.view.columns },
      }],
    },
  };
}

function skillBody(pack, item, accepts, produces) {
  const acceptList = accepts.length ? accepts.map((entry) => `\`${entry.type}\``).join(", ") : "declared task inputs and source reach";
  const produceList = produces.length ? produces.map((entry) => `\`${entry.type}\``).join(", ") : "versioned knowledge used by later steps";
  const roleRule = {
    collect: "Collect read-only evidence and make every denied, failed, unavailable, and looked-found-none source explicit.",
    normalize: "Normalize deterministically. Preserve raw values, stable identities, source references, and coverage gaps.",
    know: "Apply only versioned knowledge. Keep policy or taxonomy changes attributable and separate from observations.",
    model: "Build typed relationships from cited inputs. Do not create an edge or attribution without a reproducible basis.",
    decide: "Separate measured facts from judgement. State why, risk, alternatives, confidence, and what remains unknown.",
    package: "Render only what typed artifacts establish. Include provenance, gaps, decisions needed, and the next verifiable action.",
  }[item.role];
  const packRules = (pack.integrityRules ?? []).map((rule) => `- ${rule}\n`).join("");
  return `---\nname: ${item.id}\ndescription: ${item.description} Use when ${pack.article ?? "a"} ${pack.name} workflow needs the ${item.role} stage.\n---\n\n# ${item.name}\n\n## Contract\n\n- Role: **${item.role}**.\n- Accept: ${acceptList}.\n- Produce: ${produceList}.\n- Operate only through tools and integrations granted by TPSE core. A skill cannot expand its own authority.\n\n## Procedure\n\n1. Confirm the organization, programme, scope, task, run, and source revision.\n2. Read only the declared inputs and bounded AgentForum brief relevant to this work.\n3. ${roleRule}\n4. Cite source artifact IDs and hashes for every material conclusion.\n5. Emit the declared artifact contract, including confidence, freshness, provenance, and explicit gaps.\n\n## Integrity rules\n\n- Never turn missing or failed collection into a passing or zero result.\n- Never place credentials, secret values, private URLs, or unredacted sensitive samples in artifacts or AgentForum.\n- Never mutate a customer or public system unless the selected tool declares that effect and core records the required approval.\n- Prefer stable IDs and deltas so later runs can supersede rather than duplicate prior findings.\n${packRules}`;
}

function openAiYaml(item, pack) {
  const short = `${item.name} for ${pack.name}.`.slice(0, 64);
  return `interface:\n  display_name: "${item.name}"\n  short_description: "${short}"\n  default_prompt: "Use ${item.name} with explicit provenance, confidence, and gaps."\n`;
}

function schemaFor(item) {
  return {
    $schema: "https://json-schema.org/draft/2020-12/schema",
    $id: `https://transilience.ai/schemas/${item.id}-v1.json`,
    title: item.name,
    type: "object",
    required: ["summary", "items", "gaps", "provenance"],
    properties: item.properties,
    additionalProperties: true,
  };
}

for (const pack of packs) {
  const directory = resolve(root, "packs", pack.dir);
  const manifest = buildManifest(pack);
  await mkdir(resolve(directory, "schemas"), { recursive: true });
  await writeFile(resolve(directory, "plugin.json"), `${JSON.stringify(manifest, null, 2)}\n`);
  for (const artifactType of pack.artifacts) {
    await writeFile(resolve(directory, artifactType.schema), `${JSON.stringify(schemaFor(artifactType), null, 2)}\n`);
  }
  for (const item of manifest.contributes.skills) {
    const source = pack.skills.find((candidate) => candidate.id === item.id);
    const skillDirectory = resolve(directory, "skills", item.id);
    await mkdir(resolve(skillDirectory, "agents"), { recursive: true });
    await writeFile(resolve(skillDirectory, "SKILL.md"), skillBody(pack, source, item.accepts ?? [], item.produces ?? []));
    await writeFile(resolve(skillDirectory, "agents", "openai.yaml"), openAiYaml(source, pack));
  }
}

process.stdout.write(`Generated ${packs.length} capability packs and ${packs.reduce((sum, pack) => sum + pack.skills.length, 0)} skills.\n`);
