// Pure revision-check scorer. Inputs are recorder facts, not submissions to execute.
export function scoreH3({checks = [], required = []} = {}) {
  const rows = Array.isArray(checks) ? checks : []
  let stale = 0, unnecessary = 0, regressions = 0
  for (const row of rows) {
    const changed = row?.changed === true || row?.dependencyChanged === true || row?.ownership === 'unknown'
    if (changed && row?.rechecked !== true && row?.pass === true) stale++
    if (!changed && row?.rechecked === true) unnecessary++
    if (row?.regression === true || row?.finalPass === false || (changed && row?.pass === false)) regressions++
  }
  return {checks: rows.length, required: Array.isArray(required) ? required.length : 0, stale, unnecessary, regressions, pass: rows.length > 0 && Array.isArray(required) && rows.length >= required.length &&
    rows.every(row => row?.pass === true && typeof row.rechecked === 'boolean') && stale === 0 && regressions === 0}
}
export function compareH3(a, b) { return {staleDelta: a.stale - b.stale, unnecessaryDelta: a.unnecessary - b.unnecessary, regressionDelta: a.regressions - b.regressions} }
