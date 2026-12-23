# Strata H1–H10 live verdict — 2026-12-23

**Model**: `qwen4-35b-a3b-gsq-rco-iq3_xxs-abliterated` @ `http://127.0.0.1:8080/v1`
(varian `#low` direplikasi: `reasoning_effort: low`, reasoning budget 2048)
**Suite**: `h1-h10-reviewed-v2`, oracle grading offline milik repo (identik `grade-h1-h9.mjs`).
**Runner**: `bench/run-strata-h1-h10.mjs` (resumable, self-approved digest gate noted).

## Runs

| Run | State file | Budget | Replicates | Cells | PASS | FAIL | UNGRADED | BLOCKED | Truncated |
|---|---|---|---|---|---|---|---|---|---|
| #1 kanonik | `strata-h1-h10.json` | 2048 | 1 | 35 | 2 | 29 | 2 | 2 | 11 |
| #2 fair | `strata-h1-h10-mt8192.json` | 8192 | 1 | 35 | 0 | 29 | 4 | 2 | 0 |
| #3 fair | `strata-h1-h10-rep3.json` | 8192 | 3 | 105 | 3 | 86 | 10 | 6 | 0 |

Run #3 digest `eddb466fbda3…`; 99/105 terukur, 6 blocked (H10 by design).
Tokens run #3: 23.928 in / 144.120 out. Rata-rata 20,9 s/sel.

## Per hipotesis (run #3, replicates=3)

| H | Cells | PASS | Catatan |
|---|---|---|---|
| H1 | 12 | 0 | Konsisten nol di semua run; repo sendiri menandai prompt H1 sebagai *invalid retrieval test* |
| H2 | 12 | 3 | structured 2/6 vs plain 1/6 — arah tidak konsisten antar kasus |
| H3 | 6 | 0 | JSON valid, oracle menolak |
| H4 | 12 | 0 | |
| H5 | 12 | 0 | 10/12 UNGRADED `oracle-input-mismatch` (kontrak harness, bukan silent-fail) |
| H6 | 18 | 0 | JSON valid, diagnosis konsisten salah |
| H7 | 12 | 0 | |
| H8 | 9 | 0 | |
| H9 | 6 | 0 | |
| H10 | 6 | 0 (blocked) | Butuh held-out pairs + grader independen |

## H2 — satu-satunya sinyal, dan tetap tidak signifikan

Per replikasi (run #3):
- S11-a plain: 0/3 · S11-a structured: **2/3**
- S11-b plain: **1/3** · S11-b structured: 0/3

Pooled semua run fair + kanonik: structured 4/10 vs plain 1/10, Fisher exact two-sided **p ≈ 0,30** → tidak signifikan.
Run #1 (structured 2/2, plain 0/2) tidak direplikasi → sinyal run #1 adalah noise.

## Kesimpulan

1. **Verdict per metodologi repo: INCONCLUSIVE** untuk semua arah hipotesis.
2. Model lokal ini **di bawah baseline Luna** (10/33 PASS kanonik vs 2/33 di sini).
3. Temperature=0 tidak deterministik di server ini (llama.cpp + speculative decoding): PASS berpindah antar arm/kasus/replikasi secara acak.
4. Truncation bukan penyebab kegagalan: budget 8192 menghilangkan semua `finish=length` tanpa menaikkan skor.
5. H5 butuh perbaikan harness (bentuk keluaran tidak sesuai kontrak oracle) sebelum bisa disimpulkan.

## Artefak

- `bench/out/strata-h1-h10{,-mt8192,-rep3}.{json,log}`
- `bench/run-strata-h1-h10.mjs` (env: `STRATA_ENDPOINT`, `BENCH_MAX_TOKENS`, `BENCH_TIMEOUT_MS`, `BENCH_REPLICATES`)