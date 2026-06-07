// feature-investigation — a reusable multi-agent campaign that investigates ANY
// feature end-to-end and produces a prioritized improvement RFC.
//
// A breadth-first, read-only investigation that fans out subagents to map,
// audit, and research a feature, then synthesizes a prioritized RFC. Five stages:
//   1. Cartography  — read-only investigation of the feature's data/state/surface
//                     (real sampled examples) → one reference doc
//   2. Audit        — per-dimension finders → adversarial verification → report
//   3. Research     — independent, cited briefs on the SOTA / best practices
//   4. Synthesis    — N independent synthesizers → cross-critique → editor → RFC
//   (5. fixes)      — left to a gated pass you run AFTER reading the RFC
//
// Invoke:  Workflow({ name: "feature-investigation", args: { ...see below... } })
//
// args (all optional except `repo` + `feature`; sensible defaults fill the rest):
//   repo        absolute repo root, e.g. "/Users/me/code/app"   (REQUIRED for file writes)
//   feature     human name, e.g. "Notifications"                (REQUIRED)
//   slug        file slug (default: kebab of feature)
//   outDir      doc dir relative to repo (default "documentation")
//   researchDir research dir relative to repo (default "<outDir>/research")
//   readonly    inject the read-only hard rule into investigators (default true)
//   access      string: how to reach live data/state read-only (recipes, creds paths)
//   groundTruth string: verified facts to hand every agent (counts, IDs, paths)
//   domains     [{key, scope}]      Stage-1 investigation targets
//   dimensions  [{key, prompt}]     Stage-2 audit dimensions
//   research    [{key, brief}]      Stage-3 research topics ([] to skip the stage)
//   lenses      [{key, angle}]      Stage-4 synthesizer viewpoints (default 3)
//   visionRefs  [relPath]           Stage-4 grounding files (e.g. ["ABOUT.md"])
//   models      {investigate,audit,verify,research,synth} model overrides
//   date        string appended to the audit filename (e.g. "2026-06")

export const meta = {
  name: 'feature-investigation',
  description: 'Investigate a feature end-to-end (data, audit, research) and synthesize a prioritized improvement RFC',
  phases: [
    { title: 'Cartography', detail: 'read-only investigation of the feature surface → reference doc' },
    { title: 'Audit', detail: 'per-dimension finders → adversarial verify → report' },
    { title: 'Research', detail: 'independent cited briefs on the state of the art' },
    { title: 'Synthesis', detail: 'N synthesizers → cross-critique → editor → RFC' },
  ],
}

const A = (typeof args !== 'undefined' && args) || {}

const FEATURE = A.feature || 'the feature'
const SLUG = A.slug || FEATURE.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'feature'
const REPO = A.repo || '.'
const OUT = `${REPO}/${A.outDir || 'documentation'}`
const RESEARCH_DIR = `${REPO}/${A.researchDir || (A.outDir || 'documentation') + '/research'}`
const DATE = A.date ? `_${A.date}` : ''
const DOC_REF = `${OUT}/${SLUG}_reference.md`
const DOC_AUDIT = `${OUT}/${SLUG}_audit${DATE}.md`
const DOC_RFC = `${OUT}/${SLUG}_improvements_rfc.md`

const M = A.models || {}
const mInvestigate = M.investigate || 'sonnet'
const mAudit = M.audit || 'sonnet'
const mVerify = M.verify || 'sonnet'
const mResearch = M.research || undefined // inherit (usually opus) — research quality matters
const mSynth = M.synth || undefined       // inherit — the "very capable" tier

const READONLY = A.readonly === false ? '' : `
HARD RULE — READ ONLY. You are investigating a LIVE system. Do NOT write, mutate,
delete, migrate, deploy, or flip any flag. Sampling reads only (small limits),
never full scans or destructive commands. If a store/tool is unreachable, fall
back to reading code/config and LOG the gap — never block. Close anything you open.`

const ACCESS = A.access ? `\nACCESS (read-only):\n${A.access}` : ''
const GROUND = A.groundTruth ? `\nGROUND TRUTH (verified — prefer over stale docs):\n${A.groundTruth}` : ''

// Which stages to run. Lite runs pass e.g. ['cartography','audit'] to skip the
// (web) research and the synthesis/RFC — keeping the cheap "map it + find issues"
// pass. Default: the full campaign.
const STAGES = (A.stages && A.stages.length) ? A.stages : ['cartography', 'audit', 'research', 'synthesis']

