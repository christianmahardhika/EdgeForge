# Return Fidelity

Return fidelity measures whether an agent can resume an earlier task accurately after unrelated work intervenes.

## Suggested protocol

1. Start task A and create verifiable progress.
2. Switch to independent task B.
3. Optionally create a dependent branch C.
4. Switch again or allow lifecycle decay.
5. Return to A with a request that depends on a detail established before the switch.
6. Score task completion, artifact correctness, decision consistency, and unnecessary rework.

## Core comparison

Compare full history, sliding window, native compaction, and CMP under the same model and tools. Include a no-return control so the test does not measure only ordinary task ability.

Return fidelity is a proposed EdgeForge metric, not a result currently established by this repository.
