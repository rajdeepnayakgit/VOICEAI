# Reproducing the local voice benchmark

## Evidence boundaries

- **Speech benchmark:** actual licensed human read-speech files drawn from the public FLEURS held-out test split; actual local CPU model inference. The benchmark is **not** a measurement of the deployed browser's Web Speech recognition/synthesis service, microphone hardware, network, or an end-to-end conversational agent. FLEURS utterances are read general-domain sentences rather than business requests.
- **Tool benchmark:** actual execution of the app's deterministic sandbox router on independently authored fictional text fixtures. It is not a measured hosted LLM/tool function selection result, and a proposal is not a completed booking or real action. The baseline and post-negation-fix reports are from the same suite, so do not describe improvement as independent held-out accuracy.
- **Hosted measurements:** if available, reported separately as actual hosted requests (text-only unless audio testing is available). No raw customer audio, no real accounts/order records and no completed business transaction are used.

## Local ASR reproduction

Requires Python 3.12, system FFmpeg, approximately 2 GB temporary disk space, and CPU with INT8 support. Install dependencies in an isolated environment:

```sh
python3 -m venv .venv
. .venv/bin/activate
pip install -r benchmark/requirements.txt
bash benchmark/download_speech.sh /tmp/voiceai-audio
python benchmark/run_speech.py \
  --data-dir /tmp/voiceai-audio \
  --model-dir /tmp/voiceai-audio/model \
  --threads 4 --per-language 40
```

This downloads exact HF revisions, performs one unmeasured model warmup, takes the first 40 unique sentence IDs from each of English, Hindi and Odia parquet **test** splits (nonempty reference and audio, duration ≤30s), and performs automatic language detection plus transcription for each. Encoded recordings are decoded to 16 kHz mono float PCM with FFmpeg. This route avoids an incompatible metadata argument in newer PyAV. Audio files remain outside the repository and never enter the live site.

- Dataset: **Google FLEURS**, Conneau et al. (2022), [paper](https://arxiv.org/abs/2205.12446), [dataset card](https://huggingface.co/datasets/google/fleurs) and [pinned revision](https://huggingface.co/datasets/google/fleurs/tree/3dfbbb3b3cfb7d48550c24defda9876bbb73f8ac). Licensed [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Published references are sourced from FLEURS test split; predictions and timing are our evaluation. Audio not redistributed.
- Model: [Systran/faster-whisper-tiny](https://huggingface.co/Systran/faster-whisper-tiny/tree/d90ca5fe260221311c53c58e660288d3deb8d356), OpenAI Whisper multilingual tiny converted to CTranslate2; CPU INT8, beam 1, temperature 0, previous-text conditioning off, no VAD filter. This is not the deployed browser vendor's recognizer.
- **Odia warning:** OpenAI Whisper tiny has no dedicated Odia language token. This language is measured as an unsupported-language, automatic-detection stress test. Output may use unrelated scripts or languages; WER/CER may be above 100%. The browser UI has an honest typed fallback where voice support is unavailable.
- WER = word-level Levenshtein edits / reference words, micro-aggregated over each language or all recorded utterances. CER = character/codepoint edits / reference characters excluding spaces, similarly micro-aggregated. NFC/casefold, letters/combining marks/digits retained, punctuation mapped to spaces and whitespace collapsed. No number expansion/transliteration. Errors can legitimately exceed 100%.
- STT latency is wall clock from passing locally available encoded bytes to FFmpeg decode through receiving final Whisper segments. It includes process startup, audio decode, automatic language detection and inference. It excludes recording duration, network, download and model load/warmup. Percentiles use nearest rank. This is batch transcription latency rather than streaming or end-of-speech latency.
- Record-level references, hypotheses, counts, exact model/data hashes, platform/package versions and timings: `benchmark/speech-results.json`. Public aggregate dashboard result: `voice/benchmark-results.json`; unavailable metrics are `null`.

Run metrics tests without downloading or installing inference dependencies:

```sh
(cd benchmark && python -m unittest -v test_metrics.py)
```

## Sandbox router evaluation

```sh
node benchmark/run_tools.mjs
```

The 90 cases are split by language (30 each) and difficulty (72 routine, 18 challenge); expected outcomes are manually authored. Intent accuracy is exact tool identity including no-tool. Complete scenario success requires matching tool, normalized structured arguments, status, confirmation flag, or a no-tool outcome. Booking/handoff statuses are **proposal** only. Original baseline is preserved in `tool-results-before-negation-fix.json`; `tool-results.json` is the measured post-fix result. The known safety defect (explicit negation incorrectly allowed appointment/handoff proposals) was corrected generally after baseline and rerun on the same cases; that is a regression measure, not a fresh test set. The December snapshot missed indirect rescheduling and unsupported order cancellations. The 1 January 2027 router rerun matched all 90 of the same typed cases. Running the command above regenerates the local report, including timings. No real actions occur.

## Other local baselines

```sh
python benchmark/run_tts.py
node voice/controller-benchmark.mjs --write
python benchmark/merge_results.py
```

The optional TTS script really synthesizes audio using system FFmpeg with libflite's English SLT speaker and measures from subprocess start to the first 512 PCM bytes, not speaker playback. It records only fictional response text, sizes/durations and timings; no audio retained. This is a separate local-engine baseline, not browser first-audio latency.

The controller benchmark reports actual local JavaScript dispatch latency for abort and cancellation calls with injected synthetic VAD energy and mocked speech/SSE, not physical acoustic silence or remote model cancellation. The 120ms sustained energy rule is evaluated at 16ms sample intervals; simulated detection is not a microphone measurement. It is deliberately kept separate from the unmeasured acoustic barge-in KPI.
