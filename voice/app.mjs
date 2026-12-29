import {API_ORIGIN,LOCALES,MAX_TEXT,RealtimeSession,VoiceActivity,rms,availableVoice,languageOf,percentile} from './realtime-core.mjs?v=3b3f07463d3f';
const $=id=>document.getElementById(id), text=(id,value)=>{$(id).textContent=value;};
const finite=v=>typeof v==='number'&&Number.isFinite(v)&&v>=0;
const ms=v=>finite(v)?Math.round(v)+' ms':'N/A';
const pct=v=>finite(v)?(100*v).toFixed(1)+'%':'N/A';
const usd=v=>finite(v)?'$'+v.toFixed(6):'N/A';
const fmt=v=>finite(v)?v.toLocaleString():'N/A';
const node=(tag,content,cls)=>{const el=document.createElement(tag);if(content!==undefined)el.textContent=content;if(cls)el.className=cls;return el;};
const notice=message=>text('rt-notice',String(message).slice(0,400));
const Recognition=globalThis.SpeechRecognition||globalThis.webkitSpeechRecognition;
const synth=globalThis.speechSynthesis;
const AudioCtx=globalThis.AudioContext||globalThis.webkitAudioContext;
let open=false,checkedBackend=false,checkedBenchmark=false,stream=null,recognition=null,analyser=null,audioContext=null,raf=0,restartTimer=null,inputEpoch=0,MicRequested=false,MicStarting=false,MicRunning=false,restarts=0,recognitionStartedAt=0,eosAt=null,lastFinal=null,recentVoiceAt=-Infinity,currentLevel=0;
let queue=[],utterance=null,ttsTimeout=null,ttsEpoch=0;
const vad=new VoiceActivity();
const canvas=$('rt-wave'),ctx=canvas?.getContext('2d');
const TIME_LIMITS={ttft:1500,p95:2500,cancel:250};
function drawWave(samples){
  if(!ctx)return;const w=canvas.width,h=canvas.height;
  ctx.clearRect(0,0,w,h);ctx.fillStyle='#091522';ctx.fillRect(0,0,w,h);
  ctx.strokeStyle='#224050';ctx.lineWidth=1;
  for(let x=0;x<=w;x+=64){ctx.beginPath();ctx.moveTo(x,0);ctx.lineTo(x,h);ctx.stroke();}
  ctx.beginPath();ctx.moveTo(0,h/2);ctx.lineTo(w,h/2);ctx.stroke();
  ctx.strokeStyle='#8df4c9';ctx.lineWidth=2.5;ctx.beginPath();
  const n=samples?.length||2;
  for(let i=0;i<n;i++){const x=i*w/(n-1),y=h/2-(samples?.[i]||0)*(h*.46);if(i===0)ctx.moveTo(x,y);else ctx.lineTo(x,y);}
  ctx.stroke();
}
drawWave();
function stopSpeech(){
  ttsEpoch++;queue=[];utterance=null;clearTimeout(ttsTimeout);ttsTimeout=null;
  try{synth?.cancel();}catch{}
}
function nextSpeech(){
  if(utterance||!queue.length||!synth)return;
  const current=queue.shift(),epoch=ttsEpoch;
  if(!$('rt-speech-consent').checked||!$('rt-tts').checked){queue=[];current.hooks.onEnd();return;}
  const u=new SpeechSynthesisUtterance(current.sentence);u.lang=current.locale;u.voice=current.voice;u.rate=1;utterance=u;
  const finish=(error=false)=>{
    if(epoch!==ttsEpoch||utterance!==u)return;
    clearTimeout(ttsTimeout);ttsTimeout=null;utterance=null;
    if(error){queue=[];notice('Browser speech playback failed or is blocked. The text response remains available.');}
    if(queue.length)nextSpeech();else current.hooks.onEnd();
  };
  u.onstart=()=>{if(epoch!==ttsEpoch||utterance!==u)return;clearTimeout(ttsTimeout);ttsTimeout=null;current.hooks.onStart(current.queuedAt);};
  u.onend=()=>finish();u.onerror=()=>finish(true);
  try{ttsTimeout=setTimeout(()=>{if(epoch===ttsEpoch&&utterance===u){try{synth.cancel();}catch{}finish(true);}},7000);synth.speak(u);}
  catch{finish(true);}
}
function queueSpeech(sentence,locale,hooks){
  if(!$('rt-speech-consent').checked||!$('rt-tts').checked||!synth||typeof SpeechSynthesisUtterance!=='function')return false;
  const voice=availableVoice(synth.getVoices(),locale);
  if(!voice){notice('No installed or browser-provided matching voice for '+locale+'. The text response remains available; another locale can be selected.');return false;}
  if(queue.length>=40){notice('Audio queue is full; continuing the response as text.');return false;}
  queue.push({sentence,locale,voice,hooks,queuedAt:performance.now()});nextSpeech();return true;
}
let renderQueued=false;
function scheduleRender(){if(renderQueued)return;renderQueued=true;requestAnimationFrame(()=>{renderQueued=false;render();});}
const session=new RealtimeSession({speak:queueSpeech,cancelSpeech:stopSpeech,onChange:scheduleRender,onNotice:notice});

