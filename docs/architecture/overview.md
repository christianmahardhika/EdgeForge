# Architecture Overview

## Design goal

EdgeForge should help a smaller local model spend its effective context on the active task instead of carrying unrelated session residue. CMP is a cross-task context layer; within-task planning and verification remain separate concerns.

```mermaid
flowchart TD
  U[User request] --> O[OpenCode V2]
  O --> E[EdgeForge]
  E --> B[Boundary detector]
  B --> N[Path navigator]
  N --> G[Session graph]
  N --> L[Lifecycle manager]
  N --> W[Waypoint manager]
  G --> A[Context assembler]
  L --> A
  W --> A
  A --> C[Context budget]
  C --> M[Local model]
  M --> T[Agent tools]
  T --> W
```

## Current foundation

v0.2.0 has native plugin loading, project-local Markdown, session-aware context injection, and a bounded compaction marker. It is a foundation, not a complete CMP engine.

## Target pipeline

1. Classify the user boundary conservatively.
2. Finalize the outgoing path waypoint.
3. Persist graph and lifecycle state.
4. Offload irrelevant outgoing transcript from the assembly plan.
5. Restore the selected path, ancestors within the horizon, and a short tail.
6. Render the map.
7. Enforce the context budget.
8. Release the next inference.

The persisted OpenCode history must remain intact even when the outgoing model request is selective.
