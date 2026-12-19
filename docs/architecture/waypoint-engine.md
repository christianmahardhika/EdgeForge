# Waypoint Engine

A waypoint is not a generic transcript summary. It is an interface-preserving handoff that lets an agent continue work without replaying the entire path.

## Proposed fields

```yaml
id: B2
title: Implement refresh token
parent: A1
status: in_progress
goal: Implement secure refresh token rotation
artifacts:
  - src/auth/refresh.ts
decisions:
  - Rotate refresh tokens on every use
constraints:
  - Preserve API compatibility
completed:
  - Refresh endpoint
failures:
  - Concurrent refresh duplicates rotation
evidence:
  - 12 of 14 tests passed
pending:
  - Fix concurrent refresh
next_action: Inspect transaction handling
```

The exact schema will be finalized after context-control experiments. Unknown fields must be preserved for forward compatibility.

## Waypoint-first restoration

On return, load the waypoint and relevant ancestor waypoints before a bounded recent transcript tail. The tail supplies local continuity; the waypoint supplies the durable interface.

## Checkpoint quality

A useful checkpoint should identify what was attempted, what changed, what evidence exists, what failed, and what action is next. A static marker alone is not a complete waypoint.
