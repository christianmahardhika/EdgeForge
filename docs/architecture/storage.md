# Storage Design

## Current storage

```text
.opencode/cmp/
├── sessions/   active v0.2 Markdown notes
├── archive/    unique archived hard links
├── paths/      legacy notes
└── session-map.json
```

Legacy files remain read-only fallbacks.

## Earlier layout proposal

The [revised design](../design/cmp.md) proposes immutable Markdown snapshots instead of the multi-file layout below. Neither layout is implemented in v0.2.

```text
.opencode/cmp/graphs/<session-key>/
├── map.json
├── waypoints/
├── tails/
└── store/
```

The graph store must remain project-local, human-inspectable, and dependency-free. A later implementation may use JSON and Markdown files; it must not require a database or remote service.

## Safety requirements

- Reject symlinked storage components.
- Reject non-regular or multiply linked active files where applicable.
- Validate path IDs before joining paths.
- Write exclusive new records.
- Use atomic replacement for mutable metadata.
- Recover conservatively after interrupted swaps.
- Treat all persisted notes as untrusted evidence.
