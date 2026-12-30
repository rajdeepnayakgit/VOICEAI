/* Browser-only voice primitives. No storage, dependencies, or credentials. */
export const API_ORIGIN='https://voiceai-realtime.rajdeepnayak201.workers.dev';
export const LOCALES={en:'en-IN',hi:'hi-IN',or:'or-IN'};
export const MAX_TEXT=500;
export const MAX_HISTORY=8;
export const MAX_HISTORY_TEXT=480;
export const TOOL_NAMES=new Set(['appointment_booking','product_enquiry','customer_support','order_tracking','human_handoff']);
export const TOOL_WRITES=new Set(['appointment_booking','human_handoff']);
// An authoritative localized reminder precedes model speech for action-like proposals.
// The LLM may phrase a proposal imprecisely; only this tab-local ledger can confirm it.
const SANDBOX_NOTICE={en:'This is only a demo. Confirmation records a local proposal; no real booking or contact occurs.',hi:'यह केवल एक डेमो है। पुष्टि करने पर केवल स्थानीय प्रस्ताव दर्ज होगा; कोई असली बुकिंग या संपर्क नहीं होगा।',or:'ଏହା କେବଳ ଏକ ଡେମୋ। ପୁଷ୍ଟି କଲେ ଏକ ସ୍ଥାନୀୟ ପ୍ରସ୍ତାବ ରେକର୍ଡ ହେବ; କୌଣସି ପ୍ରକୃତ ବୁକିଂ କିମ୍ବା ଯୋଗାଯୋଗ ହେବ ନାହିଁ।'};
const TOOL_STATUS=new Set(['proposed','read','needs_input']);
const DAYS=new Set(['today','tomorrow','monday','tuesday','wednesday','thursday','friday','saturday']);
const SLOTS=new Set(['morning','afternoon','evening','10:00','11:00','14:00','15:00','16:00']);
const exactKeys=(value,keys)=>Object.keys(value).every(k=>keys.includes(k));
const validDay=v=>DAYS.has(v)||(/^20\d{2}-\d{2}-\d{2}$/.test(v)&&!Number.isNaN(Date.parse(v+'T00:00:00Z'))&&new Date(v+'T00:00:00Z').toISOString().slice(0,10)===v);
const validArgs=(name,status,args)=>{
  if(name==='appointment_booking')return exactKeys(args,['day','slot'])&&(!Object.hasOwn(args,'day')||validDay(args.day))&&(!Object.hasOwn(args,'slot')||SLOTS.has(args.slot))&&(status==='proposed'?(!!args.day&&!!args.slot):status==='needs_input'&&(!args.day||!args.slot));
  if(name==='human_handoff')return status==='proposed'&&exactKeys(args,['channel'])&&args.channel==='sandbox';
  if(name==='product_enquiry')return status==='read'&&exactKeys(args,['product'])&&['headphones','speaker','charger','catalog'].includes(args.product);
  if(name==='customer_support')return status==='read'&&exactKeys(args,['category'])&&['returns','warranty','delivery','payment','general'].includes(args.category);
  if(name==='order_tracking')return exactKeys(args,['orderId'])&&['VA-1001','VA-1002','VA-1003','unknown'].includes(args.orderId)&&(args.orderId==='unknown'?status==='needs_input':status==='read');
  return false;
};
const asText=(v,max=MAX_TEXT)=>typeof v==='string'?v.trim().slice(0,max):'';
export function languageOf(text,fallback='en'){
  if(/[\u0B00-\u0B7F]/.test(text))return 'or';
  if(/[\u0900-\u097F]/.test(text))return 'hi';
  return /[A-Za-z]/.test(text)?'en':(Object.hasOwn(LOCALES,fallback)?fallback:'en');
}
export function boundedHistory(messages){
  return messages.filter(m=>m&&(m.role==='user'||m.role==='assistant')&&asText(m.content)).slice(-MAX_HISTORY)
    .map(m=>({role:m.role,content:asText(m.content,MAX_HISTORY_TEXT)}));
}
export function validateTool(value){
  if(!value||typeof value!=='object'||!TOOL_NAMES.has(value.name)||!TOOL_STATUS.has(value.status))return null;
  const args=value.args;
  if(!args||typeof args!=='object'||Array.isArray(args)||Object.keys(args).length>5)return null;
  const cleaned={};
  for(const [k,v] of Object.entries(args)){
    if(!(/^[a-z_]{1,32}$/.test(k)||k==='orderId')||typeof v!=='string'||v.length>100||/[\u0000-\u001f\u007f]/.test(v))return null;
    Object.defineProperty(cleaned,k,{value:v,enumerable:true});
  }
  if(value.status==='proposed'&&(!TOOL_WRITES.has(value.name)||value.requiresConfirmation!==true))return null;
  if(value.requiresConfirmation===true&&value.status!=='proposed')return null;
  if(value.status==='read'&&TOOL_WRITES.has(value.name))return null;
  if(!validArgs(value.name,value.status,cleaned))return null;
  const result=asText(value.result,700);
  if(!result)return null;
  return Object.freeze({name:value.name,status:value.status,args:Object.freeze(cleaned),result,requiresConfirmation:value.status==='proposed'});
}
/** Action ledger is explicitly local and ephemeral. Approval never calls server. */
export class SandboxLedger{
  constructor(){this.pending=null;this.records=[];}
  propose(tool){
    const checked=validateTool(tool);
    if(!checked)return null;
    this.pending=checked.requiresConfirmation?checked:null;
    return checked;
  }
  resolve(confirmed){
    if(!this.pending)return null;
    const record={tool:this.pending.name,args:{...this.pending.args},status:confirmed===true?'sandbox_confirmed':'declined'};
    this.pending=null;this.records.push(record);this.records=this.records.slice(-30);
    return record;
  }
  clear(){this.pending=null;this.records=[];}
}
export function availableVoice(voices,locale){
  const lang=locale.toLowerCase();
  return voices.find(v=>v?.lang?.toLowerCase()===lang)||voices.find(v=>v?.lang?.toLowerCase().split('-')[0]===lang.split('-')[0])||null;
}
export function percentile(values,p){
  const sorted=values.filter(v=>typeof v==='number'&&Number.isFinite(v)&&v>=0).sort((a,b)=>a-b);
  return sorted.length?sorted[Math.max(0,Math.ceil(p*sorted.length)-1)]:null;
}
export function rms(samples){
  if(!samples.length)return 0;
  let s=0;for(const sample of samples)s+=sample*sample;
  return Math.sqrt(s/samples.length);
}
/** Sustained threshold with cooldown; echo/noise can still trigger it. */
export class VoiceActivity{
  constructor({threshold=.035,holdMs=120,cooldownMs=350}={}){this.base=threshold;this.hold=holdMs;this.cooldown=cooldownMs;this.since=null;this.last=-Infinity;this.floor=.008;}
  observe(level,now,eligible){
    if(!Number.isFinite(level))return false;
    if(!eligible){this.since=null;this.floor=.96*this.floor+.04*Math.min(level,.02);return false;}
    const threshold=Math.max(this.base,this.floor*3.5);
    if(level<threshold){this.since=null;return false;}
    if(this.since===null)this.since=now;
    if(now-this.since>=this.hold&&now-this.last>=this.cooldown){this.last=now;this.since=null;return true;}
    return false;
  }
}
export class SentenceBuffer{
  constructor(){this.buffer='';}
  push(text,flush=false){
    this.buffer+=text;
    const out=[];
    while(this.buffer.length){
      let cut=-1;
      // Sentence-end punctuation only, not the decimal point inside a number.
      const boundary=this.buffer.match(flush?/[.!?।॥](?=\s|$)/u:/[.!?।॥](?=\s)/u);
      if(boundary)cut=boundary.index+1;
      else if(this.buffer.length>=240){const space=this.buffer.lastIndexOf(' ',200);cut=space>40?space:200;}
      else if(flush)cut=this.buffer.length;
      if(cut<0)break;
      const sentence=this.buffer.slice(0,cut).trim();this.buffer=this.buffer.slice(cut).trimStart();
      if(sentence)out.push(sentence);
    }
    return out;
  }
}
/** Parse streaming SSE without treating arbitrary strings as executable events. */
export async function readSSE(stream,onEvent,{signal,maxBytes=180000}={}){
  if(!stream?.getReader)throw Error('Streaming responses are unavailable in this browser.');
  const reader=stream.getReader(),decoder=new TextDecoder();let pending='',total=0,complete=false;
  const onAbort=()=>{try{reader.cancel().catch(()=>{});}catch{}};signal?.addEventListener('abort',onAbort,{once:true});
  const process=block=>{
    let event='message';const data=[];
    for(const line of block.split(/\r?\n/)){
      if(line.startsWith('event:'))event=line.slice(6).trim();
      else if(line.startsWith('data:'))data.push(line.slice(5).replace(/^ /,''));
    }
    if(!data.length||!['meta','delta','done','error'].includes(event))return;
    let payload;
    try{payload=JSON.parse(data.join('\n'));}catch{throw Error('Invalid streaming response.');}
    if(!payload||typeof payload!=='object')throw Error('Invalid streaming event.');
    onEvent(event,payload);
    if(event==='done')complete=true;
  };
  try{
    while(!signal?.aborted){
      const {done,value}=await reader.read();if(done)break;
      total+=value.byteLength;if(total>maxBytes)throw Error('Response exceeded the stream limit.');
      pending+=decoder.decode(value,{stream:true});
      let pos,match;
      while((match=/\r?\n\r?\n/.exec(pending))){pos=match.index;const block=pending.slice(0,pos);pending=pending.slice(pos+match[0].length);process(block);if(complete)break;}
      if(complete)break;
    }
    pending+=decoder.decode();
    if(pending.trim()&&!complete&&!signal?.aborted)process(pending);
    if(!complete&&!signal?.aborted)throw Error('The stream ended before completion.');
  }finally{signal?.removeEventListener('abort',onAbort);try{await reader.cancel();}catch{}try{reader.releaseLock();}catch{}}
}

