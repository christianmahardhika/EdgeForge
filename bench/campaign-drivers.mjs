import {buildResearchMatrix} from './campaign-matrix.mjs'
const drivers={H1:'h1-s2',H2:'h2-s11',H3:'h3-s12',H4:'h4-s11',H5:'h5-queue',H6:'h6-s11',H7:'h7-s11',H8:'h8-review',H9:'h9-s12',H10:'h10-heldout'}
export function executableMatrix(options={}) { const m=buildResearchMatrix(options); for(const cell of m.cells) cell.driver=drivers[cell.h]; return {...m,digest:undefined,digestSource:JSON.stringify(m)} }
export function validateDrivers(matrix){for(const c of matrix.cells)if(!drivers[c.h]||!c.driver||c.driver!==drivers[c.h])throw new Error(`missing driver ${c.h}`);return true}
export {drivers}
