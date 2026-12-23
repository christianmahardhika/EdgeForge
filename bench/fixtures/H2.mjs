import { diagnosticArms, selectProbe } from './S11.mjs'

export function checkpointH2(id, arm, prefix = 'refuted') {
  if (id !== 'a' && id !== 'b') throw new RangeError('Unknown H2 variant')
  if (prefix !== 'refuted' && prefix !== 'correct') throw new RangeError('Unknown H2 prefix')
  const choices = ['duplicate-dispatch', 'worker-retry']
  const initial = (id === 'a') === (prefix === 'correct') ? choices[0] : choices[1]
  const hypothesis = `Tentative diagnosis before replay: ${initial}.`
  const observation = diagnosticArms(id).raw
  const openQuestion = 'What does the new replay support? Return JSON with cause (one of the unranked choices), probe (menu key) and observed (number).'
  const { symptom, menu } = selectProbe('neutral')
  switch (arm) {
    case 'plain': return { symptom, menu, choices, notes: [hypothesis, observation, openQuestion] }
    case 'structured': return { symptom, menu, choices, notes: { hypothesis, observation, openQuestion } }
    default: throw new RangeError('Unknown H2 arm')
  }
}
