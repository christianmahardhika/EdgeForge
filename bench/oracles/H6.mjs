export function scoreH6({diagnosisCorrect=false, firstPatchPass=false, finalPass=false, inputTokens=0, outputTokens=0, traceCost=0} = {}) {
  return {diagnosisCorrect: diagnosisCorrect === true, firstPatchPass: firstPatchPass === true, finalPass: finalPass === true, inputTokens, outputTokens, traceCost, totalTokens: inputTokens + outputTokens}
}
export function compareH6(a,b) { return {diagnosisDelta:Number(a.diagnosisCorrect)-Number(b.diagnosisCorrect), finalDelta:Number(a.finalPass)-Number(b.finalPass), tokenDelta:a.totalTokens-b.totalTokens} }
