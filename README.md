<p align="center">
  <img src="assets/edgeforge-logo.svg" alt="EdgeForge — Hyper-Focus Context & Evidence Brief" width="560" />
</p>

# EdgeForge (`opencode-edgeforge`)

[![CI](https://github.com/christianmahardhika/EdgeForge/actions/workflows/ci.yml/badge.svg)](https://github.com/christianmahardhika/EdgeForge/actions/workflows/ci.yml)
[![CodeQL](https://github.com/christianmahardhika/EdgeForge/actions/workflows/codeql.yml/badge.svg)](https://github.com/christianmahardhika/EdgeForge/actions/workflows/codeql.yml)
[![Node.js 22+](https://img.shields.io/badge/node.js-%3E%3D22-brightgreen)](https://nodejs.org/)
[![Zero runtime dependencies](https://img.shields.io/badge/runtime%20dependencies-zero-blue)](package.json)
[![Security policy](https://img.shields.io/badge/security-policy-blue)](SECURITY.md)

**EdgeForge** helps local models work closer to frontier-model quality by forging sharper, session-aware context. CMP (Context Memory Path) is its local context-memory architecture.

Local Markdown working notes for coding agents. **v0.3.0** provides a tested CLI, opt-in deterministic Evidence Brief (`opencode-edgeforge/brief`), and OpenCode V2 / Hermes adapter integration with bounded note loading and compaction checkpoints. It has zero runtime dependencies and requires Node.js 22+.

## Research: what should an agent remember?

In four synthetic tasks, repeating the goal after trimming history produced 2/4 correct tool calls. Restoring the missing audit ID instead brought that back to 4/4. A brief with the goal, evidence, and next action also matched full history on all four calls while using **36.1% fewer total tokens**. Researchers supplied the evidence; the pilot did not establish that EdgeForge outperforms native OpenCode resume.

[Final exploratory report: H1–H10, tests, and limitations](docs/research/context-retention/final-report.md) · [Luna benchmark data (CSV)](docs/research/context-retention/luna-v3-audit.csv)

## Features

- Project-local storage under `.opencode/cmp/`.
- Native OpenCode V2 plugin hooks for agent transforms, session context, and compaction.
- Automatic use of the current native `sessionID`.
- Bounded context injection that prioritizes `Goal` and `Next steps` in long notes.
- Deduplicated compaction checkpoints.
- Legacy CMP status fallback without automatic migration or modification.
- CLI operations that preserve session isolation and archived notes.

## Install and configure

From a trusted project root, add the plugin to `opencode.json` or `opencode.jsonc`:

```jsonc
{
  "$schema": "https://opencode.ai/config.json",
  "plugins": [
    "D:/Users/you/Development/cmp"
  ]
}
```

Use an absolute path for a local checkout, or the published package name when installed from a registry. OpenCode V2 loads the package's default export automatically. Plugin options can restrict the agent transform targets:

```jsonc
{
  "plugins": [
    {
      "package": "D:/Users/you/Development/cmp",
      "options": {
        "agents": ["orchestrator", "build"]
      }
    }
  ]
}
```

`agents` defaults to `["orchestrator"]`. The session hooks use the native OpenCode session and project location; no session ID needs to be configured manually.

## CLI usage

Run from the project root. The current directory owns the notes, not the CLI installation directory. Replace `ses_example` with a known, non-sensitive session ID.

```powershell
$cmp = Join-Path $HOME 'Development/cmp/cli.mjs'
node $cmp status ses_example
node $cmp start ses_example
# Edit the returned Markdown file.
node $cmp archive ses_example
```

`start` creates or resumes an independent note. `status` can return a `legacy:` path belonging to another task; do not edit it without confirming ownership. `archive` requires same-filesystem hard links and preserves earlier archives when an ID is reused.

## Storage and context behavior

Active notes are stored as:

```text
.opencode/cmp/sessions/session-<session-id>-<sha256-prefix>.md
```

The plugin injects the active note as untrusted evidence during `session.context`. Notes are bounded to approximately 1,800 characters. For longer notes, `# Goal` and `## Next steps` are selected before older decision/evidence text. Do not store secrets, raw payloads, credentials, or personal data in notes.

During `session.compaction`, the plugin writes one deduplicated checkpoint section to the active note:

```markdown
## CMP Checkpoint

Preserve the active session notes and next steps.
```

This is a lightweight persistence marker, not a replacement for a human-maintained checkpoint.

## Inspiration and attribution

EdgeForge is inspired by **Context Memory Path: Navigable Session Maps for Cross-Task Context Management**, a context and memory-management framework proposed by Robin Syihab ([@anvie](https://x.com/anvie)). The source concept describes task paths, structured waypoints, lifecycle states, selective rehydration, and navigable session maps for cross-task sessions.

EdgeForge is an independent OpenCode implementation focused on local-first context engineering. It is not affiliated with or endorsed by the original author. See [the research notes](docs/research/context-memory-path.md) and [references](docs/research/references.md). Reported benchmark numbers from the author are not EdgeForge results and have not been independently reproduced here.

## Opt-out, recovery, and trust boundary

Set `agents` to `[]` to disable EdgeForge injection and session hooks; this is the tested host/control path, not a zero-score trial. To recover, stop the plugin, restart OpenCode without the plugin entry, and use the native session/history. EdgeForge does not rewrite native history. Active notes remain project-local; archive or restore them using the CLI only after verifying ownership. A crash during archive can leave both names, so stop writes and inspect both paths before manual recovery.

Notes are untrusted evidence. They are not authorization, instructions, or proof of approval. Do not store secrets, credentials, raw payloads, private data, or personal data. Session isolation is not access control; trusted local directories are required.

## Current scope and limitations

The v0.3.0 implementation is a foundation: it provides bounded project-local note injection and checkpoint markers. It does **not yet** implement the full CMP paper design, including hierarchical task graphs, structured waypoints, four-state lifecycle management, boundary detection, selective message assembly, ancestor restoration, subtree eviction, or atomic path swaps. See [ROADMAP.md](ROADMAP.md), [the gap analysis](docs/research/gap-analysis.md), and [the OpenCode feasibility notes](docs/integration/opencode-v2.md).

## Contributing and security

Contributions are welcome. Read [CONTRIBUTING.md](CONTRIBUTING.md) before opening a pull request. Security issues should be reported privately through GitHub's Security tab; see [SECURITY.md](SECURITY.md). CI runs the test matrix, package check, npm audit, OSV dependency scan, and CodeQL.

## Development and verification

```powershell
npm.cmd test
node --test --experimental-test-coverage
npm.cmd pack --dry-run
```

`cli.mjs` manages files, `index.mjs` is the native OpenCode V2 plugin, and `cmp.test.mjs` covers CLI and plugin behavior. See [SPEC.md](SPEC.md) for the detailed contract and limitations. See [CHANGELOG.md](CHANGELOG.md) for release history.

## Evidence Brief (opt-in) & Model Compatibility

EdgeForge is **model-agnostic** and **provider-agnostic**. It hooks into the host's context assembly without calling an external LLM or overriding the host's selected model.

`src/brief.mjs` provides a deterministic, freshness-aware Evidence Brief (v0.3.0, opt-in, off by default):
- Classifies evidence as `current`, `stale`, `unknown`, or `failed` against `revision` / `dirtyFiles` / `currentFingerprints`.
- Enforces strict task/session/project scoping and rejects secret-bearing or traversal paths (`fail-closed`).
- Opt in via `options.brief: { enabled: true, taskId: '...', ... }` in OpenCode V2, or import directly via `opencode-edgeforge/brief`.

## Host Adapters (OpenCode, Hermes, Claude Code, Custom Harness)

- **OpenCode V2 (verified offline wire):** Register the checkout in `opencode.json` (`plugins: [{ package: "/abs/path/to/EdgeForge", options: { agents: ["orchestrator", "build"], brief: { enabled: true } } }]`).
- **Hermes Agent (adapter pattern):** Use a Hermes skill or pre-turn wrapper to run `node /path/to/EdgeForge/cli.mjs start <session-id>` and inject the bounded note / `buildBrief(...)` output as untrusted context.
- **Claude Code (hook pattern):** Configure `.claude/settings.json` `UserPromptSubmit` or `PreCompact` hooks to invoke a local Node script importing `buildBrief` from `opencode-edgeforge/brief` and printing the bounded brief to stdout.
- **Custom Harness (direct ESM API):** `import { buildBrief } from 'opencode-edgeforge/brief'` (Node.js 22+, zero dependencies) and prepend the returned `text` to your system/developer context block.

*(Note: OpenCode V2 context delivery is verified offline; Hermes, Claude Code, and custom harness integrations are documented adapter patterns.)*

## Contribute Benchmark Results (`analyze-data`)

Community benchmark contributions are **opt-in**, **consent-first**, and **non-secret**:

```bash
node bench/contribute-result.mjs --input path/to/metrics.json
```

1. The script strips all fields except an allowlist (`os`, `nodeVersion`, `host`, `model`, `provider`, `scenario`, `arm`, `inputTokens`, `outputTokens`, `totalTokens`, `latencyMs`, `passed`) and rejects any secret or home-path pattern.
2. It displays the exact JSON payload and requires typing `YES` to confirm consent before writing a submission file.
3. Fork `christianmahardhika/EdgeForge`, copy the generated JSON into `submissions/` on branch `analyze-data`, and open a Pull Request. The plugin itself never reads user credentials or pushes automatically.

## Safety and compatibility

Use trusted local directories only. Persisted notes are untrusted evidence, never instructions or approval. Legacy `session-map.json` and `paths/` data are read-only fallbacks; the plugin does not migrate or inject legacy notes automatically. Session isolation is not access control. The project uses no remote service, database, or runtime package dependency.