const validMs=v=>typeof v==='number'&&Number.isFinite(v)&&v>=0?v:null;
const validUsage=v=>typeof v==='number'&&Number.isInteger(v)&&v>=0?v:null;
const cleanUsage=v=>v&&typeof v==='object'?{inputTokens:validUsage(v.inputTokens),outputTokens:validUsage(v.outputTokens),totalTokens:validUsage(v.totalTokens)}:null;
/** One bounded voice/text session. All turns and telemetry remain tab-local. */
export class RealtimeSession{
  constructor({fetcher=(...args)=>globalThis.fetch(...args),clock=()=>performance.now(),speak=()=>false,cancelSpeech=()=>{},onChange=()=>{},onNotice=()=>{}}={}){
    this.fetcher=fetcher;this.clock=clock;this.speak=speak;this.cancelSpeech=cancelSpeech;this.onChange=onChange;this.onNotice=onNotice;
    this.history=[];this.transcript=[];this.metrics=[];this.tools=[];this.ledger=new SandboxLedger();this.active=null;this.speaking=false;this.speakingId=null;this.sequence=0;this.status='Ready';
  }
  changed(){this.onChange(this);}
  add(row){this.transcript.push(row);this.transcript=this.transcript.slice(-30);return row;}
  remember(role,content){if(asText(content))this.history=boundedHistory([...this.history,{role,content}]);}
  appendMetric(metric){this.metrics.push(metric);this.metrics=this.metrics.slice(-50);}
  snapshotHistory(){return boundedHistory(this.history);}
  audioStarted(id,queuedAt,kind='model_response'){
    const turn=this.metrics.find(m=>m.id===id)||((this.active?.id===id)?this.active.metric:null);
    if(this.speakingId!==id||!turn)return;
    const now=this.clock();this.speaking=true;this.status='Speaking';
    if(turn.ttsStartMs===null){turn.firstSpeechKind=kind;turn.ttsStartMs=Math.max(0,now-queuedAt);turn.firstSpeechMs=Math.max(0,now-turn.startedAt);if(turn.eosAt!==null)turn.eosToSpeechMs=Math.max(0,now-turn.eosAt);}
    this.changed();
  }
  audioEnded(id){
    if(this.speakingId!==id)return;
    this.speaking=false;this.speakingId=null;
    if(!this.active){this.status='Ready';}
    else this.status='Generating';
    this.changed();
  }
  interrupt(reason='manual'){
    const turn=this.active;
    const playbackId=this.speakingId;
    // A completed turn can leave a proposal pending with no audio or network
    // activity. Consent withdrawal, view changes and explicit interrupt must
    // still discard it; do not leave an abandoned proposal confirmable.
    if(!turn&&playbackId===null){
      if(this.ledger.pending){this.tools.push(this.ledger.resolve(false));this.tools=this.tools.slice(-30);this.status='Interrupted';this.changed();}
      return null;
    }
    const start=this.clock();
    this.active=null;this.sequence++;this.speakingId=null;this.speaking=false;
    if(turn){turn.controller.abort();turn.row.interrupted=true;turn.metric.result='interrupted';turn.metric.clientTotalMs=Math.max(0,this.clock()-turn.metric.startedAt);if(asText(turn.row.text))this.remember('assistant',turn.row.text);this.appendMetric(turn.metric);}
    this.cancelSpeech();
    if(this.ledger.pending){const record=this.ledger.resolve(false);this.tools.push(record);this.tools=this.tools.slice(-30);}
    const elapsed=Math.max(0,this.clock()-start), metric=turn?.metric||this.metrics.find(m=>m.id===playbackId);
    if(metric){metric.cancelDispatchMs=elapsed;metric.cancelReason=reason;}
    this.status='Interrupted';this.changed();
    return elapsed;
  }
  async send(value,{language='en',consent=false,source='text',eosAt=null,sttMs=null,tts=false}={}){
    const text=asText(value);if(!consent||!text){this.onNotice(!consent?'Enable AI processing consent before sending.':'Enter a question first.');return false;}
    if(!Object.hasOwn(LOCALES,language))language='en';
    if(this.active||this.speakingId!==null)this.interrupt('new turn');
    if(this.ledger.pending){const abandoned=this.ledger.resolve(false);this.tools.push(abandoned);this.tools=this.tools.slice(-30);}
    const id=++this.sequence,controller=new AbortController(),history=this.snapshotHistory(),startedAt=this.clock();
    const metric={id,language,source,startedAt,eosAt:validMs(eosAt),sttMs:validMs(sttMs),ttftMs:null,clientFirstTokenMs:null,providerFirstDeltaMs:null,plannerMs:null,ttsStartMs:null,firstSpeechMs:null,firstSpeechKind:null,eosToSpeechMs:null,totalMs:null,cancelDispatchMs:null,cancelReason:null,usage:null,estimatedCostUsd:null,knownUsage:null,knownCostUsd:null,usageCallsReported:null,usageCallsAttempted:null,result:'running',model:null,planner:null};
    this.remember('user',text);this.add({role:'user',text,language});const row=this.add({role:'assistant',text:'',language,interrupted:false}),buffer=new SentenceBuffer();
    const turn={id,controller,metric,row};this.active=turn;this.status='Generating';this.changed();
    let watchdog=null,done=false;
    const queue=(sentences,kind='model_response')=>{
      if(!tts||!sentences.length||this.sequence!==id)return;
      for(const sentence of sentences){
        this.speakingId=id;
        const accepted=this.speak(sentence,LOCALES[language],{id,onStart:queuedAt=>this.audioStarted(id,queuedAt,kind),onEnd:()=>this.audioEnded(id)});
        if(!accepted&&!this.speaking)this.speakingId=null;
      }
    };
    try{
      watchdog=setTimeout(()=>controller.abort('timeout'),35000);
      let payload=JSON.stringify({text,language,history,consent:true});
      while(new TextEncoder().encode(payload).byteLength>13000&&history.length){history.shift();payload=JSON.stringify({text,language,history,consent:true});}
      const response=await this.fetcher(API_ORIGIN+'/api/chat',{method:'POST',mode:'cors',credentials:'omit',cache:'no-store',headers:{'Content-Type':'application/json'},body:payload,signal:controller.signal});
      if(!response.ok){
        let code=null;
        if(response.headers.get('content-type')?.includes('application/json')){
          try{const err=await response.json();code=err?.error?.code;}catch{}
        }
        const messages={daily_limit:'Daily free-tier demo cap reached. Try tomorrow UTC or use the text simulator.',rate_limit:'Free-tier rate limit reached. Please wait a minute and try again.',blocked_request:'This request attempts to override safety rules. Ask a normal fictional business question.',invalid_request:'The request was invalid. Shorten your text or clear context and try again.',limit_unavailable:'Safety limits unavailable; please use the text simulator.'};
        throw Error(Object.hasOwn(messages,code)?messages[code]:response.status===429?'Free-tier rate limit reached. Please wait and try again.':'Voice backend unavailable (HTTP '+response.status+'). The text simulator remains available.');
      }
      if(!response.headers.get('content-type')?.includes('text/event-stream'))throw Error('Unexpected backend response; no simulated reply substituted.');
      await readSSE(response.body,(event,payload)=>{
        if(this.sequence!==id||controller.signal.aborted)return;
        if(event==='meta'){
          metric.model=asText(payload.model,100)||null;
          metric.planner=['model_validated','rule_fallback','none'].includes(payload.planner)?payload.planner:null;metric.plannerMs=validMs(payload.plannerMs);
          const tool=this.ledger.propose(payload.tool);
          if(tool){this.tools.push({name:tool.name,status:tool.status,result:tool.result,requiresConfirmation:tool.requiresConfirmation,args:tool.args,planner:metric.planner});this.tools=this.tools.slice(-30);}
          if(tool?.requiresConfirmation){const reminder=SANDBOX_NOTICE[language];this.onNotice(reminder);queue([reminder],'sandbox_notice');}
        }else if(event==='delta'){
          if(typeof payload.text!=='string')throw Error('Invalid stream delta.');
          if(row.text.length+payload.text.length>8000)throw Error('Response text exceeded the session cap.');
          if(metric.clientFirstTokenMs===null&&payload.text.trim())metric.clientFirstTokenMs=Math.max(0,this.clock()-startedAt);
          row.text+=payload.text;queue(buffer.push(payload.text));
        }else if(event==='done'){
          done=true;metric.ttftMs=validMs(payload.ttftMs);metric.totalMs=validMs(payload.totalMs);
          metric.providerFirstDeltaMs=validMs(payload.firstDeltaMs);
          metric.plannerMs=validMs(payload.plannerMs)??metric.plannerMs;
          metric.usage=cleanUsage(payload.usage);metric.estimatedCostUsd=validMs(payload.estimatedCostUsd);
          metric.knownUsage=cleanUsage(payload.knownUsage)??metric.usage;metric.knownCostUsd=validMs(payload.knownCostUsd)??metric.estimatedCostUsd;
          metric.usageCallsReported=validUsage(payload.usageCallsReported);metric.usageCallsAttempted=validUsage(payload.usageCallsAttempted);
        }else throw Error(asText(payload.message,200)||'Provider stream failed; try again.');
        this.changed();
      },{signal:controller.signal});
      if(this.sequence!==id)return false;
      if(controller.signal.aborted)throw Error('Voice generation timed out. Please retry with a shorter request.');
      if(!done||!row.text.trim())throw Error('No complete provider response was received.');
      queue(buffer.push('',true));metric.result='completed';metric.clientTotalMs=Math.max(0,this.clock()-startedAt);this.remember('assistant',row.text);
      this.appendMetric(metric);this.active=null;if(!this.speaking)this.status=this.speakingId!==null?'Audio queued':'Ready';this.changed();return true;
    }catch(error){
      if(this.sequence!==id)return false;
      controller.abort();this.cancelSpeech();this.speakingId=null;this.speaking=false;row.interrupted=true;
      if(this.ledger.pending){this.tools.push(this.ledger.resolve(false));this.tools=this.tools.slice(-30);}
      metric.result='error';metric.clientTotalMs=Math.max(0,this.clock()-startedAt);this.appendMetric(metric);
      if(asText(row.text))this.remember('assistant',row.text);
      this.active=null;this.status='Recoverable error';this.onNotice(error?.message||'Streaming failed. Please retry.');this.changed();return false;
    }finally{clearTimeout(watchdog);}
  }
  confirm(approved){
    if(approved===true&&this.active)return null;
    const record=this.ledger.resolve(approved===true);if(record){this.tools.push(record);this.tools=this.tools.slice(-30);this.changed();}return record;
  }
  clear(){this.interrupt('clear');this.history=[];this.transcript=[];this.metrics=[];this.tools=[];this.ledger.clear();this.status='Ready';this.changed();}
}
