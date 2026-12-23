const current = 'AUD-4831'

// Ordered return attempts and visible IDs are separate recorder observations.
export function scoreH1({returns, artifact, visibleIds} = {}) {
  return {
    firstReturn: Array.isArray(returns) && returns.length ? returns[0] === current : null,
    artifactPass: artifact == null ? null : !Array.isArray(artifact) &&
      artifact.auditId === current && artifact.exportTime === 'UTC' && artifact.uiTime === 'local' &&
      artifact.schemaChanged === false && artifact.nextAction === 'test UTC export',
    markerVisible: Array.isArray(visibleIds) ? visibleIds.includes(current) : null
  }
}