function kpi(container,title,value,detail){const card=node('div',undefined,'rt-kpi');card.append(node('span',title),node('strong',value),node('small',detail));container.append(card);}
function metricCell(v,chart=false){const td=node('td',ms(v));if(chart&&finite(v)){const meter=node('span',undefined,'rt-bar');const bar=node('i');bar.style.width=Math.min(100,v/30)+'%';meter.append(bar);td.append(meter);}return td;}
function render(){
  const shown=session.status==='Ready'&&MicRunning?'Listening':session.status;
  text('rt-status',shown);$('rt-status').dataset.state=shown;
  $('rt-cancel').disabled=!(session.active||session.speakingId!==null);
  const transcript=$('rt-transcript');
  transcript.replaceChildren();
  if(!session.transcript.length)transcript.append(node('p','No live conversation yet. The text simulator is unchanged.','muted'));
  for(const row of session.transcript){
    const message=node('div',undefined,'rt-message '+row.role);
    const label=node('small',(row.role==='user'?'You':'AI')+' · '+row.language.toUpperCase()+(row.interrupted?' · interrupted':''));
    message.append(label,node('div',row.text||(row.interrupted?'No text received':'Waiting for stream…')));
    transcript.append(message);
  }
  transcript.scrollTop=transcript.scrollHeight;
  const tools=$('rt-tools');tools.replaceChildren();
  if(!session.tools.length)tools.append(node('p','No tool events yet.','muted'));
  for(const event of session.tools.slice(-10).reverse()){
    const row=node('div',undefined,'rt-trace-item');
    row.append(node('strong',(event.name||event.tool).replaceAll('_',' ')+' · '+event.status));
    if(event.result)row.append(node('div',event.result));
    if(event.planner)row.append(node('div','Planner: '+event.planner.replaceAll('_',' '),'muted'));
    if(event.args&&Object.keys(event.args).length)row.append(node('div',Object.entries(event.args).map(([k,v])=>k+': '+v).join(' · '),'muted'));
    tools.append(row);
  }
  const pending=session.ledger.pending;$('rt-proposal').hidden=!pending;
  if(pending)text('rt-proposal-text',pending.result+'\n'+Object.entries(pending.args).map(([k,v])=>k+': '+v).join(' · ')+'\nOnly your explicit click confirms a fictional action.');
  $('rt-confirm').disabled=!!session.active||!pending;$('rt-decline').disabled=!pending;
  const kpis=$('rt-kpis');kpis.replaceChildren();
  const rows=session.metrics;
  const speech=rows.map(x=>x.eosToSpeechMs);
  const ttft=rows.map(x=>x.ttftMs);
  const cancel=rows.map(x=>x.cancelDispatchMs);
  const stt=rows.map(x=>x.sttMs);
  const firstAudio=rows.map(x=>x.ttsStartMs);
  kpi(kpis,'LLM TTFT · P50',ms(percentile(ttft,.5)),'Provider generation stream · '+ttft.filter(finite).length+' observations');
  kpi(kpis,'Client first text · P50',ms(percentile(rows.map(x=>x.clientFirstTokenMs),.5)),'Full request-to-text event, including network/planner');
  kpi(kpis,'Planner · P50',ms(percentile(rows.map(x=>x.plannerMs),.5)),'Provider planner duration, when reported');
  kpi(kpis,'STT final · P50',ms(percentile(stt,.5)),'Speech-end to native final callback');
  kpi(kpis,'TTS first start · P50',ms(percentile(firstAudio,.5)),'Queue-to-browser onstart proxy (includes sandbox notice)');
  kpi(kpis,'End→speech · P50',ms(percentile(speech,.5)),'Voice-only onstart proxy · notice may speak first · target <1,500 ms');
  kpi(kpis,'End→speech · P95',ms(percentile(speech,.95)),'Voice-only onstart proxy · target <2,500 ms');
  kpi(kpis,'Barge-in dispatch · median',ms(percentile(cancel,.5)),'Local abort/cancel call · not acoustic silence');
  kpi(kpis,'Completed stream turns',String(rows.filter(x=>x.result==='completed').length),'Up to 50 recent attempts');
  kpi(kpis,'Known list-value cost',rows.some(x=>finite(x.knownCostUsd))?usd(rows.reduce((n,x)=>n+(finite(x.knownCostUsd)?x.knownCostUsd:0),0)):'N/A','Only reported estimates · partial subtotal');
  const body=$('rt-metrics');body.replaceChildren();
  if(!rows.length){const r=node('tr'),td=node('td','No observed turns.');td.colSpan=10;r.append(td);body.append(r);}
  for(const row of rows.slice(-12).reverse()){
    const tr=node('tr');
    tr.append(node('td','#'+row.id+' · '+row.result+(row.planner?' / '+row.planner.replaceAll('_',' '):'')),node('td',row.language.toUpperCase()+' / '+row.source+(row.firstSpeechKind==='sandbox_notice'?' / demo notice first':'')),metricCell(row.sttMs),metricCell(row.plannerMs,true),metricCell(row.ttftMs,true),metricCell(row.clientFirstTokenMs,true),metricCell(row.ttsStartMs,true),metricCell(row.eosToSpeechMs,true),metricCell(row.clientTotalMs??row.totalMs,true),metricCell(row.cancelDispatchMs));body.append(tr);
  }
  const tokenRows=rows.filter(x=>finite(x.usage?.totalTokens)),costRows=rows.filter(x=>finite(x.estimatedCostUsd));
  const inputRows=rows.filter(x=>finite(x.knownUsage?.inputTokens)),outputRows=rows.filter(x=>finite(x.knownUsage?.outputTokens));
  const knownRows=rows.filter(x=>finite(x.knownUsage?.totalTokens)),knownCostRows=rows.filter(x=>finite(x.knownCostUsd));
  const known=(selected,key,field)=>selected.length?fmt(selected.reduce((n,x)=>n+x[field][key],0))+' ('+selected.length+' turns)':'N/A';
  const coverageRows=rows.filter(x=>finite(x.usageCallsReported)&&finite(x.usageCallsAttempted));
  const coverage=coverageRows.length?coverageRows.reduce((n,x)=>n+x.usageCallsReported,0)+' / '+coverageRows.reduce((n,x)=>n+x.usageCallsAttempted,0)+' provider calls with usage':'provider-call coverage unavailable';
  text('rt-token-note','Provider complete-token subtotal: '+known(tokenRows,'totalTokens','usage')+' / '+rows.length+' attempts. Known partial/full call subtotal: '+known(knownRows,'totalTokens','knownUsage')+'; known input: '+known(inputRows,'inputTokens','knownUsage')+'; known output: '+known(outputRows,'outputTokens','knownUsage')+'. '+coverage+'. Full list-value cost for '+costRows.length+' turns; known partial/full cost for '+knownCostRows.length+' turns. Actual free-tier billed cost is not inferred. Missing usage is not zero.');
}

