import {drivers} from './campaign-drivers.mjs'

const definitions = Object.freeze({
  H1:{module:'./fixtures/H1.runner.mjs',export:'createH1Runner',schema:['caseId','arm','status']},
  H2:{module:'./fixtures/H2.runner.mjs',export:'createH2Runner',schema:['caseId','arm','status']},
  H3:{module:'./fixtures/H3.runner.mjs',export:'createH3Runner',schema:['caseId','status']},
  H4:{module:'./fixtures/H4.runner.mjs',export:'createH4Runner',schema:['caseId','policy','status']},
  H5:{module:'./fixtures/H5.runner.mjs',export:'createH5Runner',schema:['caseId','status']},
  H6:{module:'./fixtures/S11.runner.mjs',export:'createS11Runner',schema:['caseId','arm','status']},
  H7:{module:'./s11-loopback.mjs',export:'createH7Runner',schema:['caseId','policy','probe','status']},
  H8:{module:'./fixtures/H8.runner.mjs',export:'createH8Runner',schema:['caseId','policy','status']},
  H9:{module:'./fixtures/H9.runner.mjs',export:'createH9Runner',schema:['caseId','status']},
  H10:{module:'./fixtures/H10.runner.mjs',export:'createH10Runner',schema:['caseId','status']}
})
export function driverDefinitions(){return definitions}
export async function validateDriverRegistry(){
  const errors=[]
  for(const h of Object.keys(drivers)){
    const definition=definitions[h]
    if(!definition){errors.push(`${h}:missing-definition`);continue}
    try {const module=await import(definition.module);if(typeof module[definition.export]!=='function')errors.push(`${h}:missing-export`)} catch {errors.push(`${h}:missing-module`)}
    if(!Array.isArray(definition.schema)||!definition.schema.length)errors.push(`${h}:missing-schema`)
  }
  return {valid:errors.length===0,errors,drivers:definitions}
}
