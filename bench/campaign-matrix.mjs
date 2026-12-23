import {createHash} from 'node:crypto'
export const HYPOTHESES=Object.freeze({H1:{cases:['S2'],arms:['native','notes','last-k','evidence']},H2:{cases:['S11-a','S11-b'],arms:['plain','structured']},H3:{cases:['S12'],arms:['evidence','revision']},H4:{cases:['S11-a','S11-b'],arms:['generic','targeted']},H5:{cases:['H5-5','H5-20'],arms:['native','continuity']},H6:{cases:['S11-a','S11-b','S11-c'],arms:['raw','divergence']},H7:{cases:['S11-a','S11-b'],arms:['neutral','distinguish-causes']},H8:{cases:['S11'],arms:['silence','always','triggered']},H9:{cases:['S12'],arms:['full','targeted']},H10:{cases:['heldout'],arms:['native','challenger']}})

export function buildResearchMatrix({model, replicates=1, budget={tokens:2048, ms:120000}}={}) {
  if (typeof model !== 'string' || !model.trim() || ![replicates,budget?.tokens,budget?.ms].every(n=>Number.isSafeInteger(n) && n>0)) {
    throw new TypeError('invalid matrix')
  }
  const cells=[]
  for (const [h,spec] of Object.entries(HYPOTHESES)) {
    for (const caseId of spec.cases) for (const arm of spec.arms) {
      for (let replicate=0; replicate<replicates; replicate++) cells.push({h,caseId,arm,replicate})
    }
  }
  const matrix={version:'h1-h10-reviewed-v2',model,replicates,budget,cells}
  return {...matrix,digest:createHash('sha256').update(JSON.stringify(matrix)).digest('hex')}
}

export function validateResearchMatrix(matrix) {
  if (!Array.isArray(matrix?.cells) || !matrix.cells.length) throw new TypeError('empty matrix')
  const key = ({h,caseId,arm,replicate}) => JSON.stringify([h,caseId,arm,replicate])
  const keys = new Set(matrix.cells.map(key))
  if (keys.size !== matrix.cells.length) throw new Error('duplicate cell')
  if (!Number.isSafeInteger(matrix.replicates) || matrix.replicates > keys.size) throw new Error('missing replicate count')
  const expected = buildResearchMatrix(matrix)
  for (const cell of expected.cells) {
    if (!keys.has(key(cell))) throw new Error(`missing arm ${key(cell)}`)
  }
  const {version,model,replicates,budget,cells} = matrix
  const actual = createHash('sha256').update(JSON.stringify({version,model,replicates,budget,cells})).digest('hex')
  if (expected.digest !== matrix.digest || actual !== expected.digest) throw new Error('matrix digest mismatch')
  return true
}
