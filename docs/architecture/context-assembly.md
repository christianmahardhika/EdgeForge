# Context Assembly

## Atomic swap

A path switch must compact before loading:

1. Finalize the outgoing waypoint.
2. Persist status and outcome.
3. Remove outgoing transcript from the assembly plan.
4. Load the incoming waypoint.
5. Load bounded ancestor waypoints.
6. Load a short incoming tail.
7. Render the session map.
8. Apply the model budget.

Loading the new full path before compacting the old one can transiently exceed the budget.

## Context budget

A budget should reserve space for system instructions, tools, map, waypoints, active tail, user request, output, and safety margin. Maximum model context is not necessarily the effective reasoning budget, especially for small local models.

Example budget categories are design guidance only and require benchmark validation.

## Provider safety

Selective assembly must preserve valid tool-call/tool-result relationships and provider-required ordering. It must modify the outgoing request only; persisted session history should remain complete and recoverable.
