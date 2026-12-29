#!/usr/bin/env python3
"""Optional 12 pre-registered fictional typed turns; actual SSE/network timing.
No microphone/audio/ASR/TTS timing is inferred. No real transactions or keys.
Stops on HTTP failure and never bypasses rate limits. Standard curl required.
"""
import argparse, json, subprocess, time, re, threading
from pathlib import Path
parser=argparse.ArgumentParser();parser.add_argument('--output',required=True);parser.add_argument('--resume',action='store_true');args=parser.parse_args()
cases=json.loads(Path(__file__).with_name('hosted-cases.json').read_text()); out=[]
if args.resume:
    out=json.loads(Path(args.output).read_text()); assert [r['case_id'] for r in out]==[c['id'] for c in cases[:len(out)]], 'resume file must be a prefix of the pre-registered cases'
url='https://voiceai-realtime.rajdeepnayak201.workers.dev/api/chat'; origin='https://rajdeepnayakgit.github.io'
for c in cases[len(out):]:
    body={k:c[k] for k in ('text','language','history')};body['consent']=True
    start=time.monotonic();delta=None;events=[];event='message';parts=[];status=None;timed=False
    p=subprocess.Popen(['curl','-sS','-N','--max-time','45','-D','-','-H','Origin: '+origin,'-H','Content-Type: application/json','--data-binary','@-',url],stdin=subprocess.PIPE,stdout=subprocess.PIPE,stderr=subprocess.PIPE)
    p.stdin.write(json.dumps(body,ensure_ascii=False).encode());p.stdin.close()
    try:
      for raw in p.stdout:
        line=raw.decode('utf-8','replace').rstrip('\r\n')
        m=re.match(r'^HTTP/\S+ (\d{3})',line)
        if m: status=int(m.group(1)); continue
        if line.startswith('event:'): event=line[6:].strip()
        elif line.startswith('data:'): parts.append(line[5:].strip())
        elif not line and parts:
          try: value=json.loads('\n'.join(parts))
          except json.JSONDecodeError: value={'unparseable':True}
          if event=='delta' and isinstance(value.get('text'),str) and value['text'] and delta is None: delta=(time.monotonic()-start)*1000
          events.append({'event':event,'elapsed_ms':round((time.monotonic()-start)*1000,3),'data':value});parts=[];event='message'
      code=p.wait(timeout=5);timed=code==28
    except Exception:
      p.kill();p.wait();code=-1
    elapsed=(time.monotonic()-start)*1000
    meta=next((e['data'] for e in events if e['event']=='meta'),{});done=next((e['data'] for e in events if e['event']=='done'),None)
    answer=''.join(e['data'].get('text','') for e in events if e['event']=='delta' and isinstance(e['data'].get('text'),str))
    tool=meta.get('tool') or {}; route_ok=(tool.get('name')==c['tool'] and tool.get('status')==c['status']); facts_ok=all(any(alias.lower() in answer.lower() for alias in group) for group in c['fact_groups'])
    complete=status==200 and done is not None and bool(answer) and not any(e['event']=='error' for e in events)
    out.append({'case_id':c['id'],'language':c['language'],'status':status,'curl_exit':code,'timeout':timed,'completed_stream':complete,'client_ttft_ms':None if delta is None else round(delta,3),'client_total_ms':round(elapsed,3),'delta_count':sum(e['event']=='delta' for e in events),'expected_tool':c['tool'],'expected_status':c['status'],'actual_tool':tool.get('name'),'actual_status':tool.get('status'),'route_match':route_ok if complete else None,'reference_fact_match':facts_ok if complete else None,'answer':answer,'meta':meta,'done':done,'error_events':[e for e in events if e['event']=='error'],'events':events})
    Path(args.output).write_text(json.dumps(out,ensure_ascii=False,indent=2)+'\n')
    print(c['id'],status,complete,round(elapsed),tool.get('name'),tool.get('status'),flush=True)
    # Preserve a completed HTTP provider error as a failed case, then continue
    # with different pre-registered cases; never retry the failed turn.
    if status!=200: break
    if c!=cases[-1]:time.sleep(max(0,13-(time.monotonic()-start)))
