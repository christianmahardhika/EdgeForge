# EdgeForge Benchmark Data (`analyze-data`)

This branch collects **opt-in, consent-verified, non-secret** community benchmark submissions for EdgeForge.

## Privacy & Consent Policy

- Submissions must be generated with explicit user consent (`consent.confirmed === true`).
- Only allowlisted metrics are accepted: `os`, `nodeVersion`, `host`, `model`, `provider`, `scenario`, `arm`, `inputTokens`, `outputTokens`, `totalTokens`, `latencyMs`, `passed`.
- **Never** submit prompts, file contents, source code, file paths, usernames, hostnames, `.env` files, or API keys/tokens.

## How to Submit

1. Run your local benchmark and generate a sanitized submission using:
   ```bash
   node bench/contribute-result.mjs --input path/to/metrics.json
   ```
2. Review the preview and type `YES` to confirm consent.
3. Fork `christianmahardhika/EdgeForge`, switch to `analyze-data`, add your file under `submissions/<your-id>.json`, and open a Pull Request targeting `analyze-data`.
