# Contributing to EdgeForge

## Before opening a pull request

- Use Node.js 22 or newer.
- Keep runtime dependencies at zero unless the change is explicitly justified.
- Run `npm test`, `git diff --check`, and `npm pack --dry-run`.
- Add or update focused tests for behavior changes.
- Do not commit `.opencode/cmp/`, benchmark run logs, secrets, raw prompts, or private tool payloads.
- Keep benchmark claims tied to evidence files; blocked or unmeasured work must remain labelled as such.

## Pull requests

Describe the behavior, tests run, security impact, and any compatibility or evidence limitations. Keep commits focused and avoid unrelated formatting changes.

## Design expectations

Respect host ownership, agent/session scoping, untrusted-note boundaries, explicit bypass reasons, and append-only benchmark evidence. A disabled plugin must preserve host behavior.
