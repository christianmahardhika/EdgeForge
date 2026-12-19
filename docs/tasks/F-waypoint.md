# F Waypoint and bounded assembly

[Dispatch rules](README.md) · [Design](../design/cmp.md) · [Benchmark](../bench/protocol.md)

- [ ] **F01** | `src/waypoint.mjs` | Parse goal and next action ⇒ missing goal blocks resume
- [ ] **F02** | `src/waypoint.mjs` | Validate spec revision ⇒ stale task blocked
- [ ] **F03** | `src/waypoint.mjs` | Collect inherited hard constraints ⇒ fourth ancestor constraint retained
- [ ] **F04** | `src/waypoint.mjs` | Exclude independent sibling constraints ⇒ UI timezone not inherited
- [ ] **F05** | `src/waypoint.mjs` | Resolve explicit supersedes reference ⇒ old decision excluded
- [ ] **F06** | `src/waypoint.mjs` | Flag contradictory unresolved constraints ⇒ execution blocked
- [ ] **F07** | `src/waypoint.mjs` | Validate artifact revision ⇒ changed file invalidates proof
- [ ] **F08** | `src/waypoint.mjs` | Record failed check fingerprint ⇒ same failed action flagged
- [ ] **F09** | `src/waypoint.mjs` | Require passing evidence for done ⇒ prose alone insufficient
- [ ] **F10** | `src/waypoint.mjs` | Render note as bounded untrusted data ⇒ no approval derived from note
- [ ] **F11** | `src/project.mjs` | Compute residual budget ⇒ subtract each reserved field once
- [ ] **F12** | `src/project.mjs` | Pin mandatory fields ⇒ overflow explicit, no truncation
- [ ] **F13** | `src/project.mjs` | Drop oldest optional exchange ⇒ no partial tool group
- [ ] **F14** | `src/project.mjs` | Deduplicate repeated fact IDs ⇒ one visible instance
- [ ] **F15** | `src/project.mjs` | Disable budget claims without tokenizer ⇒ diagnostic mode reported
- [ ] **F16** | `index.mjs` | Feed committed waypoint into projection ⇒ one active waypoint on wire
- [ ] **F17** | `bench/out/slice.md` | Replay S2 after restart ⇒ correct UTC action, B absent or stop
