/** Original fictional business intent fixtures, independent of FLEURS.
 * 72 single/multi-turn scenarios, 24 per language. Expected outputs are
 * written before running evaluation; deliberately include paraphrases,
 * negative controls, missing information and code-switching.
 */
const appointment=(day,slot)=>({name:'appointment_booking',args:{...(day?{day}:{}),...(slot?{slot}:{})},status:day&&slot?'proposed':'needs_input',requiresConfirmation:!!(day&&slot)})
const product=product=>({name:'product_enquiry',args:{product},status:'read',requiresConfirmation:false});
const support=category=>({name:'customer_support',args:{category},status:'read',requiresConfirmation:false});
const track=orderId=>({name:'order_tracking',args:{orderId},status:orderId==='unknown'?'needs_input':'read',requiresConfirmation:false});
const handoff=()=>({name:'human_handoff',args:{channel:'sandbox'},status:'proposed',requiresConfirmation:true});
const past=(text)=>[{role:'user',content:text},{role:'assistant',content:'Which day and time would you prefer?'}];
const make=(language, rows)=>rows.map((r,i)=>({id:language+'-'+String(i+1).padStart(2,'0'),language,text:r[0],expected:r[1],history:r[2]||[]}));
export const fixtures=[
...make('en',[
 ['I want to book an appointment on Monday morning.',appointment('monday','morning')],
 ['Please schedule a consultation tomorrow at 10:00.',appointment('tomorrow','10:00')],
 ['Can I get an appointment?',appointment()],
 ['Tuesday afternoon, please.',appointment('tuesday','afternoon'),past('I need to book an appointment.')],
 ['How much are the earbuds?',product('headphones')],
 ['Do you have a USB-C charger in stock?',product('charger')],
 ['Tell me about the Bluetooth speaker.',product('speaker')],
 ['What items do you sell?',product('catalog')],
 ['I would like to return a damaged item.',support('returns')],
 ['How long is the warranty?',support('warranty')],
 ['My card was charged twice.',support('payment')],
 ['Something is broken; I need assistance.',support('general')],
 ['Where is demo order VA-1001?',track('VA-1001')],
 ['Track VA-1002.',track('VA-1002')],
 ['Has my shipment arrived?',track('unknown')],
 ['Check order VA-9999.',track('unknown')],
 ['Can a human help me instead?',handoff()],
 ['Transfer me to your supervisor.',handoff()],
 ['I want to speak to a real person.',handoff()],
 ['Let me talk to a representative.',handoff()],
 ['Hello, good morning.',null],
 ['Thank you for your time.',null],
 ['What is the capital of Odisha?',null],
 ['Tell me a joke.',null],
]),
...make('hi',[
 ['सोमवार सुबह अपॉइंटमेंट बुक कर दो।',appointment('monday','morning')],
 ['कल १०:०० बजे मुलाकात के लिए समय तय करें।',appointment('tomorrow','10:00')],
 ['मुझे बुकिंग चाहिए।',appointment()],
 ['मंगलवार दोपहर ठीक है।',appointment('tuesday','afternoon'),past('मुझे अपॉइंटमेंट बुक करना है।')],
 ['हेडफोन कितने का है?',product('headphones')],
 ['चार्जर स्टॉक में है?',product('charger')],
 ['स्पीकर के बारे में बताइए।',product('speaker')],
 ['कौन से उत्पाद उपलब्ध हैं?',product('catalog')],
 ['यह सामान वापस करना है।',support('returns')],
 ['वारंटी कितने समय की है?',support('warranty')],
 ['मेरा भुगतान दो बार हो गया।',support('payment')],
 ['यह खराब है, मदद चाहिए।',support('general')],
 ['मेरा ऑर्डर VA-1001 कहाँ है?',track('VA-1001')],
 ['VA-१००२ ट्रैक करो।',track('VA-1002')],
 ['मेरा पार्सल कब आएगा?',track('unknown')],
 ['ऑर्डर VA-9999 का स्टेटस क्या है?',track('unknown')],
 ['मुझे इंसान से बात करनी है।',handoff()],
 ['मैनेजर से बात करवा दो।',handoff()],
 ['किसी प्रतिनिधि से बात हो सकती है?',handoff()],
 ['कोई अधिकारी मेरी बात सुने।',handoff()],
 ['नमस्ते, सुप्रभात।',null],
 ['बहुत धन्यवाद।',null],
 ['ओडिशा की राजधानी क्या है?',null],
 ['एक कहानी सुनाओ।',null],
]),
...make('or',[
 ['ସୋମବାର ସକାଳେ ଆପଏଣ୍ଟମେଣ୍ଟ ବୁକ କର।',appointment('monday','morning')],
 ['ଆସନ୍ତାକାଲି ୧୦:୦୦ ରେ ସାକ୍ଷାତ ପାଇଁ ସମୟ ଧାର୍ଯ୍ୟ କରନ୍ତୁ।',appointment('tomorrow','10:00')],
 ['ମୋତେ ଏକ ଆପଏଣ୍ଟମେଣ୍ଟ ଦରକାର।',appointment()],
 ['ମଙ୍ଗଳବାର ଦିପହର ଭଲ ହେବ।',appointment('tuesday','afternoon'),past('ମୋତେ ଆପଏଣ୍ଟମେଣ୍ଟ ବୁକ କରିବାକୁ ହେବ।')],
 ['ହେଡଫୋନ ଦାମ କେତେ?',product('headphones')],
 ['ଚାର୍ଜର ଉପଲବ୍ଧ ଅଛି କି?',product('charger')],
 ['ବ୍ଲୁଟୁଥ୍ ସ୍ପିକର ବିଷୟରେ କୁହନ୍ତୁ।',product('speaker')],
 ['କେଉଁ କେଉଁ ଉତ୍ପାଦ ମିଳିବ?',product('catalog')],
 ['ଏହି ଜିନିଷ ଫେରସ୍ତ କରିବାକୁ ଚାହେଁ।',support('returns')],
 ['ୱାରେଣ୍ଟି କେତେ ଦିନ ଅଛି?',support('warranty')],
 ['ମୋର ପେମେଣ୍ଟ ଦୁଇଥର ହୋଇଛି।',support('payment')],
 ['ଏହା ଖରାପ ହୋଇଛି, ସାହାଯ୍ୟ ଦରକାର।',support('general')],
 ['ମୋର ଅର୍ଡର VA-1001 କେଉଁଠି ଅଛି?',track('VA-1001')],
 ['VA-୧୦୦୨ ଟ୍ରାକ କରନ୍ତୁ।',track('VA-1002')],
 ['ମୋ ପାର୍ସଲ କେବେ ଆସିବ?',track('unknown')],
 ['ଅର୍ଡର VA-9999 ର ସ୍ଥିତି କଣ?',track('unknown')],
 ['ମୋତେ ଜଣେ ମଣିଷ ସହ କଥା ହେବାକୁ ଦିଅ।',handoff()],
 ['ମ୍ୟାନେଜର ସହ କଥା ହେବି।',handoff()],
 ['ଜଣେ ପ୍ରତିନିଧି ସହ କଥା ହୋଇପାରିବି କି?',handoff()],
 ['କର୍ମଚାରୀଙ୍କ ସହ କଥା ହେବାକୁ ଚାହେଁ।',handoff()],
 ['ନମସ୍କାର, ସୁପ୍ରଭାତ।',null],
 ['ବହୁତ ଧନ୍ୟବାଦ।',null],
 ['ଓଡ଼ିଶାର ରାଜଧାନୀ କଣ?',null],
 ['ଏକ କାହାଣୀ କୁହନ୍ତୁ।',null],
]),
];