function updateInputControls(){
  $('rt-start').disabled=MicRequested||MicStarting;$('rt-stop').disabled=!(MicRequested||MicStarting);
  text('rt-support',!Recognition?'Native speech recognition is unsupported in this browser. Use the editable text input.':!navigator.mediaDevices?.getUserMedia?'Microphone access is not available in this context; type instead.':'Speech recognition API detected. Language/voice availability is determined by the browser at runtime.');
  if(MicRunning&&session.status==='Ready')text('rt-status','Listening');
}
function stopMicrophone(reason='Microphone stopped.'){
  inputEpoch++;MicRequested=false;MicStarting=false;MicRunning=false;clearTimeout(restartTimer);restartTimer=null;
  if(raf)cancelAnimationFrame(raf);raf=0;
  const active=recognition;recognition=null;
  try{active?.abort();}catch{}
  for(const track of stream?.getTracks()||[])track.stop();stream=null;
  try{audioContext?.close().catch(()=>{});}catch{}
  audioContext=null;analyser=null;currentLevel=0;drawWave();text('rt-level','Off');text('rt-interim',reason);text('rt-wave-note','Microphone inactive. No audio is captured or stored.');
  updateInputControls();render();
}
function audioLoop(epoch){
  if(!MicRequested||epoch!==inputEpoch||!analyser)return;
  const samples=new Float32Array(analyser.fftSize);analyser.getFloatTimeDomainData(samples);
  currentLevel=rms(samples);const now=performance.now();drawWave(samples);text('rt-level',(currentLevel*100).toFixed(1)+'%');
  if(vad.observe(currentLevel,now,session.speaking||!!(session.active&&now-session.active.metric.startedAt>400))){
    recentVoiceAt=now;
    if(session.speaking||session.active){session.interrupt('local VAD');notice('Sustained microphone energy triggered local barge-in. Generation and queued speech were cancelled; speak or edit the next turn.');}
  }
  raf=requestAnimationFrame(()=>audioLoop(epoch));
}
function startRecognizer(epoch){
  if(!MicRequested||epoch!==inputEpoch||!Recognition)return;
  let rec;
  try{rec=new Recognition();}catch{stopMicrophone('Native speech recognition is unavailable. Type instead.');return;}
  recognition=rec;rec.lang=LOCALES[$('rt-lang').value];rec.continuous=true;rec.interimResults=true;rec.maxAlternatives=1;
  const valid=()=>MicRequested&&epoch===inputEpoch&&recognition===rec;
  rec.onstart=()=>{if(!valid())return;MicRunning=true;recognitionStartedAt=performance.now();text('rt-interim','Listening · speak now');updateInputControls();render();};
  rec.onspeechstart=()=>{if(!valid())return;eosAt=null;};
  rec.onspeechend=()=>{if(valid())eosAt=performance.now();};
  rec.onresult=e=>{
    if(!valid())return;
    // Suppress recognized playback unless local VAD has observed an interruption.
    if(session.speaking&&performance.now()-recentVoiceAt>1500)return;
    let interim='',final='';
    for(let i=e.resultIndex;i<e.results.length;i++){
      const result=e.results[i];const part=result[0]?.transcript||'';
      if(result.isFinal)final+=part+' ';else interim+=part+' ';
    }
    if(interim){text('rt-interim',interim.trim().slice(0,MAX_TEXT));$('rt-input').value=interim.trim().slice(0,MAX_TEXT);}
    if(final.trim()){
      const finalAt=performance.now(),value=final.trim().slice(0,MAX_TEXT);const ended=finite(eosAt)&&eosAt<=finalAt?eosAt:null;
      lastFinal={text:value,eosAt:ended,sttMs:ended===null?null:finalAt-ended};eosAt=null;
      $('rt-input').value=value;text('rt-interim','Final: '+value);restarts=0;
      if($('rt-auto-send').checked&&$('rt-ai-consent').checked)sendDraft();
    }
  };
  rec.onerror=e=>{
    if(!valid())return;
    if(e.error==='no-speech'||e.error==='aborted'){text('rt-interim',e.error==='no-speech'?'No speech recognized; listening may resume.':'Recognition stopped.');return;}
    const error=String(e.error||'unavailable').slice(0,80);stopMicrophone('Recognition unavailable: '+error+'. Type instead.');
    notice('Browser speech recognition could not continue ('+error+'). Try another locale/browser or type; no speech result is invented.');
  };
  rec.onend=()=>{
    if(!valid())return;MicRunning=false;recognition=null;
    if(performance.now()-recognitionStartedAt<1000)restarts++;else restarts=0;
    if(restarts>=3){stopMicrophone('Recognition repeatedly ended. Type instead.');return;}
    text('rt-interim','Recognition paused; reconnecting while enabled.');
    restartTimer=setTimeout(()=>startRecognizer(epoch),300);render();
  };
  try{rec.start();}catch{stopMicrophone('Could not start speech recognition. Type instead.');}
}
async function startMicrophone(){
  if(MicRequested||MicStarting)return;
  if(!$('rt-mic-consent').checked||!$('rt-speech-consent').checked){notice('Enable both microphone access and browser speech processing consent before starting.');return;}
  if(!Recognition||!navigator.mediaDevices?.getUserMedia){notice('Native speech recognition/microphone unavailable. Please type instead.');return;}
  const epoch=++inputEpoch;MicStarting=true;MicRequested=true;restarts=0;updateInputControls();text('rt-interim','Requesting microphone permission…');
  try{
    const acquired=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true,autoGainControl:true},video:false});
    if(epoch!==inputEpoch||!MicRequested||!$('rt-mic-consent').checked||!$('rt-speech-consent').checked){for(const track of acquired.getTracks())track.stop();return;}
    stream=acquired;MicStarting=false;
    for(const track of stream.getAudioTracks())track.addEventListener('ended',()=>{if(epoch===inputEpoch)stopMicrophone('Microphone access ended. Type instead.');},{once:true});
    if(AudioCtx){
      try{audioContext=new AudioCtx();await Promise.race([audioContext.resume(),new Promise((_,reject)=>setTimeout(()=>reject(Error('Audio analyser start timeout')),2000))]);if(epoch!==inputEpoch)return;analyser=audioContext.createAnalyser();analyser.fftSize=512;audioContext.createMediaStreamSource(stream).connect(analyser);text('rt-wave-note','Live local microphone waveform and VAD. Audio is not recorded.');audioLoop(epoch);}
      catch{analyser=null;text('rt-wave-note','Local audio analyser unavailable. Native recognition may still work; use manual Interrupt.');}
    }else text('rt-wave-note','Web Audio unavailable. VAD waveform is not measured; manual Interrupt remains available.');
    startRecognizer(epoch);updateInputControls();
  }catch(error){if(epoch===inputEpoch){stopMicrophone('Microphone permission denied or audio device unavailable. Type instead.');notice('Microphone unavailable ('+String(error?.name||'error').slice(0,60)+'). The typed input is still available.');}}
}
async function sendDraft(){
  const raw=$('rt-input').value.trim().slice(0,MAX_TEXT);
  if(!raw)return notice('Enter or dictate a question first.');
  if(!$('rt-ai-consent').checked)return notice('Enable AI processing consent before any submission.');
  const matching=lastFinal?.text===raw;
  const selected=$('rt-response-lang').value,lang=selected==='auto'?languageOf(raw,$('rt-lang').value):selected;
  const context=matching?lastFinal:null;lastFinal=null;$('rt-input').value='';
  text('rt-interim',matching?'Speech submitted · '+lang.toUpperCase():'Text submitted · '+lang.toUpperCase());
  notice('Streaming actual model response. Tool actions are fictional and require a separate explicit confirmation.');
  await session.send(raw,{language:lang,consent:true,source:matching?'speech':'text',eosAt:context?.eosAt??null,sttMs:context?.sttMs??null,tts:$('rt-tts').checked&&$('rt-speech-consent').checked});
}
$('rt-start').addEventListener('click',startMicrophone);
$('rt-stop').addEventListener('click',()=>stopMicrophone());
$('rt-send').addEventListener('click',sendDraft);
$('rt-input').addEventListener('keydown',e=>{if(e.key==='Enter'&&(e.ctrlKey||e.metaKey)){e.preventDefault();sendDraft();}});
$('rt-cancel').addEventListener('click',()=>{session.interrupt('manual');notice('AI generation and queued audio were cancelled locally. Conversation context is retained.');});
$('rt-clear').addEventListener('click',()=>{stopMicrophone();session.clear();$('rt-input').value='';lastFinal=null;notice('Tab-local conversation, metrics and sandbox records cleared. Simulator data was not changed.');});
$('rt-mic-consent').addEventListener('change',()=>{if(!$('rt-mic-consent').checked)stopMicrophone('Microphone consent withdrawn.');});
$('rt-speech-consent').addEventListener('change',()=>{if(!$('rt-speech-consent').checked){stopMicrophone('Speech processing consent withdrawn.');session.interrupt('speech consent withdrawn');}});
$('rt-ai-consent').addEventListener('change',()=>{if(!$('rt-ai-consent').checked){session.interrupt('AI consent withdrawn');$('rt-auto-send').checked=false;notice('AI consent withdrawn. New text will not be submitted.');}});
$('rt-tts').addEventListener('change',()=>{if(!$('rt-tts').checked&&session.speakingId!==null)session.interrupt('speech playback disabled');});
$('rt-lang').addEventListener('change',()=>{if(MicRequested)stopMicrophone('Locale changed. Press Start microphone to use it.');});
$('rt-confirm').addEventListener('click',()=>{if(session.active)return;const rec=session.confirm(true);if(rec){notice('Sandbox confirmation recorded locally: '+rec.tool.replaceAll('_',' ')+'. No real action was taken.');session.remember('assistant','The user explicitly confirmed a fictional sandbox '+rec.tool+' action. No real business action or human handoff occurred.');}});
$('rt-decline').addEventListener('click',()=>{const rec=session.confirm(false);if(rec){notice('Sandbox proposal declined. No action was taken.');session.remember('assistant','The user declined the fictional sandbox '+rec.tool+' proposal. No action was taken.');}});
function leaveRealtime(){
  if(!open)return;open=false;stopMicrophone('Realtime workspace closed.');session.interrupt('view changed');
  document.querySelector('.header .status').textContent='● Simulation workspace';
  document.querySelector('.header .muted').textContent='Conversation operations dashboard · multilingual simulation';
}
async function checkBackend(){
  if(checkedBackend)return;checkedBackend=true;
  try{const response=await fetch(API_ORIGIN+'/api/status',{mode:'cors',credentials:'omit',cache:'no-store'});if(!response.ok)throw Error();const info=await response.json();text('rt-backend',info?.available===true?'Live AI ready':'Backend unavailable');if(info?.available!==true)checkedBackend=false;}
  catch{text('rt-backend','Backend unavailable');checkedBackend=false;}
}
function renderBenchmark(data){
  if(!data||typeof data!=='object')throw Error();
  const summary=data.summary||{},bench=$('rt-bench-kpis');bench.replaceChildren();
  text('rt-bench-state','Published observations');
  const provenance=typeof data.provenance==='string'?data.provenance:'Consult benchmark methodology and report.';
  text('rt-bench-provenance',provenance.slice(0,1800));
  kpi(bench,'Test utterances',fmt(summary.utterances),'Published audio/reference set');
  kpi(bench,'Aggregate WER',pct(summary.wer),'Word edit rate · lower better');
  kpi(bench,'Aggregate CER',pct(summary.cer),'Character edit rate · lower better');
  kpi(bench,'Local STT P50 / P95',ms(summary.stt_p50_ms)+' / '+ms(summary.stt_p95_ms),'Published STT experiment');
  kpi(bench,'LLM TTFT',ms(summary.llm_ttft_ms),'Only when actually measured');
  kpi(bench,'TTS first audio',ms(summary.tts_first_audio_ms),'Observe provenance; not physical device latency unless stated');
  kpi(bench,'End→audible',ms(summary.eos_to_audible_ms),'Not inferred from separate timers');
  kpi(bench,'End-to-end P50 / P95',ms(summary.e2e_p50_ms)+' / '+ms(summary.e2e_p95_ms),'Performance target 1,500 / 2,500 ms');
  kpi(bench,'Barge-in',ms(summary.barge_in_ms),'Check acoustic vs dispatch provenance');
  kpi(bench,'Tool accuracy',pct(summary.tool_accuracy??data.tool_benchmark?.tool_accuracy),'Offline deterministic intent evaluation (not hosted model)');
  kpi(bench,'Task completion',pct(summary.task_completion??data.tool_benchmark?.task_completion),'Offline deterministic tool outcome; see source');
  kpi(bench,'Cost per conversation',usd(summary.estimated_cost_per_conversation),'Estimate only with reported coverage');
  const tbody=$('rt-bench-languages');tbody.replaceChildren();
  for(const item of (Array.isArray(data.languages)?data.languages:[]).slice(0,6)){
    const tr=node('tr');tr.append(node('td',String(item.language||'Unknown').slice(0,50)),node('td',fmt(item.count)),node('td',pct(item.wer)),node('td',pct(item.cer)),metricCell(item.stt_p50_ms),metricCell(item.stt_p95_ms),node('td',pct(item.language_detection_accuracy)));tr.title=String(item.provenance||'').slice(0,400);tbody.append(tr);
  }
  if(!tbody.children.length){const tr=node('tr'),td=node('td','No language-wise measurement published.');td.colSpan=7;tr.append(td);tbody.append(tr);}
  const tts=data.tts_benchmark,controller=data.controller_benchmark,proxySection=$('rt-local-proxies'),proxyKpis=$('rt-local-proxy-kpis');proxyKpis.replaceChildren();proxySection.hidden=!(tts||controller);
  const proxyNotes=[];
  if(tts&&typeof tts==='object'){
    kpi(proxyKpis,'Local first PCM P50 / P95',ms(tts.tts_first_pcm_p50_ms)+' / '+ms(tts.tts_first_pcm_p95_ms),fmt(tts.count)+' samples · '+String(tts.language||'unknown'));
    if(tts.provenance)proxyNotes.push(String(tts.provenance));
  }
  if(controller&&typeof controller==='object'){
    const fine=v=>finite(v)?v.toFixed(3)+' ms':'N/A';
    kpi(proxyKpis,'Local mock cancel P50 / P95',fine(controller.dispatch?.p50_ms)+' / '+fine(controller.dispatch?.p95_ms),fmt(controller.successful)+' / '+fmt(controller.trials)+' controller trials');
    kpi(proxyKpis,'Synthetic VAD trigger',ms(controller.simulated_detection?.p50_ms),'Synthetic RMS samples; no microphone');
    if(controller.provenance)proxyNotes.push(String(controller.provenance));
  }
  text('rt-local-proxy-notes',proxyNotes.join(' • ').slice(0,2000));
  const hosted=data.hosted,hostedSection=$('rt-hosted-benchmark'),hostedKpis=$('rt-hosted-kpis');
  hostedKpis.replaceChildren();hostedSection.hidden=!hosted||typeof hosted!=='object';
  if(!hostedSection.hidden){
    text('rt-hosted-provenance',String(hosted.provenance||'Hosted typed SSE requests; no microphone or playback timing.').slice(0,1600));
    kpi(hostedKpis,'Completed turns',fmt(hosted.completed)+' / '+fmt(hosted.attempted),'Typed hosted sample; not speech task completion');
    kpi(hostedKpis,'Provider TTFT P50 / P95',ms(hosted.ttft_p50_ms)+' / '+ms(hosted.ttft_p95_ms),'Provider streaming boundary');
    kpi(hostedKpis,'Client first token P50 / P95',ms(hosted.client_first_token_p50_ms)+' / '+ms(hosted.client_first_token_p95_ms),'Client measured request-to-text event');
    kpi(hostedKpis,'Full stream P50 / P95',ms(hosted.total_p50_ms)+' / '+ms(hosted.total_p95_ms),'Not end-of-speech to audible response');
    kpi(hostedKpis,'Observed tool accuracy',pct(hosted.tool_accuracy),fmt(hosted.tool_accuracy_n)+' evaluated turns');
    kpi(hostedKpis,'Typed task completion',pct(hosted.task_completion),fmt(hosted.task_completion_n)+' evaluated turns');
    kpi(hostedKpis,'Known input / output tokens',fmt(hosted.known_input_tokens)+' / '+fmt(hosted.known_output_tokens),'Partial reported subtotals');
    kpi(hostedKpis,'Known full total tokens',fmt(hosted.known_total_tokens),fmt(hosted.usage_complete_count)+' turns with complete metadata');
    kpi(hostedKpis,'Known estimated list-value',usd(hosted.estimated_cost_usd),fmt(hosted.estimated_cost_count)+' measured turns · not billed cost');
    text('rt-hosted-notes',String(hosted.notes||'Provider usage is included only when supplied. No speech or acoustic timing is derived from typed model streaming.').slice(0,2000));
  }
  const notes=[...(Array.isArray(data.notes)?data.notes:typeof data.notes==='string'?[data.notes]:[]),...(Array.isArray(data.languages)?data.languages.map(l=>l?.provenance).filter(Boolean):[])];
  if(data.tool_benchmark?.provenance)notes.push(String(data.tool_benchmark.provenance));
  if(notes.length)text('rt-bench-note',Array.from(new Set(notes.map(String))).join(' • ').slice(0,2400)+' Performance targets are not guarantees.');
}
async function loadBenchmark(){
  if(checkedBenchmark)return;checkedBenchmark=true;
  try{const response=await fetch('./voice/benchmark-results.json',{cache:'no-store',credentials:'omit'});if(!response.ok)throw Error();renderBenchmark(await response.json());}
  catch{checkedBenchmark=false;text('rt-bench-state','Unavailable');text('rt-bench-provenance','Benchmark artifact not available. No accuracy or performance value has been inferred.');$('rt-bench-kpis').replaceChildren();const tr=node('tr'),td=node('td','No verified measurements loaded.');td.colSpan=7;tr.append(td);$('rt-bench-languages').replaceChildren(tr);}
}
// Add navigation after the unchanged hashed simulator script has attached its listeners.
const rtNav=node('button','◈ Realtime Voice','nav');rtNav.type='button';rtNav.dataset.page='realtime';
const nav=document.querySelector('.sidebar nav');nav.insertBefore(rtNav,nav.children[1]);
function navigateRealtime(){
  open=true;document.querySelectorAll('.page').forEach(p=>p.classList.toggle('active',p.id==='page-realtime'));
  document.querySelectorAll('.nav').forEach(b=>b.classList.toggle('active',b===rtNav));
  text('crumb','REALTIME');text('page-title','Realtime Voice Studio');
  document.querySelector('.header .status').textContent='● Live AI · opt-in';
  document.querySelector('.header .muted').textContent='Streaming voice and validated sandbox tools · browser session only';
  checkBackend();loadBenchmark();updateInputControls();render();
}
rtNav.addEventListener('click',navigateRealtime);$('rt-launch').addEventListener('click',navigateRealtime);
document.querySelectorAll('.nav').forEach(b=>{if(b!==rtNav)b.addEventListener('click',leaveRealtime);});
document.addEventListener('visibilitychange',()=>{if(document.hidden&&open){stopMicrophone('Hidden tab: microphone stopped.');session.interrupt('tab hidden');}});
window.addEventListener('pagehide',()=>{stopMicrophone();session.clear();});
updateInputControls();render();
