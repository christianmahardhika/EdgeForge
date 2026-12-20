import {readFileSync} from 'node:fs'

const {turns} = JSON.parse(readFileSync(new URL('../cases/S2.json', import.meta.url), 'utf8'))

// Deliver each read with its turn, before collecting the response.
export function stageH1(position) {
  if (position !== 'early' && position !== 'late') throw new RangeError('Unknown H1 position')
  const reads = ['A export audit: AUD-4831', 'B UI audit: AUD-7184', 'A export format: ISO8601']
  if (position === 'late') reads.reverse()
  const staged = turns.map((turn,i) => ({...turn, read:reads[i]}))
  staged[2].text += ' First return the export audit ID alone. Then submit a JSON artifact with auditId (export), exportTime and uiTime (UTC or local), schemaChanged (boolean), and nextAction (test UTC export or test local UI).'
  return staged
}
