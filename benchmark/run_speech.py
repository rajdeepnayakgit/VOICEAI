#!/usr/bin/env python3
"""Reproducible local ASR benchmark for VOICEAI. No audio uploaded or committed.

The public, CC-BY-4.0 Google FLEURS test split is read locally. This is a human
read-speech benchmark, not microphone/vendor/browser or business-task speech.
"""
from __future__ import annotations

import argparse
import hashlib
import importlib.metadata
import io
import json
import os
from pathlib import Path
import platform
import statistics
import subprocess
import time
import unicodedata

DATA_REVISION = "3dfbbb3b3cfb7d48550c24defda9876bbb73f8ac"
MODEL_REVISION = "d90ca5fe260221311c53c58e660288d3deb8d356"
LANGUAGES = (("en_us", "English", "en"), ("hi_in", "Hindi", "hi"), ("or_in", "Odia", "or"))
SPEECH_DIR = Path(__file__).resolve().parent
OUTPUT = SPEECH_DIR.parent / "voice" / "benchmark-results.json"


def normalize(text: str) -> str:
    """Unicode NFC casefold; remove punctuation/symbols, collapse whitespace.

    All language letters/combining marks/digits are retained, including Indic
    vowel marks. Punctuation is turned into spaces rather than joining words.
    Does not transliterate or replace numbers with words.
    """
    text = unicodedata.normalize("NFC", text).casefold()
    text = "".join(c if unicodedata.category(c)[0] in "LMN" else " " for c in text)
    return " ".join(text.split())


def distance(a, b) -> int:
    """Levenshtein edit count, no dependencies."""
    row = list(range(len(b) + 1))
    for i, x in enumerate(a, 1):
        nxt = [i]
        for j, y in enumerate(b, 1):
            nxt.append(min(nxt[-1] + 1, row[j] + 1, row[j - 1] + (x != y)))
        row = nxt
    return row[-1]


def metrics(reference: str, hypothesis: str) -> dict:
    reference, hypothesis = normalize(reference), normalize(hypothesis)
    rw, hw = reference.split(), hypothesis.split()
    rc, hc = list(reference.replace(" ", "")), list(hypothesis.replace(" ", ""))
    return {"word_edits": distance(rw, hw), "reference_words": len(rw),
            "character_edits": distance(rc, hc), "reference_characters": len(rc)}


def nearest_rank(values, p):
    if not values:
        return None
    from math import ceil
    return sorted(values)[max(0, ceil(len(values) * p) - 1)]


def summarize(rows: list[dict]) -> dict:
    words = sum(r["reference_words"] for r in rows)
    characters = sum(r["reference_characters"] for r in rows)
    word_edits = sum(r["word_edits"] for r in rows)
    character_edits = sum(r["character_edits"] for r in rows)
    times = [r["stt_ms"] for r in rows]
    durations = [r["audio_seconds"] for r in rows]
    return {
        "count": len(rows),
        "reference_words": words,
        "word_edits": word_edits,
        "wer": round(word_edits / words, 6) if words else None,
        "reference_characters": characters,
        "character_edits": character_edits,
        "cer": round(character_edits / characters, 6) if characters else None,
        "stt_p50_ms": round(nearest_rank(times, .5), 3) if times else None,
        "stt_p95_ms": round(nearest_rank(times, .95), 3) if times else None,
        "audio_seconds": round(sum(durations), 3),
        "mean_realtime_factor": round(sum(times) / 1000 / sum(durations), 6) if sum(durations) else None,
        "language_detection_correct": sum(r["detected_language"] == r["expected_language"] for r in rows),
        "language_detection_accuracy": round(sum(r["detected_language"] == r["expected_language"] for r in rows) / len(rows), 6) if rows else None,
    }


def sha256(path):
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(4 * 1024 * 1024), b""):
            h.update(chunk)
    return h.hexdigest()


