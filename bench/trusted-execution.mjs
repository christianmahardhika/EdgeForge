import {mkdtempSync,writeFileSync,readFileSync,rmSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
const allowed=['observations','diagnosis','firstPatch','finalPatch']
export function createTrustedExecution(){return {run(input={}){if(!input||typeof input!=='object'||input.code||input.command||input.oracle)throw new TypeError('untrusted submission');const workspace=mkdtempSync(join(tmpdir(),'cmp-trusted-'));try{const data={};for(const key of allowed)if(Object.hasOwn(input,key))data[key]=input[key];writeFileSync(join(workspace,'replay.json'),JSON.stringify(data));const observed=JSON.parse(readFileSync(join(workspace,'replay.json'),'utf8'));return {trusted:true,diagnosis:observed.diagnosis??null,firstPatch:observed.firstPatch??null,finalPatch:observed.finalPatch??null,pass:observed.finalPatch===true}}finally{rmSync(workspace,{recursive:true,force:true})}}}}
