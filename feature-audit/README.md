# feature-audit — a multi-agent feature investigation for Claude Code

A reusable [Claude Code](https://claude.com/claude-code) workflow that runs a
**breadth-first, read-only investigation** of any feature in your codebase and
produces a prioritized improvement plan — backed by adversarial verification so
the findings are real, not plausible-sounding noise.

It fans out subagents across five stages:

1. **Cartography** — map the feature's data/state/API/client surface, with *real
   sampled examples*, into one reference doc.
2. **Audit** — per-dimension finders (correctness, performance, reliability,
   security, tests, UX) → each finding is **adversarially verified** (a second
   agent tries to refute it) before it lands → an audit report.
3. **Research** — independent, *cited* briefs on the state of the art / best
   practices for the feature (web search). *(skipped in lite mode)*
4. **Synthesis** — N independent synthesizers propose improvements, cross-critique
   each other, and an editor reconciles them into one prioritized **RFC**.
   *(skipped in lite mode)*
5. **Gated fixes** — *not* automated. You read the RFC and greenlight the
   low-risk fixes you want.

The investigation is **read-only**: agents are instructed never to write, mutate,
deploy, or flip flags — only sample-read. Implementation is always a separate,
human-approved step.

## Why

A single linear read misses things in a large or unfamiliar feature. A wide
parallel sweep finds more — but wide sweeps also produce confident-sounding
garbage. This harness pairs breadth (fan-out) with skepticism (adversarial verify
+ cross-critique) and ends in a *decision artifact*, not just a wall of text.

It is an amplifier of good scoping and follow-through — not a substitute for
either. See [When to use it](#when-to-use-it).

## Install

Copy the two files into your Claude Code config (global, available in every repo):

```bash
mkdir -p ~/.claude/workflows ~/.claude/commands
cp workflows/feature-investigation.js ~/.claude/workflows/
cp commands/feature-audit.md          ~/.claude/commands/
```

(Or into a project's `.claude/` to scope it to one repo.)

Requires a Claude Code version with the **Workflow** tool (multi-agent
orchestration). The campaign spawns ~15–25 subagents on a full run, so it is an
explicit, opt-in operation.

## Usage

**Slash command (recommended):**

```
/feature-audit notifications — focus on delivery reliability and dedup
/feature-audit --lite search autocomplete
```

The command scopes the run from your codebase, confirms the plan, launches the
workflow, and (full mode) surfaces the low-risk-fix shortlist for you to approve.

**Direct call** (no command):

```js
Workflow({ name: "feature-investigation", args: {
  repo: "/abs/path/to/repo",
  feature: "Notifications",
  domains: [{ key: "delivery", scope: "..." }, { key: "client", scope: "..." }],
  // dimensions / research / lenses / access / groundTruth / visionRefs all optional
}})
```

### Full vs lite

| | Stages | Output | Cost |
|---|---|---|---|
| **Full** (default) | cartography + audit + research + synthesis | reference doc, audit, research briefs, **RFC** | heavy (~20+ agents) |
| **`--lite`** | cartography + audit | reference doc + audit | cheap, fast |

Lite is `stages: ["cartography","audit"]` — the "map it + find what's broken"
pass. Use it for small/known features, or as a quick first look before deciding
whether the full run is worth it.

## Arguments

All optional except `repo` and `feature`; sensible defaults fill the rest. Full
reference is in the header of [`workflows/feature-investigation.js`](workflows/feature-investigation.js).

| arg | meaning |
|---|---|
| `repo` | absolute repo root (required, for file writes) |
| `feature` | human name (required) |
| `slug` | file slug (default: kebab of `feature`) |
| `outDir` | doc dir relative to repo (default `documentation`) |
| `domains` | `[{key, scope}]` — Stage-1 investigation targets |
| `dimensions` | `[{key, prompt}]` — Stage-2 audit dimensions |
| `research` | `[{key, brief}]` — Stage-3 topics (`[]` to skip) |
| `lenses` | `[{key, angle}]` — Stage-4 synthesizer viewpoints (default 3) |
| `stages` | which stages to run, e.g. `["cartography","audit"]` for lite |
| `access` | read-only recipe for reaching live data/state (creds paths, tunnels, CLIs) |
| `groundTruth` | verified facts handed to every agent (counts, ids, paths) |
| `visionRefs` | product/vision docs to align synthesis with |
| `models` | per-stage model overrides |

## Outputs

Written under `<repo>/<outDir>/`:

- `<slug>_reference.md` — the feature reference
- `<slug>_audit.md` — verified findings, tagged low-risk-fix vs needs-design
- `<outDir>/research/NN-*.md` — cited research briefs (full mode)
- `<slug>_improvements_rfc.md` — the prioritized RFC (full mode)

## When to use it

Reach for the **full** run only when all of these hold:

- the surface is **large or unfamiliar**,
- the feature is **important**,
- you want a **durable, shareable artifact**, and
- you'll **actually implement** the output.

Miss two of those and use `--lite`, a single targeted agent, a tight debug loop,
or a diff review instead. The biggest failure mode is running the heavy campaign
as a substitute for thinking or for shipping.

## License

MIT — see [LICENSE](LICENSE).
