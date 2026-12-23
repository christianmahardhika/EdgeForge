# Benchmark and evidence guide

This directory contains synthetic fixtures, unit oracles, and harness code. It does not contain live trial data. Do not add raw prompts, private reviewer artifacts, or trial workspaces to git.

## Safe reproduction

From the repository root:

```powershell
npm.cmd test
node --test bench/oracles/S2.test.mjs
node --test bench/observe.test.mjs
node --test bench/run.test.mjs
```

These commands exercise local fixtures and injected stub adapters; they do not claim a live host/provider trial. The S2 oracle is the safe reviewer cell. Validate any fixture JSON before use:

```powershell
node -e "JSON.parse(require('node:fs').readFileSync(process.argv[1],'utf8'))" bench/cases/S2.json
```

The live runner requires a separately approved, documented host command and a validated manifest/checkpoint. Never treat an unsupported or disabled arm as a zero score, and never run frozen trials on user data. Current runtime evidence is published in `bench/out/hooks.md`; its D18 run 5 GO is limited to OpenCode 2.6.5 with `strataobs` and explicitly records native-summary contamination.
