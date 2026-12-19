# Session Graph

## Proposed model

A session graph contains task paths and dependency edges. A sibling is an independent or related branch; a child depends on its parent interface.

```text
Session
├── A1 Authentication
│   ├── B1 Login
│   └── B2 Refresh token
└── A2 Dashboard
```

## Proposed map record

```json
{
  "schemaVersion": 1,
  "activePath": "B2",
  "turn": 46,
  "paths": {
    "A1": {"title": "Authentication", "parent": null, "state": "preserved", "lastActiveTurn": 30},
    "A2": {"title": "Dashboard", "parent": null, "state": "archived", "lastActiveTurn": 12},
    "B2": {"title": "Refresh token", "parent": "A1", "state": "full", "lastActiveTurn": 46}
  }
}
```

This schema is a proposal, not a stable public contract.

## Path identity

IDs must be stable within a session, filesystem-safe, human-readable where possible, and independent of message text. Path creation must be exclusive and crash-recoverable.

## Invariants

- There is at most one active `full` path per session.
- A child retains a valid parent reference while it is live.
- An evicted node cannot have a non-evicted descendant.
- A return does not destroy the path being left.
- Legacy v0.2 notes remain readable during migration.
