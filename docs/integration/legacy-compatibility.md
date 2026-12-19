# Legacy Compatibility

EdgeForge preserves the v0.1/v0.2 CLI storage contract:

- Existing `.opencode/cmp/sessions/` notes remain usable.
- `session-map.json` and `paths/` are read-only fallbacks.
- Existing archive behavior remains unchanged.
- Legacy `opencode-cmp` command compatibility is a planned branding follow-up.

No automatic migration should overwrite or reinterpret a legacy note. Migration, if added later, must be explicit, reviewable, and reversible.
