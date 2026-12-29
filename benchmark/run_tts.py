#!/usr/bin/env python3
"""Offline FFmpeg/libflite English TTS reference benchmark; NOT browser TTS."""
from __future__ import annotations
import json, subprocess, tempfile, time
from pathlib import Path
from run_speech import nearest_rank

SENTENCES = [
    "I can help you find a product.",
    "Your fictional order is awaiting dispatch.",
    "Which day would you prefer for an appointment?",
    "Please confirm this fictional appointment before recording it.",
    "The demonstration warranty is one year.",
    "The demo headphones are available.",
    "I can explain the fictional return policy.",
    "Please provide a demo order identifier.",
    "There are no real payments or bookings in this demo.",
    "Would you like to hear the speaker specifications?",
    "I have not contacted a real person.",
    "You may stop the response at any time.",
    "The appointment proposal is not a confirmed reservation.",
    "How may I help you with your product inquiry?",
    "This demo order has been delivered.",
    "The charger is shown as available in our fictional catalog.",
    "Try asking another question in the language selector.",
    "I am sorry, that detail is not available in the demo.",
    "You can switch to text if speech recognition is unavailable.",
    "Thank you for trying this voice assistant.",
]

def one(sentence, directory):
    # Only our fictional text is written. No real audio files; PCM is drained.
    source=directory/"utterance.txt"
    source.write_text(sentence,encoding="utf-8")
    cmd=["ffmpeg","-hide_banner","-loglevel","error","-f","lavfi","-i",
         f"flite=textfile={source}:voice=slt","-f","s16le","-ar","16000","-ac","1","pipe:1"]
    start=time.perf_counter_ns()
    with subprocess.Popen(cmd,stdout=subprocess.PIPE,stderr=subprocess.PIPE) as process:
        first=process.stdout.read(512)
        ttfb=(time.perf_counter_ns()-start)/1_000_000
        rest=process.stdout.read()
        error=process.stderr.read()
        status=process.wait()
    total=(time.perf_counter_ns()-start)/1_000_000
    if status or not first:
        raise RuntimeError(error.decode(errors="replace"))
    return {"sentence":sentence,"first_pcm_ms":round(ttfb,6),"total_ms":round(total,6),
            "pcm_bytes":len(first)+len(rest),"audio_seconds":round((len(first)+len(rest))/32000,6)}

def run():
    with tempfile.TemporaryDirectory(prefix="voiceai-tts-") as directory:
        directory=Path(directory)
        one("Initializing the local speech synthesizer.",directory)
        rows=[one(sentence,directory) for sentence in SENTENCES]
    values=[r["first_pcm_ms"] for r in rows]
    report={"provenance":"Actual CPU FFmpeg libflite SLT English synthesis of original fictional response sentences. Offline first 512 PCM bytes returned; includes process startup and synthesis, not first audible speaker output, not deployed Web Speech vendor, and no Hindi/Odia synthesis measurement. No raw audio retained.",
            "ffmpeg":subprocess.check_output(["ffmpeg","-version"],text=True).splitlines()[0],
            "language":"English","count":len(rows),"tts_first_pcm_p50_ms":round(nearest_rank(values,.5),3),
            "tts_first_pcm_p95_ms":round(nearest_rank(values,.95),3),"rows":rows}
    output=Path(__file__).resolve().parent/"tts-results.json"
    output.write_text(json.dumps(report,ensure_ascii=False,indent=2)+"\n",encoding="utf-8")
    print(json.dumps({k:v for k,v in report.items() if k!="rows"},indent=2))

if __name__=="__main__":
    run()
