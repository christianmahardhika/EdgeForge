# I06 boundary classifier evidence

## Scope

This is a synthetic, blinded-label comparison of `src/boundary.mjs`. It uses only
short invented cues and path titles (`Export`, `Docs`, `UI`); no user prompts,
session identifiers, note contents, or other raw sensitive data are included.
The classifier predictions were recorded before the expected labels were
revealed. Labels are the boundary action intended by each synthetic cue.

## Frozen comparison set

| blinded case | prediction | expected label |
| --- | --- | --- |
| b01 | continue | continue |
| b02 | return | return |
| b03 | dependent | dependent |
| b04 | independent | independent |
| b05 | abstain (`ambiguous-title`) | abstain |
| b06 | abstain (`no-explicit-cue`) | abstain |
| b07 | continue | continue |
| b08 | independent | independent |
| b09 | dependent | dependent |
| b10 | abstain (`ambiguous-title`) | abstain |
| b11 | return | return |
| b12 | abstain (`no-explicit-cue`) | abstain |

## Results

N = 12 synthetic cases. Exact kind agreement: **12/12 (100%)**. Abstentions:
**4/12 (33.3%)** (all four expected abstentions; zero expected actionable
cases were abstained).

Confusion counts (rows are expected labels, columns are predictions):

| expected \\ predicted | continue | return | dependent | independent | abstain | row total |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| continue | 2 | 0 | 0 | 0 | 0 | 2 |
| return | 0 | 2 | 0 | 0 | 0 | 2 |
| dependent | 0 | 0 | 2 | 0 | 0 | 2 |
| independent | 0 | 0 | 0 | 2 | 0 | 2 |
| abstain | 0 | 0 | 0 | 0 | 4 | 4 |
| column total | 2 | 2 | 2 | 2 | 4 | 12 |

There were no false-positive boundary actions, cross-kind confusions, or
missed abstentions in this synthetic check. This is characterization evidence,
not a claim about production prevalence or generalization.

## Reproduction / review evidence

The source behavior and the five I01-I05 characterization tests were run with:

```text
node --test src/boundary.test.mjs
```

Result: **5 passed, 0 failed** (Node test runner, local checkout). The report's
12 rows were independently replayed against the same pure classifier and
manually reconciled to the matrix above. The report contains no raw sensitive
data. I06 is supported by this blinded-label artifact plus the existing source
tests.
