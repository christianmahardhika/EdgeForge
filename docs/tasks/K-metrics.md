# K Metrics and runner

[Dispatch rules](README.md) · [Design](../design/cmp.md) · [Benchmark](../bench/protocol.md)

- [ ] **K01** | `bench/run.mjs` | Validate frozen manifest ⇒ missing model digest blocks trial
- [ ] **K02** | `bench/run.mjs` | Generate paired order by seed ⇒ same seed repeats order
- [ ] **K03** | `bench/run.mjs` | Isolate per-run workspace ⇒ no prior note visible
- [ ] **K04** | `bench/run.mjs` | Restrict tool sandbox ⇒ hidden graders inaccessible
- [ ] **K05** | `bench/run.mjs` | Drive one scripted user turn ⇒ exact expected turn ID logged
- [ ] **K06** | `bench/run.mjs` | Invoke pinned host with one arm ⇒ fallback model rejected
- [ ] **K07** | `bench/run.mjs` | Enforce wall timeout ⇒ failed attempt retained
- [ ] **K08** | `bench/run.mjs` | Collect report row by runId ⇒ duplicate ID rejected
- [ ] **K09** | `bench/score.mjs` | Check allowed diff paths ⇒ unexpected edit fails
- [ ] **K10** | `bench/score.mjs` | Check hidden test status ⇒ nonzero exit fails
- [ ] **K11** | `bench/score.mjs` | Check plan dependency order ⇒ cycle or omitted prerequisite fails
- [ ] **K12** | `bench/score.mjs` | Check blinded review fields ⇒ unresolved disagreement blocks score
- [ ] **K13** | `bench/score.mjs` | Count first correct return ⇒ missing return counts as failure
- [ ] **K14** | `bench/score.mjs` | Count leakage opportunities ⇒ no opportunities gives null
- [ ] **K15** | `bench/score.mjs` | Aggregate all input usage ⇒ summary and retry calls included
- [ ] **K16** | `bench/score.mjs` | Compute spend per success ⇒ no successes gives undefined
- [ ] **K17** | `bench/score.mjs` | Compute p95 wall time ⇒ known ordered fixture matches nearest rank
- [ ] **K18** | `bench/score.mjs` | Pair by case and replicate ⇒ missing arm flagged
- [ ] **K19** | `bench/score.mjs` | Collapse replicates per case ⇒ each unique case equally weighted
- [ ] **K20** | `bench/score.mjs` | Resample paired clusters ⇒ fixed seed reproducible interval
- [ ] **K21** | `bench/score.mjs` | Compute interaction contrast ⇒ additive fixture yields zero
- [ ] **K22** | `bench/score.mjs` | Apply integrity veto ⇒ token savings cannot override leakage
