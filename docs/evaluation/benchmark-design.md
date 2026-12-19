# Benchmark Design

The available CMP paper excerpt proposes evaluation; it does not provide a completed formal benchmark. EdgeForge must report independently reproduced results.

See the [paired OpenCode protocol](../bench/protocol.md) for the primary comparisons. The broader conditions below are research references, not mandatory trial arms.

## Conditions

1. Local model without memory management.
2. Sliding/windowed history.
3. Native OpenCode compaction.
4. EdgeForge foundation.
5. Full CMP engine when implemented.
6. Frontier model as a reference baseline, not as a claim of equivalence.

## Interleaved scenario

Construct a session that alternates independent tasks, dependent branches, and returns to earlier tasks. Use existing single-task tasks as ingredients where licensing permits.

## Metrics

- Task success rate.
- Return fidelity.
- Context tokens and peak context.
- Context contamination.
- Tool-call accuracy.
- Repeated failure rate.
- Latency.
- Total inference cost.
- Recovery success after eviction.

## Reporting discipline

Record model, provider, context limit, prompt, tools, seed where available, hardware, thresholds, and failures. Do not present author-reported CMP numbers as EdgeForge measurements.
