#!/usr/bin/env python3
"""Summarize measured hosted SSE records; never invokes a model."""
import argparse, json, math
from pathlib import Path
p=argparse.ArgumentParser();p.add_argument('observations');p.add_argument('--dashboard');args=p.parse_args()
rows=json.loads(Path(args.observations).read_text());done=[r for r in rows if r['completed_stream']]; n=len(done)
def finite(v):return isinstance(v,(int,float)) and not isinstance(v,bool) and math.isfinite(v) and v>=0
def mean(xs):return sum(xs)/len(xs) if xs else None
def pctile(xs,prob):
    xs=sorted(v for v in xs if finite(v));return round(xs[max(0,math.ceil(len(xs)*prob)-1)],3) if xs else None
def field(r,key):return (r.get('done') or {}).get(key)
def sums(key):
    vals=[(field(r,'knownUsage') or {}).get(key) for r in done];vals=[v for v in vals if finite(v)];return sum(vals) if vals else None
costs=[field(r,'knownCostUsd') for r in done if finite(field(r,'knownCostUsd'))]
full_costs=[field(r,'estimatedCostUsd') for r in done if finite(field(r,'estimatedCostUsd'))]
full_tokens=[(field(r,'usage') or {}).get('totalTokens') for r in done];full_tokens=[v for v in full_tokens if finite(v)]
routed=sum(r['route_match'] is True for r in done);completed_proxy=sum(r['route_match'] is True and r['reference_fact_match'] is True for r in done)
report={'provenance':'Actual hosted Worker SSE, fixed pre-registered fictional typed turns; no live speech input/audio or acoustic latency inference. All request and first-delta timings measured at the client; Worker TTFT excludes planner. Tool/task proxy is exact expected tool/status and required fact aliases (a safe proposal is not a real booking).','planned':12,'attempted':len(rows),'completed':n,'failed':len(rows)-n,'ttft_p50_ms':pctile([field(r,'ttftMs') for r in done],.5),'ttft_p95_ms':pctile([field(r,'ttftMs') for r in done],.95),'client_first_token_p50_ms':pctile([r['client_ttft_ms'] for r in done],.5),'client_first_token_p95_ms':pctile([r['client_ttft_ms'] for r in done],.95),'total_p50_ms':pctile([r['client_total_ms'] for r in done],.5),'total_p95_ms':pctile([r['client_total_ms'] for r in done],.95),'tool_accuracy':routed/n if n else None,'tool_accuracy_n':n,'tool_correct':routed,'task_completion':completed_proxy/n if n else None,'task_completion_n':n,'task_correct':completed_proxy,'known_input_tokens':sums('inputTokens'),'known_output_tokens':sums('outputTokens'),'known_total_tokens':sums('totalTokens'),'usage_complete_count':len(full_tokens),'average_complete_total_tokens':mean(full_tokens),'estimated_cost_usd':sum(costs) if costs else None,'estimated_cost_count':len(costs),'average_known_cost_per_turn_usd':mean(costs),'complete_cost_count':len(full_costs),'average_complete_cost_per_turn_usd':mean(full_costs),'total_delta_events':sum(r['delta_count'] for r in done),'notes':'Typed LLM-stream timings are not end-of-speech-to-first-audible-response. Provider list-value estimates are not billed costs; missing usage remains unavailable. Sample is small, no production accuracy SLA.'}
print(json.dumps(report,ensure_ascii=False,indent=2))
if args.dashboard:
    dest=Path(args.dashboard);data=json.loads(dest.read_text());data['hosted']=report;dest.write_text(json.dumps(data,ensure_ascii=False,indent=2)+'\n')
