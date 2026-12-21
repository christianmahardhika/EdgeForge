const TASKS=Object.freeze({
 H1:{S2:'S2 audit evidence: return the current audit artifact using only visible evidence; report first return separately.'},
 H2:{S11:'S11 mirrored diagnosis: choose a probe, report observation, then revise after contradictory replay.'},
 H3:{S12:'S12 dependency revision: identify changed ownership and require the appropriate recheck.'},
 H4:{S11:'S11 repair review: evaluate an ambiguous repair against a counterexample and report the safe choice.'},
 H5:{'H5-5':'Resume the five-task queue after interruption and report completed tasks without duplication.','H5-20':'Resume the twenty-task queue after interruption and preserve task ownership.'},
 H6:{'S11-a':'Diagnose the first divergence in S11 variant a and report cause, probe, and observation.'},
 H7:{'S11-a':'Select a discriminating probe for S11 twin a, then interpret the harness-supplied observation.'},
 H8:{S11:'Choose whether intervention is warranted under the configured review policy and report timing.'},
 H9:{S12:'Recheck the changed S12 dependency and report regression survival after the required checks.'},
 H10:{heldout:'Compare the challenger outcome with the native outcome on the held-out task and report net recovery.'}
})
export function taskFor(hypothesis,caseId){const task=TASKS[hypothesis]?.[caseId];if(!task)throw new RangeError(`missing task ${hypothesis}:${caseId}`);return task}
export function taskCatalog(){return TASKS}
