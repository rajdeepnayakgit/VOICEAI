/* Reproducible controller-only benchmark. A mocked pending SSE stream, mock
   speech queue and synthetic energy samples exercise real local cancellation
   code. NO microphone, real audio output/network, hosted model or acoustic
   silence measurement. Never interpret this as the user's barge-in SLA. */
import {performance} from 'node:perf_hooks';
import {writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {RealtimeSession,VoiceActivity,percentile} from './realtime-core.mjs';
const encode=new TextEncoder(),trials=100,dispatch=[],outer=[],detection=[];let successes=0;
for(let i=0;i<trials;i++){
  let receive,signal,cancels=0,speechQueued=0,readyResolve;
  const ready=new Promise(resolve=>{readyResolve=resolve;});
  const stream=new ReadableStream({start(c){receive=c;}});
  const session=new RealtimeSession({
    clock:()=>performance.now(),fetcher:async(_url,opts)=>{signal=opts.signal;return new Response(stream,{headers:{'Content-Type':'text/event-stream'}});},
    speak:()=>{speechQueued++;return true;},cancelSpeech:()=>{cancels++;},
    onChange:c=>{if(c.active?.row.text==='Mock response. ')readyResolve();}
  });
  const pending=session.send('Fictional cancellation benchmark '+i,{language:'en',consent:true,tts:true});
  receive.enqueue(encode.encode('event: delta\ndata: {"text":"Mock response. "}\n\n'));
  await ready;
  const detector=new VoiceActivity({threshold:.035,holdMs:120,cooldownMs:350});
  let detectedAt=null;
  for(let t=0;t<=320;t+=16){if(detector.observe(.08,t,true)){detectedAt=t;break;}}
  assert.ok(detectedAt!==null);
  const begin=performance.now();
  const measured=session.interrupt('synthetic VAD');
  outer.push(performance.now()-begin);dispatch.push(measured);detection.push(detectedAt);
  assert.equal(await pending,false);assert.equal(signal.aborted,true);assert.equal(cancels,1);assert.equal(speechQueued,1);
  assert.equal(session.metrics.length,1);assert.equal(session.metrics[0].result,'interrupted');
  assert.equal(session.transcript[1].text,'Mock response. ');
  successes++;
}
const summary=(a)=>({p50_ms:percentile(a,.5),p95_ms:percentile(a,.95),max_ms:Math.max(...a)});
const result={provenance:'Actual Node performance.now() elapsed times around local abort and mock speech cancellation dispatch; 100 deterministic synthetic VAD energy trials with mocked SSE/synthesis. Not physical detection, speech cutoff, or provider cancellation acknowledgment.',trials,successful:successes,dispatch:summary(dispatch),outer_dispatch:summary(outer),simulated_detection:summary(detection),sample_interval_ms:16,threshold_rms:.035,synthetic_rms:.08,hold_ms:120};
console.log(JSON.stringify(result,null,2));
if(process.argv.includes('--write'))writeFileSync(new URL('./controller-results.json',import.meta.url),JSON.stringify(result,null,2)+'\n');
