# C Repair foundation

[Dispatch rules](README.md) · [Design](../design/cmp.md) · [Benchmark](../bench/protocol.md)

- [x] **C01** | `index.mjs` | Leave missing compaction result unset ⇒ C01 example passes
- [x] **C02** | `index.mjs` | Preserve supplied summary object ⇒ same identity and content
- [x] **C03** | `cmp.test.mjs` | Scope positive mock events to allowed agent ⇒ existing positive paths still exercised
- [x] **C04** | `index.mjs` | Skip guide when allowlist empty ⇒ agent system unchanged
- [x] **C05** | `index.mjs` | Skip context for disallowed agent ⇒ no added text
- [x] **C06** | `index.mjs` | Skip checkpoint for disallowed agent ⇒ note unchanged
- [x] **C07** | `index.mjs` | Reject missing agent identity in hooks ⇒ no writes or injection
- [x] **C08** | `storage.mjs` | Extract existing CLI ID validator ⇒ traversal and long IDs rejected
- [x] **C09** | `storage.mjs` | Share CLI directory check ⇒ redirected parent rejected
- [x] **C10** | `storage.mjs` | Share CLI file check ⇒ symlink and multiple links rejected
- [x] **C11** | `cli.mjs` | Use shared guards ⇒ existing CLI safety suite green
- [x] **C12** | `package.json` | Include storage module in files ⇒ pack lists module
- [x] **C13** | `index.mjs` | Use shared guards before note read ⇒ redirected fixture not exposed
- [x] **C14** | `index.mjs` | Use shared guards before checkpoint append ⇒ outside sentinel unchanged
- [x] **C15** | `index.mjs` | Report non-ENOENT storage error safely ⇒ reason only, no note bytes
- [x] **C16** | `package.json` | Add opencode-cmp alias ⇒ both bins point to cli.mjs
- [x] **C17** | `index.mjs` | Update guide to primary bin ⇒ guide includes opencode-edgeforge once
- [x] **C18** | `cmp.test.mjs` | Exercise disposal after reload ⇒ each registered hook disposed once
- [x] **C19** | `SPEC.md` | Correct CMP expansion and cite excerpt ⇒ Context Memory Path, no performance attribution
- [ ] **C20** | `bench/out/repair.md` | Repeat B manual summary on R ⇒ native summary retained and checkpoint unique
- [ ] **C21** | `bench/out/repair.md` | Disable repaired plugin and replay ⇒ no plugin markers or session writes
