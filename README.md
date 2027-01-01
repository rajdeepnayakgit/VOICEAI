# VOICEAI by Rajdeep Nayak

**Production-style conversational AI portfolio application** with two deliberately distinct modes: the original multilingual scripted call simulator and an opt-in live browser voice agent. The live mode combines native browser speech recognition, a streaming Cloudflare Workers AI text model, incremental browser speech synthesis, voice-activity interruption and validated fictional business tools.

- [Live website](https://rajdeepnayakgit.github.io/VOICEAI/)
- [Source repository](https://github.com/rajdeepnayakgit/VOICEAI)
- [Streaming backend status](https://voiceai-realtime.rajdeepnayak201.workers.dev/api/status)

The public demonstration is **not** a telephone network, actual appointment service, payment processor or production customer-data system. No real calls, orders, appointments, payments, or human escalations occur. Existing VOICEAI agents, multilingual scripted sessions, call history, analytics, interruption controls and safe CSV export remain in Simulator mode. No paid subscription is required.

## Architecture

```mermaid
flowchart LR
    A[Consented microphone] --> B[Browser Web Speech STT]
    A --> V[Web Audio analyser / VAD]
    B --> T[Interim and final transcript]
    T --> C[Bounded tab-memory conversation]
    F[Editable text fallback] --> C
    C --> W[Cloudflare Worker: validate / rate and daily limits]
    W --> P[Allowlisted tool selection and validated args]
    P --> S[Fictional business tools / proposal]
    S --> L[Workers AI streaming LLM]
    L -->|SSE visible text| U[Incremental response text]
    U --> Y[Sentence queue / browser speech synthesis]
    V -->|Barge-in: abort and cancel| U
    V -->|Stop speech| Y
    S --> Q[Explicit sandbox confirmation]
    U --> M[Tab-only numeric monitoring]
    E[Public reference-audio benchmark] --> N[Offline evaluation artifacts]
    N --> M
```

### Voice and streaming behavior

1. Open **Real-time Voice**; choose a language or use the best-effort script-based language suggestion. Native recognition starts only after microphone and browser speech-processing consent. Browser/OS speech services may process audio remotely; the application cannot guarantee vendor retention practices. No raw audio is recorded, uploaded to our Worker, persisted or exported by this project.
2. Native streaming recognition emits interim and final transcripts. Text fallback works on browsers/devices without recognition, microphones, or a compatible language. English and Hindi are offered; Odia depends on actual browser/OS recognition and synthesis support. Script detection is not a reliable acoustic language detector; select the intended recognition locale for mixed or ambiguous speech. The app does not claim universal native Odia STT/TTS.
3. AI processing requires a separate consent. The browser sends only bounded transcript text and a small multi-turn context to the Worker. A genuine provider stream is relayed as SSE visible-text deltas. The speech synthesizer queues bounded phrase/sentence chunks as the answer arrives, rather than waiting for the full answer. It is not a server-generated raw audio stream. No hidden model reasoning is shown.
4. A local microphone analyser measures RMS energy for the waveform and voice activity. An interruption aborts the active client fetch, discards late deltas, stops synthesis and clears the queued text; provider cancellation is best-effort. Conversation context stays bounded and tab-scoped. Device echo cancellation/noise suppression and a manual Stop/interrupt option support noisy conditions; headphones are recommended because speaker echo can cause false VAD triggers.
5. Five fictional tools cover appointment booking, product enquiry, support, tracking, and handoff. Read-only lookups use fixed demo data and server-owned arguments. Appointment and handoff are **proposals only** until a separate explicit local confirmation. They never create real business records or contact people. Unknown order/product information is not inferred. No secrets are required by the browser.

### Safety and privacy

- Strict request origin checking, rate limit, bounded request/response/context and a daily aggregate Worker budget; these are not authentication and do not make this a production-grade public multi-tenant service.
- No raw audio, credentials, production customer data, transcripts or persistent identifiers are stored by the backend. Browser realtime session memory clears when the session resets/reloads; original simulator history remains separate and retains its existing tab-session behavior. Observability stores only bounded local numeric metrics and allowlisted metadata. Avoid entering sensitive data.
- Model-selected tools are restricted to a fixed allowlist and arguments are separately validated from the transcript. Unknown or invalid tool output fails safely. Model text has no authority to execute a real action, no arbitrary network fetch or database writes. Prompt filters and validation are defense in depth, not a full penetration test.
- The existing inline simulator CSP hash is retained/recomputed; scripts are self-hosted and network connections are limited to the exact VOICEAI backend and same-origin assets. GitHub Pages publishes only the static client. The separate Worker binds Workers AI, has observability disabled and does not store transcript/audio logs. Never commit OAuth credentials.
- Workers AI free-tier allocation and browser speech-provider availability are finite. The daily cap protects demo usage; no paid plan is activated. Provider list-price estimates are **not billed cost**, and missing provider usage is not assumed zero. CORS is not authentication.

## Tests and deployment

```sh
# Node 24 recommended
npm test
npm run build
# Static output: _site/
```

GitHub Actions runs offline regression/integration checks without any paid inference and publishes the static client to the existing GitHub Pages address after tests. The Worker is independently deployed from `backend/wrangler.jsonc`, using the free Workers AI binding and a bounded aggregate budget. Use scoped temporary authorization, revoke it after deployment, and never add a paid plan. The original simulator remains usable even if the live backend is unavailable.

## Evaluation methodology

Benchmarks must distinguish (1) the original scripted simulator, (2) offline mocked controller/stream/tool scenarios, (3) independently measured public audio ASR using a pinned local model, and (4) small actual hosted streaming text/tool sessions. A local Whisper WER/CER result is **not** the browser vendor's acoustic accuracy. Native browser audio start events are a synthesis-start proxy, not hardware acoustic measurements. Target end-to-speech P50 < 1.5 s, P95 < 2.5 s, and interruption < 250 ms are performance goals, not guarantees; report measurements and unavailable values separately.

## Measured benchmark results — December 29, 2026

### Real human-audio local ASR baseline (not deployed browser STT)

[Google FLEURS](https://huggingface.co/datasets/google/fleurs) CC BY 4.0 public test recordings: first 40 unique test-sentence IDs per language, 120 complete human-read utterances and 1,314.14 seconds of audio. Pinned Whisper tiny multilingual INT8 via faster-whisper/CTranslate2, local CPU, 4 inference threads, automatic language identification, FFmpeg decoding to 16 kHz mono. Not a microphone/browser speech-recognition model or business-domain audio. Audio is not committed; pinned dataset and model revisions, reference/hypothesis pairs and exact edit counts are in [speech-results.json](benchmark/speech-results.json). See [benchmark methodology and reproduction](benchmark/README.md).

| Language | n | WER | CER | STT P50 / P95 | Auto language ID |
|---|---:|---:|---:|---:|---:|
| English | 40 | 15.11% | 6.59% | 2.39s / 5.88s | 40/40 |
| Hindi | 40 | 138.62% | 135.94% | 2.03s / 4.70s | 35/40 |
| Odia | 40 | 222.88% | 162.95% | 4.09s / 9.44s | 0/40 |
| **Overall micro** | **120** | **123.20%** | **103.34%** | **2.90s / 7.67s** | **75/120** |

Word/character error rates are edit distance divided by reference word/character counts, micro-aggregated. Insertions can exceed 100%; no clamping or exclusions. The local tiny model had severe Hindi looping and **no dedicated Odia language token**, so Odia is an explicitly unsupported-language stress case. This baseline is unsuitable for dependable trilingual ASR and is not the app's native browser recognition service. Browser WER/CER and physical end-of-speech latency are not established by these measurements. Do not use this table as evidence of deployed speech accuracy.

### Real hosted streaming API: fixed fictional typed sample

12 pre-registered turns (English/Hindi/Odia), 11 complete genuine provider streams, 361 incremental visible deltas; one Hindi returns turn produced a provider empty-response error, with no fabricated reply or real action. The initial Worker route was still propagating; the measured sample began only after `/api/status` returned ready. No failed case was retried. See [hosted observations](benchmark/hosted-observations.json) and [fixed cases](benchmark/hosted-cases.json).

| Metric | Actual result |
|---|---:|
| Provider generation TTFT P50 / P95 (excludes planner) | 660 / 1,221 ms |
| Client first visible text P50 / P95 (planner + network) | 3,743 / 5,949 ms |
| Client full streamed response P50 / P95 | 4,104 / 6,062 ms |
| Exact tool/status match (completed streams) | 10/11 (90.91%) |
| Typed reference task proxy (completed streams) | 9/11 (81.82%); 9/12 attempted (75.00%) |
| Actual provider-reported usage | 7,656 tokens over 11 complete turns (696 mean) |
| Published token-rate cost estimate | $0.0017712 across 11 turns; $0.000161 mean per complete turn |

Tool selection is genuine GPT-OSS name-only structured planning with validated arguments and deterministic fallback, not native provider function-calling. The first general greeting routed to support although the pre-declared label was no tool. One Odia order response gave the correct dispatch status using a transliterated synonym absent from the frozen alias list; the strict proxy is unchanged. A human handoff reply was potentially ambiguous; the final client adds a localized authoritative demo-only notice before proposal speech. Confirmation never contacts a real human or makes a business transaction. The empty-response turn has unknown complete usage; no actual billed cost is asserted. A real continuous spoken conversation's total cost remains unmeasured; the table gives actual reported per-turn estimates for this typed sample.

The hosted client first-text and full-stream latencies do **not** meet the requested <1.5s/<2.5s voice targets as proxies; real end-of-speech-to-first-audible response remains unavailable. Provider-only TTFT excludes planner/network and cannot be substituted for the end-to-end target.

### Tool, controller, TTS and local load evaluation

- The deterministic router matched 78/90 [original cases](benchmark/tool-results-before-negation-fix.json) and 84/90 in the [December snapshot](benchmark/tool-results.json) after the negation fix. The six remaining mismatches involved rescheduling and unsupported order cancellation requests.
- On 1 January 2027, after the routing fixes, `npm run eval` matched all 90 existing typed cases across English, Hindi and Odia. This rerun measures regression coverage on known cases. It does not measure hosted LLM accuracy, speech recognition or real bookings. The dashboard retains the December measurements.
- Local controller: 100/100 synthetic VAD/abort/queued-TTS trials; measured cancellation dispatch P50 0.030 ms, P95 0.382 ms, maximum 1.351 ms. Synthetic energy threshold triggered at 128 ms for the test cadence. These are **not** physical barge-in detection, silence/acoustic cutoff, or provider termination acknowledgment.
- Local TTS: 20 actual English libflite synthesized responses, first 512 PCM bytes P50 364.465 ms/P95 608.994 ms including subprocess startup. No browser synthesis or hardware audibility inferred. Hindi/Odia local TTS results unavailable.
- Controlled loopback HTTP test, real Node timing with simulated provider delays: 24/24 complete at 4 concurrent, zero unexpected errors, 60.56 requests/s, completed P50 47.26ms/P95 152.53ms; first visible delta P50 28.35/P95 114.31ms. Stress 18 single-client requests: 6 complete, 12 expected 429; distributed 45 requests: 40 complete, 5 expected daily-cap 429; no unexpected errors. No load test hit the public Worker. [Raw results and reproduction](backend/tests/local-load-results.json).

## Reproduce results

```sh
npm test                  # frontend, Worker mocked streaming integration, simulator
npm run eval              # deterministic 90-case sandbox tool regression
npm run build             # public static artifacts only
python -m unittest discover -s benchmark -p 'test_metrics.py' -v
cd backend
npm ci
npm run build             # Worker dry-run, no inference or deployment
npm run load-test -- --out tests/local-load-results.json
```

The optional public-audio CPU benchmark requires approximately 1.5 GB of downloads and pinned local dependencies; see [benchmark README](benchmark/README.md). CI never downloads speech models or sends a live AI request. For a separately authorized small hosted sample use `python benchmark/hosted-stream.py --output results.json` then `python benchmark/summarize-hosted.py results.json`; standard public API, no keys, 13-second minimum spacing, no retry of failed cases. `--resume` continues at the next pre-registered ID after a provider failure without replacing its original record. It consumes free-tier inference quota; do not run as a public load test.

Official references: [Workers AI GPT-OSS stream and pricing](https://developers.cloudflare.com/workers-ai/models/gpt-oss-20b/), [Workers AI free-tier pricing](https://developers.cloudflare.com/workers-ai/platform/pricing/), [SQLite Durable Objects Free tier](https://developers.cloudflare.com/durable-objects/platform/pricing/), [Web Speech recognition](https://developer.mozilla.org/en-US/docs/Web/API/SpeechRecognition), [speech start event](https://developer.mozilla.org/en-US/docs/Web/API/SpeechSynthesisUtterance/start_event).

## Final production browser verification

The original Pages address was confirmed live at the content-versioned client release `735c446432d5a6c837a97df4ddf753bc91263579`; the deployed HTML, app and controller module bytes matched the tested sources. Worker version `6884a763-fd9a-4f5a-8e78-59a5c97182a3` is active; the temporary Cloudflare authorization was successfully revoked. GitHub PR #3 introduced the app, #4 corrected native browser `fetch` receiver binding discovered in live testing, and #5 content-versioned the module URLs to eliminate stale-browser cache reuse. All tested code updates passed GitHub Actions before merging. 41 Node tests and 4 independent speech-metric formula tests passed (45 total), plus the 90-case deterministic tool evaluation. npm audit reported zero known vulnerabilities in the pinned Worker development dependencies at the time of checking; this is not a formal security audit.

Final browser walkthrough using fictional inputs (separate from the 12-row hosted benchmark): two actual typed live streams completed, both tool selections model-validated. Order VA-1001 correctly reported packed/awaiting dispatch. Appointment tomorrow at 10:00 appeared as a proposal; explicitly clicking Confirm sandbox action recorded only a local fictional event. Tool trace and previous conversation persisted within the same tab. Provider TTFT 470 and 1,302 ms; client first text 2,614 and 2,390 ms; client stream total 2,672 and 2,505 ms. Complete provider token metadata covered **1,409 tokens** (960 input, 449 output; 4/4 AI calls). The **two-turn typed conversation** theoretical list-price cost was $0.0003267 (dashboard rounded to $0.000327); no actual bill or speech-provider cost inferred. The local confirmation added no model call.

Microphone consent gate passed: attempting Start before consent made no permission request, and an explicit-consent attempt in the remote cloud browser returned `NotFoundError` (no audio input device). Typed fallback remained functional. Enabling browser synthesis on the real streamed reply reported no installed or browser-provided matching `en-IN` voice. Thus physical microphone transcription, audible browser playback, true end-of-speech latency and acoustic interruption remain **not measured** in this testing environment. On a supported user device, choose the desired locale, check microphone/speech/AI consent, enable speech playback if a matching voice is available, then start the microphone. No physical timing was fabricated.

Actual production screenshots from the verified fictional browser session:

![Realtime voice studio](docs/screenshots/studio.jpg)

![Live streamed conversation and local sandbox confirmation](docs/screenshots/realtime.jpg)

![Measured language-wise speech benchmark and component provenance](docs/screenshots/benchmark.jpg)
