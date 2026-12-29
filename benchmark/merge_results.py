#!/usr/bin/env python3
"""Attach local router and optional local TTS evidence to published aggregates."""
from __future__ import annotations
import json
from pathlib import Path
folder=Path(__file__).resolve().parent
artifact=folder.parent/"voice"/"benchmark-results.json"

def read_report(name):
    return json.loads((folder/name).read_text(encoding="utf-8"))

report=json.loads(artifact.read_text(encoding="utf-8"))
router=read_report("tool-results.json")
before=read_report("tool-results-before-negation-fix.json")
report["tool_benchmark"]={k:v for k,v in router.items() if k!="rows"}
report["tool_benchmark"]["before_negation_fix"]={k:v for k,v in before.items() if k!="rows"}
report["summary"]["tool_accuracy"]=router["tool_accuracy"]
report["summary"]["task_completion"]=router["task_completion"]
report["summary"]["tool_metric_provenance"]="Offline deterministic typed sandbox router; exact tool + structured arguments + status + confirmation, no real actions. Same-suite before/after regression."
report["notes"]=(f"Tool accuracy and scenario completion: {router['correct_complete']}/{router['count']} offline typed deterministic sandbox cases, never real business actions. Same-suite rerun after negation safety fix, not independent LLM accuracy. Local CPU Whisper is not the browser recognizer; Odia is unsupported by that model. Local English TTS first PCM and synthetic controller cancellation timings are separate from acoustic first-audio and barge-in targets. Unmeasured KPIs remain N/A.")
if (folder/"tts-results.json").is_file():
    tts=read_report("tts-results.json")
    report["tts_benchmark"]={k:v for k,v in tts.items() if k!="rows"}
controller_path=folder.parent/"voice"/"controller-results.json"
if controller_path.is_file():
    report["controller_benchmark"]=json.loads(controller_path.read_text(encoding="utf-8"))
# Do not substitute first PCM in a different local synthesizer for the live
# browser's first audio; it remains a separately named measurement.
artifact.write_text(json.dumps(report,ensure_ascii=False,indent=2)+"\n",encoding="utf-8")