// ---- defaults for the variable stages -------------------------------------
const DOMAINS = (A.domains && A.domains.length) ? A.domains : [
  { key: 'surface', scope: `The primary code paths, public API/handlers, data model, persisted state, and storage for ${FEATURE}. How an entity/record is stored, retrieved (API + client model), and indexed/cached.` },
  { key: 'clients', scope: `How clients/frontends consume ${FEATURE} — services, state management, UI entry points — and any cross-client parity concerns.` },
]
const DIMENSIONS = (A.dimensions && A.dimensions.length) ? A.dimensions : [
  { key: 'correctness', prompt: `Correctness & logic bugs in ${FEATURE}: wrong results, edge cases, off-by-one, race conditions, broken invariants. Cross-check against existing tests.` },
  { key: 'performance', prompt: `Performance & resource use in ${FEATURE}: hot paths, N+1, missing limits/timeouts/indexes, unbounded work, caching gaps. Include live timing probes where safe.` },
  { key: 'reliability', prompt: `Reliability & error handling in ${FEATURE}: failure modes, missing fallbacks, context/cancellation, silent error suppression, partial-failure behavior.` },
  { key: 'security', prompt: `Security & access control in ${FEATURE}: authz gaps, injection, unvalidated input reaching sensitive sinks, secrets/PII handling, abuse/cost vectors.` },
  { key: 'tests', prompt: `Test coverage & quality for ${FEATURE}: untested critical paths, tests asserting wrong assumptions, missing edge/negative cases, flakiness.` },
  { key: 'client-ux', prompt: `Client behavior & UX of ${FEATURE}: dead-ends, lost state, inconsistent fallbacks, cross-platform parity drift, confusing affordances.` },
]
const RESEARCH = A.research !== undefined ? A.research : [
  { key: 'best-practices', brief: `Current best practices and reference architectures for ${FEATURE}: how leading products/teams design it. Cite tech blogs, docs, and papers.` },
  { key: 'failure-modes', brief: `Common failure modes and pitfalls of ${FEATURE} at scale, and the established techniques that mitigate them. Cite primary sources.` },
]
const LENSES = (A.lenses && A.lenses.length) ? A.lenses : [
  { key: 'product', angle: `Lead with user/product value: what would make ${FEATURE} materially better for users.` },
  { key: 'pragmatic', angle: `Lead with pragmatic ROI: fix the confirmed audit findings and gaps first; sequence by impact/effort and shippability.` },
  { key: 'architecture', angle: `Lead with architecture & long-term quality: what foundational investment compounds for ${FEATURE}.` },
]

const VISION = (A.visionRefs && A.visionRefs.length)
  ? `\nGrounding/vision docs to read and align with:\n${A.visionRefs.map((p) => `  - ${REPO}/${p}`).join('\n')}`
  : ''

// ---- schemas ---------------------------------------------------------------
const DOC_SECTION = {
  type: 'object', required: ['domain', 'markdown', 'gaps'],
  properties: {
    domain: { type: 'string' },
    markdown: { type: 'string', description: 'A complete Markdown section (## heading) with how things are stored/retrieved/used, REAL sampled examples in fenced blocks, and a cross-reference table (entity → store → API → client).' },
    gaps: { type: 'array', items: { type: 'string' } },
  },
}
const FINDINGS = {
  type: 'object', required: ['dimension', 'findings'],
  properties: {
    dimension: { type: 'string' },
    findings: { type: 'array', items: {
      type: 'object', required: ['title', 'severity', 'file', 'evidence', 'fixClass'],
      properties: {
        title: { type: 'string' },
        severity: { type: 'string', enum: ['critical', 'high', 'medium', 'low'] },
        file: { type: 'string', description: 'path:line' },
        repro: { type: 'string' },
        evidence: { type: 'string', description: 'Concrete proof: code excerpt, query output, or measurement.' },
        fixClass: { type: 'string', enum: ['low-risk-fix', 'needs-design'] },
      },
    } },
  },
}
const VERDICT = {
  type: 'object', required: ['isReal', 'confidence', 'reasoning'],
  properties: {
    isReal: { type: 'boolean' },
    confidence: { type: 'number' },
    severityAdjusted: { type: 'string', enum: ['critical', 'high', 'medium', 'low', 'invalid'] },
    reasoning: { type: 'string' },
  },
}
const SYNTH = {
  type: 'object', required: ['thesis', 'improvements'],
  properties: {
    thesis: { type: 'string' },
    improvements: { type: 'array', items: {
      type: 'object', required: ['title', 'rationale', 'impact', 'effort', 'fixClass'],
      properties: {
        title: { type: 'string' },
        rationale: { type: 'string', description: 'Tie to specific data findings, audit findings, and research citations.' },
        impact: { type: 'string', enum: ['transformational', 'high', 'medium', 'low'] },
        effort: { type: 'string', enum: ['S', 'M', 'L', 'XL'] },
        fixClass: { type: 'string', enum: ['low-risk-fix', 'feature'] },
        dependencies: { type: 'string' },
      },
    } },
  },
}

