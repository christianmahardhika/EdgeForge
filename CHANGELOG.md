# Changelog

All notable changes to `opencode-edgeforge` are documented here.

## [Unreleased]

### Release limits and evidence

- Published the supported matrix: the D18 GO is limited to OpenCode `2.6.5` with `strataobs` on the tested projection arm.
- Documented that native-summary filtering is unproven because post-compaction summaries resurrected B detail.
- Documented opt-out/recovery and the untrusted-note boundary.
- No live benchmark results or general provider/model performance claims are made; synthetic/unit evidence remains distinct from trials.

### Branding

- Product name introduced: **EdgeForge**.
- Package name changed to `opencode-edgeforge`.
- Native plugin ID changed to `edgeforge`.
- CMP remains the technical name for the Context Model Path storage layer.

## [0.2.0] - 2026-12-19

### Added

- Native OpenCode V2 plugin integration verified with OpenCode `v2.6.4`.
- Async `agent.transform()` registration with cleanup support.
- Native `session.context` hook using the current OpenCode `sessionID`.
- Automatic loading of the active project-local CMP note.
- Bounded context injection for long notes.
- Goal and Next steps prioritization when notes exceed the context budget.
- Native `session.compaction` hook.
- Deduplicated `CMP Checkpoint` persistence during compaction.
- Regression coverage for plugin loading contracts, context injection, truncation, and checkpoint behavior.

### Changed

- Version bumped from `0.1.0` to `0.2.0`.
- README expanded with native V2 configuration, storage, safety, and development instructions.
- Specification updated for session-aware context and compaction behavior.

### Compatibility

- CLI commands and the v0.1 storage layout remain compatible.
- Legacy `session-map.json` and `paths/` data remain read-only fallbacks.
- Runtime dependencies remain at zero.

## [0.1.0] - 2026-12-18

### Added

- Session-isolated Markdown notes under `.opencode/cmp/sessions/`.
- `start`, `status`, and `archive` CLI commands.
- Case-distinct session filename suffixes based on SHA-256.
- Exclusive note creation and unique hard-link archives.
- Read-only fallback for legacy CMP pointers.
- Optional OpenCode agent prompt guide.
- Safety checks for redirected storage, traversal, symlinks, non-regular files, and multiply linked files.
- Initial CLI and plugin test suite.
