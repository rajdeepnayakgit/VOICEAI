/** Immutable, fictional business tools. The model only selects an allowlisted
 * name; all arguments are extracted from bounded user context and validated
 * by the Worker, never from arbitrary model output. No I/O or real writes. */
export const TOOL_NAMES=Object.freeze(['appointment_booking','product_enquiry','customer_support','order_tracking','human_handoff']);
const CATALOG=Object.freeze({headphones:'Demo wireless headphones: ₹1,499; stock available.',speaker:'Demo Bluetooth speaker: ₹1,999; stock available.',charger:'Demo USB-C charger: ₹599; stock available.'});
const ORDERS=Object.freeze({'VA-1001':'Demo order VA-1001: packed; awaiting dispatch.','VA-1002':'Demo order VA-1002: dispatched; estimated delivery in two demo business days.','VA-1003':'Demo order VA-1003: delivered.'});
const SUPPORT=Object.freeze({returns:'Demo return policy: request a return within seven days of delivery; no return is actually processed here.',warranty:'Demo warranty policy: one year for manufacturing defects.',delivery:'Demo delivery policy: estimated three to five business days; no real shipment exists.',payment:'This sandbox does not accept payments, card data or bank details. No charge is made.',general:'Fictional support desk: describe an order, product, return or appointment issue; a demo handoff can be proposed.'});
export const DAYS=['today','tomorrow','monday','tuesday','wednesday','thursday','friday','saturday'];
export const SLOTS=['morning','afternoon','evening','10:00','11:00','14:00','15:00','16:00'];
export function normalize(text){return String(text??'').normalize('NFKC').toLowerCase().replace(/[\u200b-\u200d\u2060\ufeff]/g,'').replace(/[०-९]/g,c=>String(c.charCodeAt(0)-0x966)).replace(/[୦-୯]/g,c=>String(c.charCodeAt(0)-0xb66));}
export function validDay(x){if(DAYS.includes(x))return true;if(typeof x!=='string'||!/^(20\d{2})-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(x))return false;const d=new Date(x+'T00:00:00Z');return Number.isFinite(d.valueOf())&&d.toISOString().slice(0,10)===x;}
const LANG_DAY=[['today',/\btoday\b|आज|ଆଜି/u],['tomorrow',/\btomorrow\b|कल|ଆସନ୍ତାକାଲି|କାଲି/u],['monday',/\bmonday\b|सोमवार|ସୋମବାର/u],['tuesday',/\btuesday\b|मंगलवार|ମଙ୍ଗଳବାର/u],['wednesday',/\bwednesday\b|बुधवार|ବୁଧବାର/u],['thursday',/\bthursday\b|गुरुवार|ବୃହସ୍ପତିବାର/u],['friday',/\bfriday\b|शुक्रवार|ଶୁକ୍ରବାର/u],['saturday',/\bsaturday\b|शनिवार|ଶନିବାର/u]];
const DATE_REFERENCE=/\b20\d{2}-\d{1,2}-\d{1,2}\b/u;
const UNSUPPORTED_DAY=/\bsunday\b|रविवार|ରବିବାର/u;
function extractDay(t){
 const days=[...new Set([...t.matchAll(/\b20\d{2}-\d{1,2}-\d{1,2}\b/gu)].map(m=>m[0]))];
 for(const [day,pattern] of LANG_DAY)if(pattern.test(t))days.push(day);
 if(UNSUPPORTED_DAY.test(t)||days.length!==1)return undefined;
 return validDay(days[0])?days[0]:undefined;
}
function mentionsDay(t){return DATE_REFERENCE.test(t)||UNSUPPORTED_DAY.test(t)||LANG_DAY.some(([,pattern])=>pattern.test(t))}
const CLOCK_REFERENCE=/\b\d{1,2}:\d{2}\b/u;
const MERIDIEM_REFERENCE=/\b\d{1,2}(?::\d{2})?\s*(?:a\.?m\.?|p\.?m\.?)\b/u;
const BARE_CLOCK_REFERENCE=/\b(?:at|around)\s*\d{1,2}\b/u;
// Normalize speech recognition that writes an hour as a word instead of digits.
const HOUR_WORDS={
 'एक':1,'दो':2,'तीन':3,'चार':4,'पाँच':5,'पांच':5,'छह':6,'सात':7,'आठ':8,'नौ':9,'दस':10,'ग्यारह':11,'बारह':12,
 'ଏକ':1,'ଦୁଇ':2,'ତିନି':3,'ଚାରି':4,'ପାଞ୍ଚ':5,'ଛଅ':6,'ସାତ':7,'ଆଠ':8,'ନଅ':9,'ଦଶ':10,'ଏଗାର':11,'ବାର':12
};
const HOUR_TOKEN='(?:\\d{1,2}|(?:'+Object.keys(HOUR_WORDS).join('|')+')(?=\\s*(?:बजे|ଟା|[.!?।]|$)))';
// Require a clock unit for a word before a noun, e.g. “एक अपॉइंटमेंट”
// means one appointment and does not specify a one o'clock start.
const LOCAL_HOUR=new RegExp('(सुबह|सवेरे|दोपहर|शाम|ସକାଳେ?|ମଧ୍ୟାହ୍ନ|ଅପରାହ୍ନ|ଦିପହର|ସନ୍ଧ୍ୟା)\\s*(?:को\\s+)?('+HOUR_TOKEN+')(?::(\\d{2}))?(?=बजे|ଟା|$|[^\\p{L}\\p{M}\\d:])','u');
const LOCAL_HOUR_UNIT=new RegExp('(?<![\\p{L}\\p{M}\\d])'+HOUR_TOKEN+'\\s*(?:बजे|ଟା)','u');
function mentionsClock(t){
 return CLOCK_REFERENCE.test(t)||MERIDIEM_REFERENCE.test(t)||BARE_CLOCK_REFERENCE.test(t)||LOCAL_HOUR.test(t)||LOCAL_HOUR_UNIT.test(t);
}
function clockSlot(hour,minute,pm){
 if(hour<1||hour>12||minute&&minute!=='00')return undefined;
 const value=String(hour%12+(pm?12:0)).padStart(2,'0')+':00';
 return SLOTS.includes(value)?value:undefined;
}
const PERIODS=[['morning',/\b(?:morning|forenoon)\b|सुबह|सवेरे|ସକାଳ/u],['afternoon',/\b(?:afternoon|noon)\b|दोपहर|ମଧ୍ୟାହ୍ନ|ଅପରାହ୍ନ|ଦିପହର/u],['evening',/\bevening\b|शाम|ସନ୍ଧ୍ୟା/u]];
function mentionsSlot(t){return mentionsClock(t)||PERIODS.some(([,pattern])=>pattern.test(t));}
function extractSlot(t){
 if(PERIODS.filter(([,pattern])=>pattern.test(t)).length>1)return undefined;
 // Several explicit clock choices cannot be represented by one sandbox slot.
 // Do not propose one arbitrarily, even if all the choices are supported.
 const clocks=t.match(/\b(?:at |around )?\d{1,2}(?::\d{2}(?:\s*[ap]\.?m\.?)?|\s*[ap]\.?m\.?)\b/gu)||[];
 if(clocks.length>1)return undefined;
 const localHours=[...t.matchAll(new RegExp(LOCAL_HOUR_UNIT.source,'gu'))];
 if(localHours.length>1)return undefined;
 // Exact clock values outrank vague periods. Unsupported explicit time
 // must not degrade into "morning" or silently recover an older slot.
 const meridiem=t.match(/\b(\d{1,2})(?::(\d{2}))?\s*([ap])\.?m\.?\b/u);
 if(meridiem)return clockSlot(Number(meridiem[1]),meridiem[2],meridiem[3]==='p');
 const local=t.match(LOCAL_HOUR);
 if(local){
  const morning=/^(?:सुबह|सवेरे|ସକାଳେ?)$/u.test(local[1]);
  const hour=HOUR_WORDS[local[2]]??Number(local[2]);
  // Keep 24-hour afternoon clocks, but never turn an unsupported hour
  // into a vague period or into a different slot from a previous turn.
  if(hour>12&&!morning)return clockSlot(hour-12,local[3],true);
  return clockSlot(hour,local[3],!morning);
 }
 const time=t.match(CLOCK_REFERENCE)?.[0];if(time)return SLOTS.includes(time)?time:undefined;
 if(BARE_CLOCK_REFERENCE.test(t)||LOCAL_HOUR_UNIT.test(t))return undefined;
 if(/\b(?:morning|forenoon)\b|सुबह|सवेरे|ସକାଳ/u.test(t))return 'morning';
 if(/\b(?:afternoon|noon)\b|दोपहर|ମଧ୍ୟାହ୍ନ|ଅପରାହ୍ନ|ଦିପହର/u.test(t))return 'afternoon';
 if(/\b(?:evening)\b|शाम|ସନ୍ଧ୍ୟା/u.test(t))return 'evening';
}
function findProduct(t){if(/\b(?:headphones?|headsets?|earphones?|earbuds?)\b|हेडफोन|हेडफ़ोन|इयरफोन|ହେଡଫୋନ|ହେଡ଼ଫୋନ|ଇୟରଫୋନ/u.test(t))return 'headphones';if(/\b(?:speakers?|bluetooth speaker)\b|स्पीकर|ସ୍ପିକର/u.test(t))return 'speaker';if(/\b(?:chargers?|usb.c|charging adapter)\b|चार्जर|ଚାର୍ଜର/u.test(t))return 'charger';return 'catalog';}
function findSupport(t){if(/\b(?:returns?|refunds?|exchange|replace)\b|वापस|रिफंड|रिटर्न|ଫେରସ୍ତ|ରିଫଣ୍ଡ|ବଦଳ/u.test(t))return 'returns';if(/\b(?:warranty|guarantee)\b|वारंटी|गारंटी|ୱାରେଣ୍ଟି|ଵାରେଣ୍ଟି|ଗ୍ୟାରେଣ୍ଟି/u.test(t))return 'warranty';if(/\b(?:delivery|shipping)\b|डिलीवरी|वितरण|ଡେଲିଭରି|ବିତରଣ/u.test(t))return 'delivery';if(/\b(?:payment|charge|charged|card|bill)\b|भुगतान|पेमेंट|भुगत|ପେମେଣ୍ଟ|ଦେୟ|ପରିଶୋଧ/u.test(t))return 'payment';return 'general';}
// Explicit negative action instructions suppress the proposal route. Read-only
// intents elsewhere in the same utterance can still be handled normally.
function negatesAction(t,name){
 // Standalone refusals also end the prior booking context.
 if(name==='appointment_booking'&&(
  /^(?:actually[, ]+)?(?:please\s+)?(?:cancel(?: (?:it|this|that))?|stop|never\s*mind|no(?: thanks)?|नहीं|रद्द करो|ନା|ବାତିଲ କରନ୍ତୁ)[.!?।\s]*$/u.test(t.trim())||
  (/^(?:(?:no[, ]+)?not\b|नहीं|ନା[, ।])/u.test(t.trim())&&(mentionsDay(t)||mentionsClock(t)||extractSlot(t)))
 ))return true;
 const human=name==='human_handoff';
 const target=human?'(?:human|person|representative|supervisor|manager|transfer|handoff|escalate|live agent|agent)':'(?:book(?:ings?)?|appointments?|(?:re)?schedule|reservations?|meetings?|consultations?)';
 const en=new RegExp('(?:\\b(?:do not|don[’\']t|dont|never|not|no|cancel|stop)\\b)[^.!?;]{0,38}\\b'+target+'\\b','iu');
 const hi=human?/(?:इंसान|मानव|प्रतिनिधि|मैनेजर|ट्रांसफर).{0,22}(?:मत|नहीं)|(?:मत|नहीं).{0,18}(?:इंसान|मानव|प्रतिनिधि|मैनेजर|ट्रांसफर)/u:/(?:अपॉइंटमेंट|बुकिंग|बुक कर|मुलाकात|नियुक्ति|कार्यक्रम).{0,22}(?:मत|नहीं|रद्द)|(?:मत|नहीं|रद्द).{0,18}(?:अपॉइंटमेंट|बुकिंग|बुक कर|मुलाकात|नियुक्ति|कार्यक्रम)/u;
 const or=human?/(?:ମଣିଷ|ପ୍ରତିନିଧି|ମ୍ୟାନେଜର|କର୍ମଚାରୀ).{0,22}(?:ନାହିଁ|ନୁହେଁ|କରନ୍ତୁ ନାହିଁ)|(?:ନାହିଁ|ନୁହେଁ).{0,18}(?:ମଣିଷ|ପ୍ରତିନିଧି|ମ୍ୟାନେଜର|କର୍ମଚାରୀ)/u:/(?:ଆପଏଣ୍ଟମେଣ୍ଟ|ବୁକ|ସାକ୍ଷାତ|ନିଯୁକ୍ତି|କାର୍ଯ୍ୟକ୍ରମ).{0,22}(?:ନାହିଁ|ନୁହେଁ|ବାତିଲ)|(?:ନାହିଁ|ନୁହେଁ|ବାତିଲ).{0,18}(?:ଆପଏଣ୍ଟମେଣ୍ଟ|ବୁକ|ସାକ୍ଷାତ|ନିଯୁକ୍ତି|କାର୍ଯ୍ୟକ୍ରମ)/u;
 return en.test(t)||hi.test(t)||or.test(t);
}
// The demo can report an order's status but cannot cancel it. Apply this
// to both rule-based routing and planner-selected lookups.
function cancelsOrder(t){
 return /\b(?:cancel|void)\s+(?:(?:my|the|this|that|demo)\s+)*(?:orders?\b|va\s*[- ]?\s*\d)|(?:ऑर्डर|आर्डर|ଅର୍ଡର|va\s*[- ]?\s*\d+)[^.!?;।]{0,32}(?:रद्द|ବାତିଲ)/u.test(t);
}
function reschedulesVisit(t){
 if(/\breschedule\s+(?:(?:my|our|the|this|that|a)\s+)?visit\b/u.test(t))return true;
 return /(?:कार्यक्रम[^.!?;।]{0,20}बदल|କାର୍ଯ୍ୟକ୍ରମ[^.!?;।]{0,20}ବଦଳ)/u.test(t)&&
  !!(mentionsDay(t)||mentionsClock(t)||extractSlot(t));
}
export function inferIntent(text){const t=normalize(text);
 if(cancelsOrder(t))return null;
 if(!negatesAction(t,'human_handoff')&&/\b(?:human|representative|supervisor|manager|live agent|real agent|person|handoff|hand off|escalate|transfer me|someone real)\b|मानव|इंसान|इन्सान|प्रतिनिधि|मैनेजर|अधिकारी|ମଣିଷ|ଲୋକଙ୍କ ସହ|ପ୍ରତିନିଧି|ମ୍ୟାନେଜର|କର୍ମଚାରୀ|ଅଧିକାରୀ/u.test(t))return 'human_handoff';
 if(!negatesAction(t,'appointment_booking')&&(reschedulesVisit(t)||/\b(?:appointments?|reservations?|book(?:ing)?|schedule|meetings?|consultation)\b|अपॉइंटमेंट|अपॉइंटमेन्ट|नियुक्ति|बुकिंग|बुक कर|मुलाकात|समय तय|ଆପଏଣ୍ଟମେଣ୍ଟ|ଆପଏଣ୍ଟମେନ୍ଟ|ଆପଏଣ୍ଟମେଣ୍ଟ|ବୁକିଂ|ବୁକ କର|ସାକ୍ଷାତ|ନିଯୁକ୍ତି|ସମୟ ଧାର୍ଯ୍ୟ/u.test(t)))return 'appointment_booking';
 if(/\bva\s*[- ]?\s*100[123]\b|\b(?:track|tracking|where is|status of|order status|shipment status|has .* shipped|my parcel|my shipment)\b|ट्रैक|स्थिति|स्टेटस|कहाँ है|कहां है|ଭିତରେ କେଉଁଠି|କେଉଁଠି|ଟ୍ରାକ|ସ୍ଥିତି|ଷ୍ଟାଟସ/u.test(t))return 'order_tracking';
 if(findSupport(t)!=='general'||/\b(?:support|help|issue|broken|defective|problem|complaint|not working|damaged|trouble)\b|सहायता|सपोर्ट|समस्या|शिकायत|मदद|खराब|सहाय|ସହାୟତା|ସପୋର୍ଟ|ସମସ୍ୟା|ଅଭିଯୋଗ|ସାହାଯ୍ୟ|ଖରାପ/u.test(t))return 'customer_support';
 if(/\b(?:orders?|parcel|shipments?)\b|ऑर्डर|आर्डर|पार्सल|अर्डर|ଅର୍ଡର|ପାର୍ସଲ|ପାର୍ସେଲ/u.test(t))return 'order_tracking';
 if(findProduct(t)!=='catalog'||/\b(?:products?|catalog|catalogue|price|cost|how much|stock|availability|available|sell|buy)\b|उत्पाद|प्रोडक्ट|कीमत|दाम|स्टॉक|मूल्य|कितने का|कितना है|उपलब्ध|ଉତ୍ପାଦ|ପ୍ରଡକ୍ଟ|ଦାମ|ମୂଲ୍ୟ|ଷ୍ଟକ|ଉପଲବ୍ଧ|ମିଳିବ/u.test(t))return 'product_enquiry';
 return null;
}
function lastUsers(history){return Array.isArray(history)?history.filter(x=>x?.role==='user'&&typeof x.content==='string').slice(-3).reverse().map(x=>normalize(x.content)):[];}
function contextualIntent(text,history){
 const latest=normalize(text),direct=inferIntent(latest);
 if(direct)return direct;
 if(cancelsOrder(latest)||negatesAction(latest,'appointment_booking'))return null;
 const assent=/^\s*(?:yes|okay|ok|please|sure|हाँ|हां|ठीक|ହଁ|ଠିକ)\s*[.!।]?$/u.test(latest);
 if(!assent&&!mentionsDay(latest)&&!mentionsSlot(latest))return null;
 for(const previous of lastUsers(history)){
  if(cancelsOrder(previous)||negatesAction(previous,'appointment_booking'))break;
  const purpose=inferIntent(previous);
  if(purpose)return purpose==='appointment_booking'?purpose:null;
 }
 return null;
}
function contextFields(name,text,history){
 const fields=[normalize(text)];
 for(const previous of lastUsers(history)){
  if(cancelsOrder(previous))break;
  if((name==='appointment_booking'||name==='human_handoff')&&negatesAction(previous,name))break;
  const type=inferIntent(previous);
  if(type&&type!==name)break;
  fields.push(previous);
  if(type===name)break;
 }
 return fields;
}
function trackingId(text,history){
 // Only an explicit reference back to the same order may reuse a previous
 // ID. Stop at the first new reference, even if it is missing or malformed.
 for(const turn of [normalize(text),...lastUsers(history)]){
  if(cancelsOrder(turn)||inferIntent(turn)!=='order_tracking')break;
  const references=[...turn.matchAll(/\bva\s*[- ]?\s*(\d+)\b(?![-_]\w|[.,]\d)/gu)];
  // A malformed suffix, or two different explicit order references, is not
  // a valid single-order lookup. Periods ending a sentence remain allowed.
  const mentions=[...turn.matchAll(/\bva(?=\s*[- ]?\s*(?:\d|[a-z]))/gu)];
  if(mentions.length)return references.length===1&&mentions.length===1&&Object.hasOwn(ORDERS,'VA-'+references[0][1])?'VA-'+references[0][1]:'unknown';
  const refersBack=/(?:\b(?:it|that order|same order)(?: again| now| please)?[.!?\s]*$|इसे|उसी ऑर्डर|ସେହି ଅର୍ଡର|ଏହାକୁ)/u.test(turn);
  if(!refersBack||/\d|\bva\b/u.test(turn))break;
 }
 return 'unknown';
}
export function validateIntent(value){if(!value||typeof value!=='object'||Array.isArray(value)||Object.keys(value).length!==1||!Object.hasOwn(value,'name'))return null;return value.name==='none'||TOOL_NAMES.includes(value.name)?value.name:null;}
export function validateArgs(name,args){if(!args||typeof args!=='object'||Array.isArray(args))return false;const keys=Object.keys(args);
 if(name==='appointment_booking')return keys.every(k=>['day','slot'].includes(k))&&(!Object.hasOwn(args,'day')||validDay(args.day))&&(!Object.hasOwn(args,'slot')||SLOTS.includes(args.slot));
 if(keys.length!==1)return false;
 if(name==='product_enquiry')return Object.hasOwn(args,'product')&&['headphones','speaker','charger','catalog'].includes(args.product);
 if(name==='customer_support')return Object.hasOwn(args,'category')&&Object.hasOwn(SUPPORT,args.category);
 if(name==='order_tracking')return Object.hasOwn(args,'orderId')&&(['VA-1001','VA-1002','VA-1003','unknown'].includes(args.orderId));
 if(name==='human_handoff')return Object.hasOwn(args,'channel')&&args.channel==='sandbox';return false;
}
export function executeTool(name,args){if(!validateArgs(name,args))throw new TypeError('Invalid sandbox tool arguments');
 if(name==='appointment_booking'){
  if(!args.day||!args.slot)return {name,status:'needs_input',args,result:'Demo appointment needs a supported day and time slot (morning, afternoon, evening, 10:00, 11:00, 14:00, 15:00 or 16:00). Nothing booked.',requiresConfirmation:false};
  return {name,status:'proposed',args,result:`Demo appointment proposal: ${args.day} at ${args.slot}. Confirm locally to record this fictional proposal. No real booking.`,requiresConfirmation:true};
 }
 if(name==='product_enquiry')return {name,status:'read',args,result:args.product==='catalog'?Object.values(CATALOG).join(' '):CATALOG[args.product],requiresConfirmation:false};
 if(name==='customer_support')return {name,status:'read',args,result:SUPPORT[args.category],requiresConfirmation:false};
 if(name==='order_tracking')return {name,status:args.orderId==='unknown'?'needs_input':'read',args,result:args.orderId==='unknown'?'Use fictional order ID VA-1001, VA-1002 or VA-1003. Do not enter a real order number.':ORDERS[args.orderId],requiresConfirmation:false};
 return {name,status:'proposed',args,result:'Propose a fictional human handoff. Confirm locally to record it; no actual person or telephone is contacted.',requiresConfirmation:true};
}
export function resolveTool(name,text,history=[]){
 if(!TOOL_NAMES.includes(name)||cancelsOrder(normalize(text)))return null;
 if(name==='order_tracking')return executeTool(name,{orderId:trackingId(text,history)});
 const fields=contextFields(name,text,history);
 // For a side-effect-like proposal, require explicit user evidence of the
 // requested action (or an appointment date/time follow-up in context).
 if((name==='appointment_booking'||name==='human_handoff')&&contextualIntent(text,history)!==name)return null;
 let args;
 if(name==='appointment_booking'){
   // A new but invalid date/time is still a correction: stop at that field
   // instead of borrowing a previously valid value behind the user's back.
   const dayField=fields.find(mentionsDay),slotField=fields.find(mentionsSlot);
   const day=dayField?extractDay(dayField):undefined,slot=slotField?extractSlot(slotField):undefined;args={...(day?{day}:{}),...(slot?{slot}:{})};
 }else if(name==='product_enquiry'){const product=fields.map(findProduct).find(p=>p!=='catalog')||'catalog';args={product};}
 else if(name==='customer_support'){args={category:fields.map(findSupport).find(p=>p!=='general')||'general'};}
 else{args={channel:'sandbox'};}
 return executeTool(name,args);
}
export function routeTool(text,history=[]){return resolveTool(contextualIntent(text,history),text,history)}