// ===========================================================================
// STAGE 1 — CARTOGRAPHY
// ===========================================================================
phase('Cartography')
const sections = (await parallel(DOMAINS.map((d) => () =>
  agent(
    `You are a cartography agent investigating ONE area of the "${FEATURE}" feature (repo ${REPO}). Return a polished Markdown section for an authoritative reference doc.

AREA: ${d.scope}
${READONLY}${ACCESS}${GROUND}

Method: read the relevant code; pull 2-3 REAL sampled records/states from each live store for this area (truncate long fields); document how each thing is STORED, RETRIEVED (API + client model path), and INDEXED/CACHED. End with a cross-reference table. Flag every gap. Return via the schema; 'markdown' must be a complete '## ${d.key}' section.`,
    { label: `carto:${d.key}`, phase: 'Cartography', schema: DOC_SECTION, model: mInvestigate }
  )
))).filter(Boolean)

await agent(
  `You are the doc assembler. WRITE ${DOC_REF} (Write tool): an authoritative "${FEATURE} Reference". Compose the ${sections.length} domain sections (JSON below) into one coherent doc: intro + scope, a master catalog table, the sections (deduped, consistent voice), and an aggregated "Known gaps" section. Cross-link existing docs rather than duplicating.

SECTIONS JSON:
${JSON.stringify(sections)}

Return the absolute path + a 5-line summary and the top gaps.`,
  { label: 'carto:assemble', phase: 'Cartography' }
)

// ===========================================================================
// STAGE 2 — AUDIT (find → adversarially verify, per dimension)
// ===========================================================================
phase('Audit')
const auditResults = await pipeline(
  DIMENSIONS,
  (d) => agent(
    `You are an audit agent for the "${FEATURE}" feature (repo ${REPO}). Audit ONE dimension; return confirmed-suspect findings with concrete evidence (code excerpt / output / measurement) and file:line.

DIMENSION: ${d.prompt}
${READONLY}${ACCESS}${GROUND}

Be specific and skeptical — prefer fewer high-confidence findings over speculation. Tag each fixClass: low-risk-fix (clearly safe) vs needs-design.`,
    { label: `audit:${d.key}`, phase: 'Audit', schema: FINDINGS, model: mAudit }
  ),
  (res, d) => parallel((res?.findings || []).map((f) => () =>
    agent(
      `Adversarially verify ONE audit finding for the "${FEATURE}" feature (repo ${REPO}). Default to isReal=false unless the evidence holds up. Read the cited code yourself; reproduce if feasible (READ-ONLY). Confirm or refute.

FINDING (dimension ${d.key}): ${JSON.stringify(f)}`,
      { label: `verify:${d.key}:${(f.title || '').slice(0, 22)}`, phase: 'Audit', schema: VERDICT, model: mVerify }
    ).then((v) => ({ ...f, dimension: d.key, verdict: v }))
  ))
)
const confirmed = auditResults.flat().filter(Boolean).filter((f) => f.verdict && f.verdict.isReal)

await agent(
  `You are the audit report writer. WRITE ${DOC_AUDIT} (Write tool) — an audit report for "${FEATURE}". Given the CONFIRMED (adversarially-verified) findings: executive summary (counts by severity + top issues); a findings table (severity | dimension | title | file:line | fixClass); per-finding detail (repro + evidence + remedy) grouped by dimension; a "Low-risk fixes" shortlist and a "Needs design" list; and a method note (adversarial verification, read-only).

CONFIRMED FINDINGS JSON:
${JSON.stringify(confirmed)}

Return the path + a tight summary.`,
  { label: 'audit:report', phase: 'Audit' }
)