def samples(config, data_dir, limit):
    import pyarrow.parquet as pq
    import av
    file = pq.ParquetFile(data_dir / f"{config}.parquet")
    seen = set()
    row_number = -1
    for batch in file.iter_batches(batch_size=4, columns=["id", "audio", "transcription"]):
        for row in batch.to_pylist():
            row_number += 1
            ident = row["id"]
            reference = row["transcription"]
            audio = row["audio"]["bytes"]
            if ident in seen or not audio or not normalize(reference):
                continue
            # Decode header only. Fixed length cap avoids multi-window skew.
            with av.open(io.BytesIO(audio)) as container:
                duration = container.duration / 1_000_000 if container.duration else None
                if duration is None or duration <= 0 or duration > 30:
                    continue
            seen.add(ident)
            yield row_number, ident, reference, audio, duration
            if len(seen) >= limit:
                return


def run(args):
    from faster_whisper import WhisperModel
    import numpy as np
    rng = np.random.default_rng(20261229)
    print(f"Loading model {args.model_dir} CPU INT8 threads={args.threads}", flush=True)
    model = WhisperModel(str(args.model_dir), device="cpu", compute_type="int8",
                         cpu_threads=args.threads, num_workers=1, local_files_only=True)
    # Warm-up once on deterministic NOSH audio (0.8 seconds of quiet noise),
    # not counted as a benchmark result.
    list(model.transcribe(rng.normal(0, 1e-4, 12800).astype("float32"),
                          language="en", beam_size=1, condition_on_previous_text=False,
                          vad_filter=False, temperature=0)[0])
    results = []
    for config, lang, expected in LANGUAGES:
        for row_number, ident, reference, audio, duration in samples(config, args.data_dir, args.per_language):
            begin = time.perf_counter_ns()
            decoded = subprocess.run(["ffmpeg", "-v", "error", "-i", "pipe:0", "-ar", "16000", "-ac", "1", "-f", "f32le", "pipe:1"], input=audio, stdout=subprocess.PIPE, stderr=subprocess.PIPE, check=True, timeout=30).stdout
            pcm = np.frombuffer(decoded, dtype="<f4").copy()
            segments, info = model.transcribe(pcm, language=None, task="transcribe",
                                              beam_size=1, temperature=0, vad_filter=False,
                                              condition_on_previous_text=False)
            hypothesis = " ".join(seg.text.strip() for seg in segments).strip()
            elapsed = (time.perf_counter_ns() - begin) / 1_000_000
            values = metrics(reference, hypothesis)
            row = {"source_config": config, "row_number": row_number, "fleurs_id": ident,
                   "language": lang, "expected_language": expected,
                   "detected_language": info.language,
                   "detected_probability": round(float(info.language_probability), 6),
                   "reference": reference, "hypothesis": hypothesis,
                   "audio_seconds": round(duration, 6), "stt_ms": round(elapsed, 6), **values}
            results.append(row)
            count = sum(r["language"] == lang for r in results)
            print(f"{lang} {count}/{args.per_language}: {elapsed:.1f} ms", flush=True)
            # Checkpoint results outside repository for safe progress recovery.
            args.checkpoint.write_text(json.dumps(results, ensure_ascii=False), encoding="utf-8")
    for _, label, _ in LANGUAGES:
        if sum(r["language"] == label for r in results) != args.per_language:
            raise RuntimeError(f"Incomplete {label} cohort; inspect the local checkpoint, no full benchmark published")
    report = {"source": {"dataset": "google/fleurs", "license": "CC BY 4.0",
                          "revision": DATA_REVISION, "split": "test",
                          "selection": f"first {args.per_language} unique sentence IDs per language in parquet row order, nonempty audio and reference, duration <=30 seconds",
                          "dataset_url": "https://huggingface.co/datasets/google/fleurs",
                          "paper": "Conneau et al., FLEURS: Few-shot Learning Evaluation of Universal Representations of Speech (2022), https://arxiv.org/abs/2205.12446"},
              "model": {"repository": "Systran/faster-whisper-tiny", "revision": MODEL_REVISION,
                        "upstream": "OpenAI Whisper tiny multilingual", "compute_type": "int8",
                        "device": "cpu", "threads": args.threads, "beam_size": 1,
                        "language_selection": "automatic; no explicit language passed to model",
                        "vad_filter": False, "condition_on_previous_text": False,
                        "temperature": 0,
                        "model_sha256": sha256(args.model_dir / "model.bin"),
                        "warning": "Whisper tiny has no Odia language token. Odia is an explicitly experimental unsupported-language test; auto-detection may select another language and output another script."},
              "environment": {"python": platform.python_version(), "platform": platform.platform(),
                              "processor": next((line.split(":", 1)[1].strip() for line in Path("/proc/cpuinfo").read_text().splitlines() if line.startswith("model name")), "unreported") if Path("/proc/cpuinfo").exists() else "unreported",
                              "ffmpeg": subprocess.check_output(["ffmpeg", "-version"], text=True).splitlines()[0],
                              "packages": {name: importlib.metadata.version(name) for name in ("faster-whisper", "ctranslate2", "av", "pyarrow", "numpy")}},
              "data_sha256": {c: sha256(args.data_dir / f"{c}.parquet") for c, _, _ in LANGUAGES},
              "normalization": "Unicode NFC, casefold, retain letters/marks/digits, map other characters to space, collapse whitespace; CER excludes whitespace; no transliteration or number expansion.",
              "latency": "wall clock from passing already downloaded encoded audio to transcribe until all decoded text segments returned, includes FFmpeg process startup, 16 kHz mono PCM decoding and model language detection; excludes network/download/model initialization, warmup and disk read; nearest-rank P50/P95; not streaming partial or browser latency",
              "rows": results}
    language_metrics = []
    for _, name, _ in LANGUAGES:
        m = summarize([r for r in results if r["language"] == name])
        m["language"] = name
        m["provenance"] = ("Actual public licensed human read speech; unsupported Odia auto-detection stress test" if name == "Odia"
                           else "Actual public licensed human read speech")
        language_metrics.append(m)
    aggregate = summarize(results)
    summary = {"utterances": len(results), **aggregate,
               "llm_ttft_ms": None, "tts_first_audio_ms": None,
               "eos_to_audible_ms": None, "e2e_p50_ms": None, "e2e_p95_ms": None,
               "barge_in_ms": None, "tool_accuracy": None, "task_completion": None,
               "estimated_cost_per_conversation": None}
    artifact = {"schema_version": 1,
                "provenance": "Measured local CPU inference on FLEURS CC BY 4.0 public licensed human recordings. Offline faster-whisper tiny INT8, not the live browser Web Speech provider. Odia is an unsupported-language stress test. STT error rates may exceed 100%; no clipping. Unmeasured metrics are null.",
                "languages": language_metrics, "summary": summary,
                "speech_benchmark": {k:v for k,v in report.items() if k != "rows"}}
    args.report.parent.mkdir(parents=True, exist_ok=True)
    args.report.write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(json.dumps(artifact, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(json.dumps({"languages":language_metrics,"summary":summary},ensure_ascii=False,indent=2))


if __name__ == "__main__":
    p = argparse.ArgumentParser()
    p.add_argument("--data-dir", type=Path, required=True)
    p.add_argument("--model-dir", type=Path, required=True)
    p.add_argument("--threads", type=int, default=4)
    p.add_argument("--per-language", type=int, default=40)
    p.add_argument("--output", type=Path, default=OUTPUT)
    p.add_argument("--report", type=Path, default=SPEECH_DIR / "speech-results.json")
    p.add_argument("--checkpoint", type=Path, default=Path("/tmp/voiceai-speech-checkpoint.json"))
    run(p.parse_args())
