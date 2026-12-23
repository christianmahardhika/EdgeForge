export function queueH5(mode, size, rotation = 0) {
  if (!['isolated','interleaved','dependent'].includes(mode) || ![5,20].includes(size) || ![0,1].includes(rotation)) {
    throw new RangeError('Unsupported H5 workload')
  }
  const tasks = Array.from({length:size}, (_, i) => {
    const id = `stock-${i+1}`
    const after = mode === 'dependent' && i % 2 ? `stock-${i}` : null
    const stream = mode === 'isolated' ? id : ['north','south'][i % 2]
    const n = 3 + (i * 7) % 11
    const movements = i % 2 ? [n,-2,4,-1] : [-10,n,-2,5]
    return {id,stream,after,opening:after ? null : 6+i%9,movements}
  })
  // Keep pairs intact. The odd singleton stays in the middle in both orders.
  const half = Math.floor(size/2)
  const left = tasks.slice(0,half), right = tasks.slice(half,2*half)
  const middle = tasks.slice(2*half)
  // With an odd interleave, reverse the second block to alternate streams across the middle.
  if (middle.length && mode === 'interleaved') (rotation ? left : right).reverse()
  return {
    mode,size,rotation,
    instructions:'Submit a JSON object mapping task IDs to closing stock integers. Start from opening stock or the closing stock of after. Apply movements in order, flooring stock at zero after each movement.',
    // Isolated streams get fresh workspaces; the harness merges their snapshots.
    workspace:mode === 'isolated' ? 'per-task' : 'shared',
    tasks:rotation ? [...right,...middle,...left] : [...left,...middle,...right]
  }
}
