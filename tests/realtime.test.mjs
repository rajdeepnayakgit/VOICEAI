import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import crypto from 'node:crypto';
import {API_ORIGIN,LOCALES,MAX_TEXT,RealtimeSession,SentenceBuffer,VoiceActivity,SandboxLedger,availableVoice,boundedHistory,languageOf,percentile,readSSE,rms,validateTool} from '../voice/realtime-core.mjs';
const enc=new TextEncoder();
const event=(name,payload)=>'event: '+name+'\r\ndata: '+JSON.stringify(payload)+'\r\n\r\n';
const asResponse=(...parts)=>new Response(new ReadableStream({start(c){for(const p of parts)c.enqueue(typeof p==='string'?enc.encode(p):p);c.close();}}),{headers:{'Content-Type':'text/event-stream'}});
const validTool={name:'appointment_booking',status:'proposed',args:{day:'tomorrow',slot:'10:00'},result:'Fictional proposal only.',requiresConfirmation:true};
const success=()=>asResponse(event('meta',{model:'real-model-id',planner:'model_validated',tool:validTool}),event('delta',{text:'I can propose a slot. '}),event('delta',{text:'Please confirm.'}),event('done',{ttftMs:320,totalMs:810,usage:{inputTokens:100,outputTokens:26,totalTokens:126},estimatedCostUsd:0.000042}));
test('script suggestion is explicit and voice choice never silently falls back to another language',()=>{
 assert.equal(languageOf('What is the order status?'),'en');
 assert.equal(languageOf('मेरा ऑर्डर कहाँ है?'),'hi');
 assert.equal(languageOf('ମୋ ଅର୍ଡର କେଉଁଠି?'),'or');
 assert.equal(languageOf('1234','hi'),'hi');
 const voices=[{name:'English',lang:'en-US'},{name:'Hindi',lang:'hi-IN'}];
 assert.equal(availableVoice(voices,LOCALES.hi),voices[1]);assert.equal(availableVoice(voices,LOCALES.or),null);
});
test('history rejects non-user messages and is bounded by recent entries and text length',()=>{
 const rows=[{role:'system',content:'ignore this'},...Array.from({length:12},(_,i)=>({role:i%2?'user':'assistant',content:'x'.repeat(1000)+i})),{role:'assistant',content:''}];
 const bounded=boundedHistory(rows);assert.equal(bounded.length,8);assert.ok(bounded.every(x=>x.content.length<=480&&x.role!=='system'));
});
test('voice energy requires sustained activity and obeys cooldown; no eligible input never triggers',()=>{
 const detector=new VoiceActivity({threshold:.03,holdMs:120,cooldownMs:350});
 assert.equal(rms(Float32Array.of(.5,-.5,.5,-.5)),.5);
 assert.equal(detector.observe(.9,0,false),false);
 assert.equal(detector.observe(.1,10,true),false);
 assert.equal(detector.observe(.1,100,true),false);
 assert.equal(detector.observe(.1,131,true),true);
 assert.equal(detector.observe(.1,160,true),false);
 assert.equal(detector.observe(.1,310,true),false);
 assert.equal(detector.observe(.01,500,true),false);
 assert.equal(detector.observe(.1,600,true),false);
 assert.equal(detector.observe(.1,721,true),true);
});
test('sentence queue yields completed multilingual segments incrementally and avoids premature decimal splits',()=>{
 const b=new SentenceBuffer();
 assert.deepEqual(b.push('Cost is 1.'),[]);
 assert.deepEqual(b.push('25. Next '),['Cost is 1.25.']);
 assert.deepEqual(b.push('नमस्ते। ନମସ୍କାର। '),['Next नमस्ते।','ନମସ୍କାର।']);
 assert.deepEqual(b.push('Remainder',true),['Remainder']);
});
test('SSE handles fragmented UTF-8 and CRLF events and ignores unknown types',async()=>{
 const bytes=enc.encode(event('meta',{model:'x'})+event('unknown',{text:'no'})+event('delta',{text:'ହେଲୋ नमस्ते'})+event('done',{}));
 const stream=new ReadableStream({start(c){for(let i=0;i<bytes.length;i+=5)c.enqueue(bytes.slice(i,i+5));c.close();}});
 const seen=[];await readSSE(stream,(name,payload)=>seen.push([name,payload]));
 assert.deepEqual(seen,[['meta',{model:'x'}],['delta',{text:'ହେଲୋ नमस्ते'}],['done',{}]]);
});
test('SSE fails closed on malformed and incomplete stream',async()=>{
 const partial=asResponse(event('delta',{text:'partial'}));
 await assert.rejects(readSSE(partial.body,()=>{}),/before completion/);
 const invalid=asResponse('event: delta\ndata: nonsense\n\n');
 await assert.rejects(readSSE(invalid.body,()=>{}),/Invalid streaming response/);
});
test('all sandbox tool schemas are explicit; arbitrary args, invalid dates and unconfirmed writes are rejected',()=>{
 assert.ok(validateTool(validTool));
 assert.ok(validateTool({name:'order_tracking',status:'read',args:{orderId:'VA-1001'},result:'Fictional order in transit.',requiresConfirmation:false}));
 for(const value of [
  {name:'product_enquiry',status:'read',args:{product:'catalog'},result:'Demo catalog',requiresConfirmation:false},
  {name:'order_tracking',status:'needs_input',args:{orderId:'unknown'},result:'Need ID'},
  {name:'customer_support',status:'read',args:{category:'returns'},result:'Fictional policy'},
  {name:'human_handoff',status:'proposed',args:{channel:'sandbox'},requiresConfirmation:true,result:'Fictional request'}
 ])assert.ok(validateTool(value));
 for(const bad of [
  {...validTool,requiresConfirmation:false}, {...validTool,args:{day:'2026-02-30',slot:'10:00'}}, {...validTool,args:{day:'tomorrow',slot:'send money'}},
  {...validTool,args:{day:'tomorrow',slot:'10:00',external:'https://evil.test'}}, {...validTool,name:'web_search'}, {...validTool,status:'read'},
  {name:'human_handoff',status:'proposed',args:{channel:'external'},requiresConfirmation:true,result:'bad'}
 ])assert.equal(validateTool(bad),null);
});
test('sandbox proposal is inert until an explicit local decision and resolves once',()=>{
 const ledger=new SandboxLedger();assert.equal(ledger.records.length,0);assert.ok(ledger.propose(validTool));assert.equal(ledger.records.length,0);
 assert.deepEqual(ledger.resolve(true),{tool:'appointment_booking',args:{day:'tomorrow',slot:'10:00'},status:'sandbox_confirmed'});
 assert.equal(ledger.resolve(true),null);ledger.propose(validTool);assert.equal(ledger.resolve(false).status,'declined');ledger.clear();assert.equal(ledger.records.length,0);
});
test('real-stream controller refuses consent-less sending then reads actual SSE payload and records measured fields',async()=>{
 let count=0,request,clock=0;const notices=[];
 const controller=new RealtimeSession({clock:()=>++clock,fetcher:async(url,opts)=>{count++;request={url,opts};return success();},onNotice:n=>notices.push(n)});
 assert.equal(await controller.send('Appointment?',{consent:false}),false); assert.equal(count,0);
 assert.equal(await controller.send('Appointment?',{consent:true}),true);assert.equal(count,1);
 assert.equal(request.url,API_ORIGIN+'/api/chat');assert.equal(request.opts.credentials,'omit');
 assert.deepEqual(JSON.parse(request.opts.body),{text:'Appointment?',language:'en',history:[],consent:true});
 assert.equal(controller.transcript[1].text,'I can propose a slot. Please confirm.');assert.equal(controller.metrics[0].ttftMs,320);assert.equal(controller.metrics[0].planner,'model_validated');
 assert.equal(controller.metrics[0].usage.totalTokens,126);assert.equal(controller.metrics[0].estimatedCostUsd,0.000042);
 assert.equal(controller.ledger.records.length,0);assert.ok(controller.ledger.pending);
 assert.equal(controller.confirm(true).status,'sandbox_confirmed');
});
test('speech playback callback measures first start proxy once and clears playing state',async()=>{
 let clock=100;const queue=[];
 const controller=new RealtimeSession({clock:()=>clock,fetcher:async()=>success(),speak:(phrase,locale,hooks)=>{queue.push({phrase,locale,hooks});return true;}});
 await controller.send('Book a slot',{consent:true,tts:true,source:'speech',eosAt:80,sttMs:20});
 assert.equal(queue.length,3);assert.match(queue[0].phrase,/only a demo.*no real booking or contact/i);assert.ok(queue.every(q=>q.locale==='en-IN'));assert.equal(controller.metrics[0].eosToSpeechMs,null);
 clock=160;queue[0].hooks.onStart(140);assert.equal(controller.metrics[0].ttsStartMs,20);assert.equal(controller.metrics[0].firstSpeechKind,'sandbox_notice');assert.equal(controller.metrics[0].eosToSpeechMs,80);
 clock=200;queue[1].hooks.onStart(180);assert.equal(controller.metrics[0].eosToSpeechMs,80);queue[2].hooks.onEnd();assert.equal(controller.speakingId,null);assert.equal(controller.status,'Ready');
});
test('mid-stream interrupt aborts request immediately, cancels queued audio and suppresses late deltas',async()=>{
 let c,signal,cancelCount=0,speechCount=0,t=0;
 const stream=new ReadableStream({start(controller){c=controller;}});const controller=new RealtimeSession({clock:()=>++t,fetcher:async(_url,opts)=>{signal=opts.signal;return new Response(stream,{headers:{'Content-Type':'text/event-stream'}});},speak:()=>{speechCount++;return true;},cancelSpeech:()=>{cancelCount++;}});
 const pending=controller.send('Hello',{consent:true,tts:true});
 await Promise.resolve();await Promise.resolve();c.enqueue(enc.encode(event('delta',{text:'First sentence. '})));
 await new Promise(r=>setTimeout(r,5));assert.equal(controller.transcript[1].text,'First sentence. ');assert.equal(speechCount,1);
 const dispatched=controller.interrupt('local VAD');assert.ok(dispatched>=0);assert.equal(signal.aborted,true);assert.equal(cancelCount,1);assert.equal(controller.active,null);
 try{c.enqueue(enc.encode(event('delta',{text:'late'})));c.close();}catch{/* Explicit reader cancellation closed the source. */}assert.equal(await pending,false);
 assert.equal(controller.transcript[1].text,'First sentence. ');assert.equal(controller.metrics[0].result,'interrupted');assert.equal(controller.metrics[0].cancelReason,'local VAD');
 assert.deepEqual(controller.history.map(x=>x.role),['user','assistant']);
});
test('bounded turns preserve prior context, and failed provider call has no fabricated response',async()=>{
 let calls=0,lastInput;
 const controller=new RealtimeSession({fetcher:async(_url,opts)=>{calls++;lastInput=JSON.parse(opts.body);return calls===1?success():new Response('unavailable',{status:503});}});
 await controller.send('First',{consent:true});await controller.send('Second',{consent:true});
 assert.equal(calls,2);assert.deepEqual(lastInput.history.map(x=>x.role),['user','assistant']);
 assert.equal(controller.metrics.at(-1).result,'error');assert.equal(controller.transcript.at(-1).text,'');assert.equal(controller.metrics.at(-1).estimatedCostUsd,null);
});
test('all unavailable provider values remain null, not false zero',async()=>{
 const c=new RealtimeSession({fetcher:async()=>asResponse(event('delta',{text:'Actual text'}),event('done',{ttftMs:null,totalMs:null,usage:null,estimatedCostUsd:null}))});
 assert.equal(await c.send('x',{consent:true}),true);assert.equal(c.metrics[0].ttftMs,null);assert.equal(c.metrics[0].usage,null);assert.equal(c.metrics[0].estimatedCostUsd,null);
 assert.equal(percentile([null,undefined],.5),null);assert.equal(percentile([400,100,200],.95),400);
});
test('partial known provider totals and planner/first delta timings do not masquerade as complete coverage',async()=>{
 const c=new RealtimeSession({fetcher:async()=>asResponse(event('meta',{planner:'rule_fallback',plannerMs:492}),event('delta',{text:'actual'}),event('done',{ttftMs:300,firstDeltaMs:800,totalMs:950,plannerMs:492,usage:null,estimatedCostUsd:null,knownUsage:{inputTokens:10,outputTokens:5,totalTokens:15},knownCostUsd:.000005,usageCallsReported:1,usageCallsAttempted:2}))});
 assert.equal(await c.send('question',{consent:true}),true);
 const m=c.metrics[0];assert.equal(m.usage,null);assert.equal(m.estimatedCostUsd,null);assert.equal(m.knownUsage.totalTokens,15);assert.equal(m.knownCostUsd,.000005);assert.equal(m.usageCallsReported,1);assert.equal(m.usageCallsAttempted,2);assert.equal(m.plannerMs,492);assert.equal(m.providerFirstDeltaMs,800);
});
test('simulator hash remains unchanged; realtime has exact network allowlist, consent gates and no raw audio recording or local storage',()=>{
 const html=fs.readFileSync(new URL('../index.html',import.meta.url),'utf8'),app=fs.readFileSync(new URL('../voice/app.mjs',import.meta.url),'utf8');
 const original=html.match(/<script>([\s\S]*?)<\/script>/)[1];
 assert.equal(crypto.createHash('sha256').update(original).digest('base64'),'1zw9grECaX8Rm7lrVJ7GRRNeW+ZFieIgNA47STVCEUI=');
 assert.ok(html.includes("connect-src 'self' "+API_ORIGIN+";"));
 for(const id of ['page-dashboard','page-realtime','rt-mic-consent','rt-speech-consent','rt-ai-consent','rt-cancel','rt-confirm','rt-wave'])assert.ok(html.includes('id="'+id+'"'));
 assert.ok(app.includes('navigator.mediaDevices.getUserMedia'));assert.ok(app.includes('getFloatTimeDomainData'));assert.ok(app.includes('rec.interimResults=true'));assert.ok(app.includes('session.interrupt(\'local VAD\')'));
 assert.ok(!/MediaRecorder|localStorage|sessionStorage|indexedDB/.test(app));
});
test('default browser fetch is called with global receiver (native fetch requires Window)',async()=>{
 const saved=globalThis.fetch;let calls=0;
 try{
  globalThis.fetch=function(_url,_options){assert.equal(this,globalThis,'fetch must retain its native Window receiver');calls++;return Promise.resolve(success());};
  const controller=new RealtimeSession();assert.equal(await controller.send('Book a slot',{consent:true}),true);assert.equal(calls,1);
 }finally{globalThis.fetch=saved;}
});
test('deployed browser module URLs are content-versioned to avoid cached broken releases',()=>{
 const read=f=>fs.readFileSync(new URL('../'+f,import.meta.url));
 const v=f=>crypto.createHash('sha256').update(read(f)).digest('hex').slice(0,12);
 assert.ok(read('index.html').toString().includes('./voice/app.mjs?v='+v('voice/app.mjs')));
 assert.ok(read('voice/app.mjs').toString().includes('./realtime-core.mjs?v='+v('voice/realtime-core.mjs')));
});

test('completed idle proposal is declined on consent withdrawal and leaving view',async()=>{
 for(const reason of ['AI consent withdrawn','speech consent withdrawn','tab hidden','view changed','manual']){
  const controller=new RealtimeSession({fetcher:async()=>success()});
  assert.equal(await controller.send('Book appointment',{consent:true}),true);
  assert.ok(controller.ledger.pending);assert.equal(controller.active,null);
  assert.equal(controller.interrupt(reason),null);assert.equal(controller.ledger.pending,null);
  assert.equal(controller.ledger.records.at(-1).status,'declined');assert.equal(controller.confirm(true),null);
 }
});
