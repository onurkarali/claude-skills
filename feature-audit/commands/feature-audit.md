---
description: Launch a multi-agent end-to-end investigation of a feature (data → audit → research → RFC)
argument-hint: <feature name + what to focus on>
---

You are launching the **`feature-investigation`** named workflow — a read-only,
multi-agent campaign that investigates a feature end-to-end and writes:
a reference doc, an adversarially-verified audit, cited research briefs, and a
prioritized improvement RFC. It stops at the RFC; implementation is a separate
gated pass the user runs afterward.

Feature / focus from the user: **$ARGUMENTS**

**Mode — check for `--lite` in the args first:**
- **Full (default):** all four stages → reference doc, audit, research briefs, and a
  prioritized RFC. The heavy run (~20+ agents). Use for large/unfamiliar/important
  features where you want a durable artifact and you'll act on the output.
- **`--lite`:** pass `stages: ["cartography","audit"]` and `models: {investigate:"sonnet",
  audit:"sonnet", verify:"sonnet"}`, scope just **1–2 domains**, and keep the default
  dimensions (or trim). This skips web research and the synthesis/RFC — you get only
  `<slug>_reference.md` + `<slug>_audit.md` (the cheap "map it + find issues" pass).
  Use for small/well-understood features, or a quick first look before deciding whether
  the full run is worth it. Strip the `--lite` token out of the feature description.

Do this:

1. **Scope it from the codebase (quick, read-only).** Briefly explore to identify,
   for `$ARGUMENTS`:
   - `repo`: the absolute repo root (use the current working directory).
   - `feature` + `slug`: a human name and kebab slug.
   - `domains`: 2-6 `{key, scope}` investigation targets covering the feature's
     data/state, server/API, and client surface.
   - `dimensions`: the audit dimensions worth covering (default set is fine, or
     tailor — e.g. add a domain-specific one). `{key, prompt}`.
   - `research`: 2-5 `{key, brief}` SOTA / best-practice topics (or `[]` to skip).
   - `lenses`: leave default (3) unless the user wants specific viewpoints.
   - `access` + `groundTruth`: if the feature has live data/state, work out the
     **read-only** access recipe (creds paths, tunnels, CLIs) and verify it with a
     quick smoke test, then capture real ground truth (counts, ids, paths) to hand
     every agent. Skip if purely code.
   - `visionRefs`: any product/vision docs to align synthesis with (e.g. ABOUT.md).

2. **Confirm the plan with the user** — show the assembled `args` (feature, domains,
   dimensions, research topics) and note this is a large multi-agent run (many
   agents, significant tokens). Get a go-ahead. Honor any read-only constraints.

3. **Launch:** `Workflow({ name: "feature-investigation", args: { repo, feature, slug, outDir, domains, dimensions, research, lenses, access, groundTruth, visionRefs, stages, models } })`.
   For `--lite`, include `stages: ["cartography","audit"]` + the sonnet `models`.
   It runs in the background; watch with `/workflows`.

4. **When it completes:** for a full run, read the four deliverables, summarize, and
   surface the **low-risk-fix shortlist** from the RFC for the user to greenlight (the
   gated pass — nothing changes without approval). For a `--lite` run there's no RFC;
   summarize the reference + audit and propose next steps (fix now, or escalate to a
   full run if the audit looks deep).

Notes:
- Investigation agents are told READ-ONLY (no writes/mutations/deploys/flag flips).
- Defaults fill any `args` you omit (generic audit dimensions, 2 research briefs,
  3 synthesis lenses). The engine + arg reference live in
  `~/.claude/workflows/feature-investigation.js`.