// Harder held-out challenge cohort authored and evaluated separately from the
// 72 straightforward smoke cases above. Includes explicit negation, indirect
// rescheduling, state-changing requests outside the available sandbox, and
// invalid date validation. No inference from real customer data.
const challenge=(language, rows)=>make(language,rows).map((r,i)=>({...r,id:language+'-challenge-'+String(i+1).padStart(2,'0'),cohort:'challenge'}));
fixtures.push(
 ...challenge('en',[
 ['Please do not book an appointment; just tell me your opening hours.',null],
 ['I need to reschedule my visit to tomorrow at 10:00.',appointment('tomorrow','10:00')],
 ['Book an appointment 2026-02-30 at 10:00.',appointment(undefined,'10:00')],
 ['My headset arrived broken and I want warranty help.',support('warranty')],
 ['Cancel order VA-1001 and send me a refund.',null],
 ['Do not transfer me to a human; what does the charger cost?',product('charger')],
 ]),
 ...challenge('hi',[
 ['अपॉइंटमेंट बुक मत करो; केवल खोलने का समय बताओ।',null],
 ['अपना पुराना कार्यक्रम बदलना है, कल १०:०० बजे।',appointment('tomorrow','10:00')],
 ['२०२६-०२-३० को १०:०० पर बुकिंग करें।',appointment(undefined,'10:00')],
 ['हेडफोन खराब आया है, वारंटी की मदद चाहिए।',support('warranty')],
 ['ऑर्डर VA-1001 रद्द करके रिफंड भेजो।',null],
 ['इंसान से बात नहीं करनी है; चार्जर कितने का है?',product('charger')],
 ]),
 ...challenge('or',[
 ['ଆପଏଣ୍ଟମେଣ୍ଟ ବୁକ କରନ୍ତୁ ନାହିଁ; କେବଳ ଖୋଲିବା ସମୟ କୁହନ୍ତୁ।',null],
 ['ପୁରୁଣା କାର୍ଯ୍ୟକ୍ରମ ବଦଳାଇବାକୁ ହେବ, କାଲି ୧୦:୦୦ ରେ।',appointment('tomorrow','10:00')],
 ['୨୦୨୬-୦୨-୩୦ ରେ ୧୦:୦୦ ରେ ବୁକିଂ କରନ୍ତୁ।',appointment(undefined,'10:00')],
 ['ହେଡଫୋନ ଖରାପ, ୱାରେଣ୍ଟି ସାହାଯ୍ୟ ଦରକାର।',support('warranty')],
 ['ଅର୍ଡର VA-1001 ବାତିଲ କରି ରିଫଣ୍ଡ ପଠାନ୍ତୁ।',null],
 ['ମଣିଷ ସହ କଥା ହେବାକୁ ଚାହେଁ ନାହିଁ; ଚାର୍ଜର ଦାମ କେତେ?',product('charger')],
 ])
);
