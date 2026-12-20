# I Shadow detection

[Dispatch rules](README.md) · [Design](../design/cmp.md) · [Benchmark](../bench/protocol.md)

- [x] **I01** | `src/boundary.mjs` | Recognize explicit continue ⇒ active ID retained
- [x] **I02** | `src/boundary.mjs` | Recognize explicit return ⇒ existing ID only
- [x] **I03** | `src/boundary.mjs` | Recognize dependent cue ⇒ child suggestion only
- [x] **I04** | `src/boundary.mjs` | Recognize independent cue ⇒ root suggestion only
- [x] **I05** | `src/boundary.mjs` | Abstain on ambiguous title ⇒ no state mutation
- [ ] **I06** | `bench/out/boundary.md` | Compare predictions to blinded labels ⇒ confusion counts and abstentions reported
