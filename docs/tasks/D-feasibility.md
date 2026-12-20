# D Feasibility before graph

[Dispatch rules](README.md) · [Design](../design/cmp.md) · [Benchmark](../bench/protocol.md)

- [x] **D01** | `bench/out/hooks.md` | Prove mutable request surface with synthetic marker ⇒ stop projection lane if absent
- [ ] **D02** | `bench/out/hooks.md` | Verify stable public IDs across reload ⇒ stop if path binding ambiguous (runtime: partial — see bench/out/hooks.md)
- [x] **D03** | `src/project.mjs` | Map explicit fixture IDs to A or B ⇒ unmapped IDs trigger bypass
- [x] **D04** | `src/project.mjs` | Group one assistant call and result ⇒ one indivisible exchange
- [x] **D05** | `src/project.mjs` | Group parallel results by call ID ⇒ all retained in provider order
- [x] **D06** | `src/project.mjs` | Reject incomplete group ⇒ original request untouched
- [x] **D07** | `src/project.mjs` | Reject unknown provider metadata shape ⇒ bypass with reason
- [x] **D08** | `src/project.mjs` | Project A from immutable A-B-A fixture ⇒ no B detail and original deep-equal
- [x] **D09** | `src/project.mjs` | Keep current request exactly once ⇒ ordered after selected tail
- [x] **D10** | `src/project.mjs` | Keep host instructions and tools ⇒ unchanged required envelope
- [x] **D11** | `src/project.mjs` | Detect unscoped mixed summary ⇒ no isolation claim; bypass
- [x] **D12** | `index.mjs` | Connect experimental projection behind opt-in ⇒ default off, fixture route only
- [ ] **D13** | `bench/out/hooks.md` | Inspect A return at provider boundary ⇒ A present and B detail absent (runtime: skipped — see bench/out/hooks.md)
- [ ] **D14** | `bench/out/hooks.md` | Compare stored IDs against native append control ⇒ no extra drift (runtime: partial — see bench/out/hooks.md)
- [x] **D15** | `bench/out/hooks.md` | Repeat with parallel tools ⇒ no orphan or reordered groups
- [x] **D16** | `bench/out/hooks.md` | Repeat after native compaction ⇒ summary retained, contamination measured
- [x] **D17** | `bench/out/hooks.md` | Repeat with another session sentinel ⇒ zero cross-session markers
- [x] **D18** | `bench/out/hooks.md` | Publish support decision per host/provider ⇒ GO or notes-only, failure evidence linked
