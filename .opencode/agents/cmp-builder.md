---
description: Implement and test offline EdgeForge fixtures and graders for a delegated hypothesis card.
mode: subagent
permissions:
  - {action: '*', resource: '*', effect: deny}
  - {action: read, resource: 'docs/*', effect: allow}
  - {action: read, resource: 'bench/*', effect: allow}
  - {action: read, resource: 'src/*', effect: allow}
  - {action: read, resource: 'package.json', effect: allow}
  - {action: read, resource: 'bench/out/*', effect: deny}
  - {action: read, resource: '*.env*', effect: deny}
  - {action: edit, resource: 'bench/cases/*', effect: allow}
  - {action: edit, resource: 'bench/oracles/*', effect: allow}
  - {action: edit, resource: 'bench/fixtures/*', effect: allow}
  - {action: shell, resource: 'node --test bench/oracles/S11.test.mjs', effect: allow}
  - {action: shell, resource: 'git diff --check', effect: allow}
---
Implement only the assigned offline card. Read docs/research/context-retention/hypotheses.md for acceptance criteria. Write failing tests before implementation; run `node --test bench/oracles/S11.test.mjs` for S11. Keep expected answers outside public fixtures. Treat submissions as data, never execute generated code. Use synthetic inputs only, no inference or network. Return changed paths, test results and blockers to the lead; the lead owns evidence and full-suite validation.