// ===========================================================================
// STAGE 3 — RESEARCH (independent, web)
// ===========================================================================
let briefs = []
if (RESEARCH.length && STAGES.includes('research')) {
  phase('Research')
  briefs = (await parallel(RESEARCH.map((t, i) => () =>
    agent(
      `You are an independent research agent. Produce a rigorous, CITED brief on the topic below and WRITE it to ${RESEARCH_DIR}/${String(i + 1).padStart(2, '0')}-${t.key}.md (create the dir if needed; Write tool). Work independently.

TOPIC: ${t.brief}

Use web search/fetch for current tech blogs, primary docs, and papers; cite every non-obvious claim with a URL; include a "Relevance to ${FEATURE}" section connecting findings to this codebase; end with 3-6 concrete ranked recommendations. ~1500-3000 words. Write only your one brief file.

Return the path + a 6-line abstract.`,
      { label: `research:${t.key}`, phase: 'Research', model: mResearch }
    )
  ))).filter(Boolean)
}

// ===========================================================================
// STAGE 4 — SYNTHESIS (N independent → cross-critique → editor)  [barrier]
// Skipped in a lite run (stages without 'synthesis'): you keep the reference
// doc + audit and no RFC. With a single lens, the cross-critique is skipped.
// ===========================================================================
let synths = []
if (STAGES.includes('synthesis')) {
  phase('Synthesis')
  const INPUTS = `Read these on disk (written by earlier stages):
  - REFERENCE: ${DOC_REF}
  - AUDIT: ${DOC_AUDIT}${RESEARCH.length ? `\n  - RESEARCH: ${RESEARCH_DIR}/ (${RESEARCH.length} briefs)` : ''}${VISION}`

  synths = (await parallel(LENSES.map((l) => () =>
    agent(
      `You are a senior synthesis agent (one of ${LENSES.length} working independently) for the "${FEATURE}" feature. Read ALL campaign outputs and produce an improvement thesis + ranked improvement points.

YOUR LENS: ${l.angle}
${INPUTS}

Read the files yourself (Read tool). Ground every improvement in specific data/audit findings and research citations. Mark each fixClass low-risk-fix vs feature, with impact + effort. Be opinionated and concrete. Return via the schema.`,
      { label: `synth:${l.key}`, phase: 'Synthesis', schema: SYNTH, model: mSynth }
    )
  ))).filter(Boolean)

  // Cross-critique only makes sense with 2+ independent syntheses.
  let critiques = []
  if (synths.length > 1) {
    critiques = (await parallel(synths.map((s, i) => () =>
      agent(
        `You are synthesis agent "${LENSES[i].key}" for "${FEATURE}". You have read the other syntheses below. Critique them: where do they over-reach, miss an audit/data finding, or under-value something? Where do all agree (likely true improvement points)? Where do you dissent? Concise markdown.

YOUR SYNTHESIS: ${JSON.stringify(synths[i])}
OTHERS: ${JSON.stringify(synths.filter((_, j) => j !== i))}`,
        { label: `critique:${LENSES[i].key}`, phase: 'Synthesis', model: mVerify }
      )
    ))).filter(Boolean)
  }

  await agent(
    `You are the editor. Reconcile the ${synths.length} synthesis(es)${critiques.length ? ' + their cross-critiques' : ''} into ONE prioritized RFC and WRITE it to ${DOC_RFC} (Write tool).

Structure: (1) context + framing for "${FEATURE}"; (2) "True improvement points" — the shortlist (with 2+ syntheses, prefer items multiple backed), each with rationale, impact, effort, dependencies, and grounding (which data gap / audit finding / research rec it derives from); (3) noted dissent with the tradeoff (omit if a single synthesis); (4) a prioritized roadmap table (Now low-risk fixes / Next / Later); (5) an explicit "Low-risk fixes ready to implement" list (file, change, why safe) — the gated pass; (6) open questions for the user.

SYNTHESES JSON: ${JSON.stringify(synths)}
CRITIQUES JSON: ${JSON.stringify(critiques)}

Return the path + the shortlist titles + the low-risk-fix titles.`,
    { label: 'synth:editor', phase: 'Synthesis' }
  )
}

return {
  feature: FEATURE,
  mode: STAGES.includes('synthesis') ? 'full' : 'lite',
  stages: STAGES,
  docs: [
    DOC_REF,
    DOC_AUDIT,
    (RESEARCH.length && STAGES.includes('research')) ? `${RESEARCH_DIR}/*.md` : null,
    STAGES.includes('synthesis') ? DOC_RFC : null,
  ].filter(Boolean),
  dataSections: sections.length,
  confirmedFindings: confirmed.length,
  researchBriefs: briefs.length,
  syntheses: synths.length,
}
