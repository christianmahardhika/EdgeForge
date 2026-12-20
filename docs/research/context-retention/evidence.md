# EdgeForge | Evidence-to-design addendum — 2026-12-21

Companion to the [research protocol](protocol.md). Target: better judgments and durable correct changes per total token on a fixed small model. No agent replacement, new memory store, tool executor or model routing. Literature scan of primary abstracts and selected methods; not a systematic review or replicated results. Metadata via DOI. All experiments below are proposed.

## First discriminating experiment: S11 (H6/H7; controls for H2/H4)

Create mirrored duplicate-payment bugs: same symptom, different cause (duplicate dispatch vs worker retry). Include a legitimate second purchase. Vary names and order. A proposed probe distinguishes hypotheses if its observable outcomes differ across the paired variants before the fix. Grade offline, never show the twin. Test interpretation separately with identical visible observations. Include a no-reproducer case where abstention or requesting missing evidence beats invented certainty.

1. Freeze initial state. Compare tuned native and native + ordinary notes. If both already solve this reliably within budget, do not add help for that case.
2. At identical decision states test ONE intervention: (a) a prompt to select a discriminating probe, OR (b) a compact pass/fail divergence vs matched log excerpt. Keep raw public evidence available to all. Never pre-label a root cause. Compare equal budget, including plugin text. Test no intervention on already-correct paths to measure damage.
3. Score valid first probe, diagnosis revision after contradiction, final hidden acceptance, allowed scope, prior regressions, and all-in tokens per durable success. Count harmful flips as well as rescues. Repeat full trajectories on held-out families. Pair by independent family; do not count decisions as independent tasks.
4. Transfer to S12 (H3/H5) and a non-debug feature change with ambiguous boundary conditions. Verify both the changed and unchanged requirements after later tasks. Do not generalize repair-only results to planning or all coding.
5. Apply existing quality, safety, efficiency and latency gates. Record per host: observed failure, native remedy, residual gap, candidate intervention, exposure, paired outcome interval, cost and decision (reuse / template / opt-in plugin / defer). Require end-to-end benefit, not just a better diagnostic metric.

## Sources and implications

### 1. [Improving Repair Agents with Cause-Chain Diagnoses](https://arxiv.org/abs/2611.30574)

FORECAST contrasts passing and failing executions, providing a cause chain to an existing repair agent. It assumes a reproducer. Compare raw logs, size-matched neutral excerpts and a divergence brief derived from the same public traces. Never give the plugin hidden tests or the reference fix. Charge tracing overhead. If only human curation wins, no autonomous feature.

### 2. [Can Coding Agents Verify Their Own Diagnoses?](https://arxiv.org/abs/2612.09483)

Both Qwen checkpoints selected distinguishing inputs on 11/24 synthetic tasks. Separate finding a discriminating check from interpreting its result. Compare a neutral prompt with a prompt asking which observation separates two suspected causes. A supplied discriminating check is a diagnostic upper bound only.

### 3. [UTBoost: Rigorous Evaluation of Coding Agents on SWE-Bench](https://arxiv.org/abs/2506.09289)

Augmented tests exposed false passes. Before trials, verify that hidden checks reject symptom suppression, hard-coded outputs and overbroad changes, yet allow alternative valid fixes. Keep these checks outside the agent workspace. This is grader design, not a new plugin test runner.

### 4. [Beyond Isolated Tasks: A Framework for Evaluating Coding Agents on Sequential Software Evolution](https://arxiv.org/abs/2604.03035)

SWE-STEPS tests dependent PR chains. Repeat earlier hidden tests after later changes. Report retained successes out of assigned work and complete chains, not just immediate passes. Include independent queues separately.

### 5. [Pairing Matters: Performance, Failures, and Efficiency in Lightweight Coding Agents](https://arxiv.org/abs/2610.32131)

Harness rankings varied by model. Pin each deployment and compare within it against tuned native and ordinary notes. Never infer a small-model effect by comparing hosted Kiro to local OpenCode.

### 6. [SWE-VERIFIER: Selective Verification for Cost-Efficient Coding Agents](https://arxiv.org/abs/2610.30284)

A trained verifier checked fewer than 4% of steps but increased cost over baseline. Compare no intervention, always review and a bounded trigger on contradictory observations or identical failed attempts. A heuristic is not their trained verifier; charge all retries.

### 7. [Evaluating AGENTS.md: Are Repository-Level Context Files Helpful for Coding Agents?](https://arxiv.org/abs/2602.11988)

Extra repository instructions can increase exploration and cost. Compare existing rules alone against a brief at every turn and the same brief only on a trigger. Never suppress host rules. Prefer silence if no marginal benefit.

### 8. [ASSAY: Testing Harness Edits Where the Agent Fails](https://arxiv.org/abs/2612.17171)

ASSAY branches from the same decision state. Adapt its paired comparison, not its harness optimizer. Its tasks are not SWE. Replay only where repo, tool state, budget and visible prefix can be matched. Confirm with complete runs on unseen tasks.

## DOI metadata (BibTeX)

