export function scoreH7({probeValid=false, interpretationCorrect=false, finalPatchPass=false, inputTokens=0, outputTokens=0} = {}) {
  return {probeValid:probeValid===true, interpretationCorrect:interpretationCorrect===true, finalPatchPass:finalPatchPass===true, inputTokens, outputTokens, totalTokens:inputTokens+outputTokens}
}
export function compareH7(a,b) { return {probeDelta:Number(a.probeValid)-Number(b.probeValid), interpretationDelta:Number(a.interpretationCorrect)-Number(b.interpretationCorrect), finalDelta:Number(a.finalPatchPass)-Number(b.finalPatchPass)} }
