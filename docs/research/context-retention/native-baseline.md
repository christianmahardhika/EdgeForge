# Native paired baseline — offline preparation only

From the repository root with Node 22+, run:

```sh
node bench/run-hypothesis-native.mjs
node bench/verify-offline.mjs
```

The second command runs the [portable offline checks](offline-results.md). The first command validates the driver registry and emits a plan for every distinct hypothesis/case/replicate in the research matrix. It does not start a server, call a model, or write measurements. A successful exit validates preparation only. All native controls remain BLOCKED. The previous failed connection was to an unverified route and does not show that OpenCode itself failed.

H6 and H7 direct-local diagnostics are not native controls. H6 scores the reported cause, not a patch. H7 supplies the selected probe's fixture observation and counts both calls on a completed exchange. The offline tests check contracts, not model quality. Do not treat the generic behavioral task catalog as a repository execution environment.

Before any native comparison, verify the installed OpenCode version and its documented CLI or SDK with a real isolated workspace. Require matched tasks, budget enforcement, actual usage, diff digest, independent tests and hidden grading. Do not accept grades from the evaluated model. Follow the [campaign contract](campaign.md) before live trials.