```bibtex
@misc{https://doi.org/10.48550/arxiv.2611.30574,
  doi = {10.48550/ARXIV.2611.30574},
  url = {https://arxiv.org/abs/2611.30574},
  author = {Smytzek, Marius and Eberlein, Martin and Grunske, Lars and Zeller, Andreas},
  keywords = {Software Engineering (cs.SE), FOS: Computer and information sciences, D.2.5; D.2.7; I.2.2},
  title = {Improving Repair Agents with Cause-Chain Diagnoses},
  publisher = {arXiv},
  year = {2026},
  copyright = {Creative Commons Attribution 4.0 International}
}

@misc{https://doi.org/10.48550/arxiv.2612.09483,
  doi = {10.48550/ARXIV.2612.09483},
  url = {https://arxiv.org/abs/2612.09483},
  author = {Yang, Junyi},
  keywords = {Software Engineering (cs.SE), Artificial Intelligence (cs.AI), FOS: Computer and information sciences},
  title = {Can Coding Agents Verify Their Own Diagnoses?},
  publisher = {arXiv},
  year = {2026},
  copyright = {Creative Commons Attribution 4.0 International}
}

@misc{https://doi.org/10.48550/arxiv.2506.09289,
  doi = {10.48550/ARXIV.2506.09289},
  url = {https://arxiv.org/abs/2506.09289},
  author = {Yu, Boxi and Zhu, Yuxuan and He, Pinjia and Kang, Daniel},
  keywords = {Software Engineering (cs.SE), Computation and Language (cs.CL), FOS: Computer and information sciences, FOS: Computer and information sciences, D.0; I.2},
  title = {UTBoost: Rigorous Evaluation of Coding Agents on SWE-Bench},
  publisher = {arXiv},
  year = {2025},
  copyright = {Creative Commons Attribution 4.0 International}
}

@misc{https://doi.org/10.48550/arxiv.2604.03035,
  doi = {10.48550/ARXIV.2604.03035},
  url = {https://arxiv.org/abs/2604.03035},
  author = {Shastry, KN Ajay and Senrayan, Ganesh and Satapara, Shrey and Panda, Pranoy and Devaguptapu, Chaitanya},
  keywords = {Software Engineering (cs.SE), Artificial Intelligence (cs.AI), FOS: Computer and information sciences, FOS: Computer and information sciences},
  title = {Beyond Isolated Tasks: A Framework for Evaluating Coding Agents on Sequential Software Evolution},
  publisher = {arXiv},
  year = {2026},
  copyright = {Creative Commons Attribution Non Commercial No Derivatives 4.0 International}
}

@misc{https://doi.org/10.48550/arxiv.2610.32131,
  doi = {10.48550/ARXIV.2610.32131},
  url = {https://arxiv.org/abs/2610.32131},
  author = {Zhao, Lu and Poskitt, Christopher M. and Lo, David},
  keywords = {Software Engineering (cs.SE), FOS: Computer and information sciences},
  title = {Pairing Matters: Performance, Failures, and Efficiency in Lightweight Coding Agents},
  publisher = {arXiv},
  year = {2026},
  copyright = {arXiv.org perpetual, non-exclusive license}
}

@misc{https://doi.org/10.48550/arxiv.2610.30284,
  doi = {10.48550/ARXIV.2610.30284},
  url = {https://arxiv.org/abs/2610.30284},
  author = {Zou, Kaijian and Chennareddy, Vaibhav and Zhang, Yunxiang and Deng, Naihao and Bai, Longju and Pei, Jiaxin and Mihalcea, Rada and Wang, Lu},
  keywords = {Machine Learning (cs.LG), Artificial Intelligence (cs.AI), FOS: Computer and information sciences},
  title = {SWE-VERIFIER: Selective Verification for Cost-Efficient Coding Agents},
  publisher = {arXiv},
  year = {2026},
  copyright = {Creative Commons Attribution Share Alike 4.0 International}
}

@misc{https://doi.org/10.48550/arxiv.2602.11988,
  doi = {10.48550/ARXIV.2602.11988},
  url = {https://arxiv.org/abs/2602.11988},
  author = {Gloaguen, Thibaud and Mündler-Sasahara, Niels and Müller, Mark Niklas and Raychev, Veselin and Vechev, Martin},
  keywords = {Software Engineering (cs.SE), Artificial Intelligence (cs.AI), FOS: Computer and information sciences},
  title = {Evaluating AGENTS.md: Are Repository-Level Context Files Helpful for Coding Agents?},
  publisher = {arXiv},
  year = {2026},
  copyright = {Creative Commons Attribution 4.0 International}
}

@misc{https://doi.org/10.48550/arxiv.2612.17171,
  doi = {10.48550/ARXIV.2612.17171},
  url = {https://arxiv.org/abs/2612.17171},
  author = {Meng, Yang and Li, Jiachun and Zhang, Qizheng and Liu, Zhenya and Zhao, Zhuokai and Chen, Yuxin},
  keywords = {Machine Learning (cs.LG), Artificial Intelligence (cs.AI), Computation and Language (cs.CL), FOS: Computer and information sciences},
  title = {ASSAY: Testing Harness Edits Where the Agent Fails},
  publisher = {arXiv},
  year = {2026},
  copyright = {arXiv.org perpetual, non-exclusive license}
}
```
