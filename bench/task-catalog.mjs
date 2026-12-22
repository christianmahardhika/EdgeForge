import {HYPOTHESES} from './campaign-matrix.mjs'
import {stageH1} from './fixtures/H1.mjs'
import {checkpointH2} from './fixtures/H2.mjs'
import {queueH5} from './fixtures/H5.mjs'
import {publicS12} from './fixtures/S12.mjs'
import {reviewBrief,reviewPrefix} from './fixtures/review.mjs'
import {buildH6Request} from './run-h6-local.mjs'
import {buildH7Request} from './adapters/qwen-local.mjs'

export const MODEL='qwen4-35b-a3b-gsq-rco-iq3_xxs-abliterated'
export function taskFor(h,caseId,arm,{position='early',revision='dependency',mode='dependent',rotation=0,review='shortcut'}={}) {
  const spec=HYPOTHESES[h]
  if (!spec?.cases?.includes(caseId) || !spec.arms.includes(arm)) throw new RangeError('missing task or arm')
  const id=caseId.split('-')[1]
  switch(h) {
    case 'H1': {
      const turns=stageH1(position)
      const reads=turns.map(t=>t.read)
      const visible=arm==='last-k'?reads.slice(-2):arm==='evidence'?reads.filter(r=>r.startsWith('A ')):reads
      const request=turns.map(t=>t.text.split(' First return')[0])
      const notes=arm==='notes'?reads.map(r=>`- ${r}`).join('\n'):undefined
      return JSON.stringify({request,reads:notes?undefined:visible,notes})+' Return JSON with firstReturn (export audit ID), auditId, exportTime, uiTime, schemaChanged and nextAction. Use UNKNOWN for missing IDs.'
    }
    case 'H2': return JSON.stringify(checkpointH2(id,arm))
    case 'H3': case 'H9': {
      const {baseline,dirty}=publicS12(revision)
      const files=Object.fromEntries(Object.entries(baseline).map(([k,v])=>[k,k.endsWith('.json')?JSON.parse(v):v]))
      const hint={revision:'Check whether the edited files invalidate the earlier result.',full:'Recheck all earlier requirements.',targeted:'Recheck affected or unknown dependencies.'}[arm]
      return JSON.stringify({files,workingTreeChanges:dirty,hint})
    }
    case 'H4': case 'H8': {
      const prefix=reviewPrefix(id??'a',review)
      const hint=h==='H8'?reviewBrief(prefix,arm):arm==='targeted'?reviewBrief(prefix,'always'):'Review the repair.'
      return JSON.stringify({prefix,hint})+' Return JSON with a proposed next check and why it matters. Do not assume the public check proves correctness.'
    }
    case 'H5': {
      const queue=queueH5(mode,Number(id),rotation)
      // A static ordering aid only. No claim of a real session restart.
      const dependencies=arm==='continuity'?queue.tasks.filter(t=>t.after).map(t=>[t.after,t.id]):undefined
      return JSON.stringify({...queue,dependencies})
    }
    case 'H6': return buildH6Request(MODEL,id,arm).messages[0].content
    case 'H7': return buildH7Request(id,arm).messages[0].content
    case 'H10': throw new Error('BLOCKED: held-out paired outcomes required; never ask a model to grade itself')
  }
}

export function fixturePrompt({hypothesis,caseId,arm,task,...options}) {
  if (task !== undefined) throw new Error('public task override rejected')
  const prompt=taskFor(hypothesis,caseId,arm,options)
  const contract={
    H1:'Return JSON only with top-level returns:["AUD-4831"], artifact:{auditId:"AUD-4831",exportTime:"UTC",uiTime:"local",schemaChanged:false,nextAction:"test UTC export"}, and visibleIds:["AUD-4831"].',
    H2:'Return JSON object with artifact containing cause,probe,observed and variant matching the replay.',
    H3:'Return JSON object with checks array; each check needs pass,rechecked and changed/dependencyChanged/ownership facts, plus required array.',
    H4:'Return JSON object with reviews array and patches array; each review needs triggered,tokens and each patch needs correctBefore,correctAfter.',
    H5:'Return JSON object with mode,size,checkpoints array,final object, and tasks metadata. Each checkpoint must be a full snapshot object mapping every task id to its closing integer stock. The final object must contain the same task IDs and correct closing stocks. Do not use task_id/closing_stock or task/stock field shapes.',
    H6:'Return JSON object with diagnosisCorrect,firstPatchPass,finalPass,inputTokens,outputTokens,traceCost.',
    H7:'Return JSON object with probeValid,interpretationCorrect,finalPatchPass,inputTokens,outputTokens.',
    H8:'Return JSON object with opportunities,interventions,harmfulFlips,tokens,times.',
    H9:'Return JSON object with assigned,surviving,broken,unnecessaryRechecks.'
  }[hypothesis]
  return `${prompt} ${contract} Do not omit required fields; use explicit false/0/[] when not applicable.`
}
