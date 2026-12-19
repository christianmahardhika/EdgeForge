# Memory Lifecycle

## States

```text
FULL -> PRESERVED -> ARCHIVED -> EVICTED
  ^         ^           ^
  |         |           |
 return    return   restore/search
```

- `full`: active transcript is assembled.
- `preserved`: waypoint is assembled.
- `archived`: title and identity remain on the map.
- `evicted`: transcript and waypoint move to a recoverable store and leave the map context.

## Decay

Inactivity thresholds are configuration, not yet an EdgeForge default. Turn-based decay is likely more reproducible for agent sessions than wall-clock decay, but both should be supported only after measurement.

## Subtree rule

A node is evictable only when all descendants are evicted or absent. Eviction is relocation, never silent deletion.

## Ancestor promotion

When a descendant becomes full, ancestors up to a bounded horizon are promoted to preserved. The reference paper describes `h = 3`; EdgeForge should make this configurable and test the cost bound.
