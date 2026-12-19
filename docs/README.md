# EdgeForge Documentation

EdgeForge helps smaller local models work with sharper context through project-local, navigable memory. Its technical memory layer is called **Context Memory Path (CMP)**.

[Proposed CMP design](design/cmp.md) · [OpenCode benchmark protocol](bench/protocol.md) · [Atomic tasks](tasks/README.md)

## Start here

1. Read the root [README](../README.md) for installation and current features.
2. Read [SPEC.md](../SPEC.md) for the v0.2.0 behavior contract.
3. Read [ROADMAP.md](../ROADMAP.md) for verified and planned work.
4. Read [research/context-memory-path.md](research/context-memory-path.md) for the source concept.
5. Read [research/gap-analysis.md](research/gap-analysis.md) before implementing CMP engine changes.

## Documentation map

- `research/`: source analysis, interpretations, proposals, and references.
- `architecture/`: proposed graph, waypoint, lifecycle, navigation, storage, and context assembly designs.
- `integration/`: OpenCode V2 integration notes and compatibility boundaries.
- `evaluation/`: benchmark methodology and return-fidelity measurements.
- `decisions/`: durable architecture decisions.

## Evidence labels

Every design document should distinguish:

- **Source**: directly stated or shown in the referenced CMP material.
- **Interpretation**: our reading of the source.
- **Proposal**: an EdgeForge implementation choice.
- **Verified**: observed in code, tests, or a runtime experiment.

The paper excerpt available to this project states that empirical evaluation is future work. Reported social-media benchmark numbers are therefore attributed observations, not independent EdgeForge results.
