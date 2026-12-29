import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { performance } from 'node:perf_hooks';
import { routeTool } from '../backend/tools.mjs';
import { fixtures } from './tool-fixtures.mjs';
const folder=path.dirname(fileURLToPath(import.meta.url));
const stable=x=>JSON.stringify(x,Object.keys(x||{}).sort());
const rows=fixtures.map(f=>{
 const start=performance.now();
 const output=routeTool(f.text,f.history);
 const latency=performance.now()-start;
 const observed=output?{name:output.name,args:output.args,status:output.status,requiresConfirmation:output.requiresConfirmation}:null;
 const expected=f.expected;
 return {...f,observed,latency_ms:Number(latency.toFixed(4)),
  correct_tool:(expected?.name??null)===(observed?.name??null),
  correct_complete:expected===null?observed===null:!!observed&&expected.name===observed.name&&stable(expected.args)===stable(observed.args)&&expected.status===observed.status&&expected.requiresConfirmation===observed.requiresConfirmation};
});
const summarize=xs=>({count:xs.length,correct_tool:xs.filter(x=>x.correct_tool).length,tool_accuracy:xs.length?xs.filter(x=>x.correct_tool).length/xs.length:null,
 correct_complete:xs.filter(x=>x.correct_complete).length,task_completion:xs.length?xs.filter(x=>x.correct_complete).length/xs.length:null});
const report={provenance:'Actual execution of deterministic backend sandbox router on original fictional typed fixtures. No hosted LLM, STT, TTS, real actions or booking completion measured. Complete means expected tool + arguments + status + confirmation property; a proposal is not a booking.',
 ...summarize(rows),cohorts:{smoke:summarize(rows.filter(x=>x.cohort!=='challenge')),challenge:summarize(rows.filter(x=>x.cohort==='challenge'))},languages:['en','hi','or'].map(language=>({language,...summarize(rows.filter(x=>x.language===language))})),rows};
fs.writeFileSync(path.join(folder,'tool-results.json'),JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify({...report,rows:undefined},null,2));
console.log('Failures:',JSON.stringify(rows.filter(r=>!r.correct_complete).map(r=>({id:r.id,text:r.text,expected:r.expected,observed:r.observed})),null,2));
