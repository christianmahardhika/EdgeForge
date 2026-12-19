# A Freeze environment

[Dispatch rules](README.md) · [Design](../design/cmp.md) · [Benchmark](../bench/protocol.md)

- [ ] **A01** | `bench/manifest.json` | Pin git rev-parse HEAD ⇒ record base SHA or document drift
- [ ] **A02** | `bench/manifest.json` | Record node -v ⇒ major ≥22
- [ ] **A03** | `bench/manifest.json` | Record opencode --version ⇒ pin build or block host trials
- [ ] **A04** | `bench/manifest.json` | Inspect public context hook type ⇒ cite version and writable fields or absent
- [ ] **A05** | `bench/manifest.json` | Inspect public compaction callback ⇒ cite ownership of result or unknown
- [ ] **A06** | `bench/manifest.json` | Check public history read endpoint ⇒ record documented ID and ordering guarantees
- [ ] **A07** | `bench/manifest.json` | Locate documented host run invocation ⇒ record sanitized command and isolation flags
- [ ] **A08** | `bench/manifest.json` | Resolve actual loaded model ⇒ record checkpoint hash; no alias alone
- [ ] **A09** | `bench/manifest.json` | Record tokenizer and quantization ⇒ identify both or block token claims
- [ ] **A10** | `bench/manifest.json` | Freeze sampling and reasoning settings ⇒ same values all arms
- [ ] **A11** | `bench/manifest.json` | Record hardware and runtime limits ⇒ context, output, timeout, tool cap pinned
- [ ] **A12** | `bench/manifest.json` | Run npm test on frozen checkout ⇒ record actual pass/fail/skip counts
- [ ] **A13** | `bench/manifest.json` | Run npm pack --dry-run ⇒ record packaged files and bin mapping
