'use strict';
// Run from the repository with: node --test tests/agent-icons.test.cjs
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const crypto=require('node:crypto');
const html=fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8');
const script=html.match(/<script>([\s\S]*?)<\/script>/)[1];
const ids=[...html.matchAll(/\bid="([^"]+)"/g)].map(m=>m[1]);
const KEY='voiceai_session_v2';

function run(saved) {
  const storage=new Map();
  if(saved!==undefined)storage.set(KEY,saved);
  const elements=new Map(ids.map(id=>[id,{
    id, value:'', textContent:'', innerHTML:'', listeners:{}, style:{}, open:false,
    classList:{remove(){},add(){},toggle(){}},
    addEventListener(event,fn){this.listeners[event]=fn;},
    showModal(){this.open=true;}, close(){this.open=false;}, focus(){}, reset(){}, replaceChildren(){},
  }]));
  const get=id=>elements.get(id);
  const doc={
    getElementById:get, querySelectorAll:()=>[],
    addEventListener(){}, createElement(){throw Error('unexpected createElement');},
  };
  vm.runInNewContext(script,{
    document:doc, structuredClone,
    sessionStorage:{
      getItem:k=>storage.get(k)??null,
      setItem:(k,v)=>storage.set(k,v),
      removeItem:k=>storage.delete(k),
    },
    localStorage:{removeItem(){}}, performance:{now:()=>0},
    console, alert(){}, confirm:()=>false,
  });
  return {get,storage};
}

test('CSP hash still matches exactly and strict network restrictions remain',()=>{
  const digest=crypto.createHash('sha256').update(script).digest('base64');
  const csp=html.match(/Content-Security-Policy" content="([^"]+)"/)[1];
  assert.ok(csp.includes("script-src 'sha256-"+digest+"'"));
  assert.ok(csp.includes("default-src 'none'"));
  assert.ok(csp.includes("connect-src 'self' https://voiceai-realtime.rajdeepnayak201.workers.dev;"));
  assert.ok(!/connect-src[^;]*\*/.test(csp));
  assert.ok(csp.includes("script-src 'sha256-"+digest+"' 'self';"));
  assert.ok(csp.includes("form-action 'none'"));
});

test('both original agent icons persist after reload of a normal demo session',()=>{
  const before=run();
  before.get('login-name').value='Fictional QA';
  before.get('login-form').listeners.submit({preventDefault(){}});
  const after=run(before.storage.get(KEY));
  assert.ok(after.get('all-agents').innerHTML.includes('🎧'));
  assert.ok(after.get('all-agents').innerHTML.includes('🗣️'));
  assert.equal(after.get('agent-count').textContent,2);
});

test('legacy generic and malformed saved icons are repaired; custom agents stay robot',()=>{
  const saved=JSON.stringify({profile:'Fictional QA',agents:[
    {name:'Customer Care AI',role:'Customer Support',lang:'English',icon:'🤖'},
    {name:'Odia Business Assistant',role:'Customer Support',lang:'Odia',icon:'<img onerror=alert(1)>'},
    {name:'Custom QA',role:'Customer Support',lang:'Hindi',icon:'🎧'},
    {name:'Unsafe Custom',role:'Sales',lang:'Odia',icon:{value:'🗣️'}},
  ],calls:[]});
  const after=run(saved);
  const markup=after.get('all-agents').innerHTML;
  assert.equal((markup.match(/🎧/g)||[]).length,1);
  assert.equal((markup.match(/🗣️/g)||[]).length,1);
  assert.equal((markup.match(/🤖/g)||[]).length,2);
  assert.ok(!markup.includes('onerror'));
  after.get('business-name').value='QA studio';
  after.get('save-settings').listeners.click();
  assert.deepEqual(JSON.parse(after.storage.get(KEY)).agents.map(a=>a.icon),['🎧','🗣️','🤖','🤖']);
});

test('invalid stored identity cannot masquerade as a canonical agent icon',()=>{
  const after=run(JSON.stringify({profile:'Fictional QA',agents:[
    {name:'Customer Care AI',role:'Invalid',lang:'English',icon:'🎧'},
    {name:'Odia Business Assistant',role:'Customer Support',lang:'Invalid',icon:'🗣️'},
  ]}));
  assert.equal((after.get('all-agents').innerHTML.match(/🤖/g)||[]).length,2);
  assert.ok(!after.get('all-agents').innerHTML.includes('🎧'));
  assert.ok(!after.get('all-agents').innerHTML.includes('🗣️'));
});

test('malformed stored agent array falls back to the safe defaults',()=>{
  const after=run('{"agents":null}');
  assert.ok(after.get('all-agents').innerHTML.includes('🎧'));
  assert.ok(after.get('all-agents').innerHTML.includes('🗣️'));
});
