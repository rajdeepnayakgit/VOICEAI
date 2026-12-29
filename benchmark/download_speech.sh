#!/usr/bin/env bash
# Public, licensed human speech; no paid access or account needed.
# Takes ~1.4 GB datasets + 75 MB model; downloads outside repository by default.
set -euo pipefail
dir="${1:-/tmp/voiceai-audio}"
mkdir -p "$dir/model"
data_rev="3dfbbb3b3cfb7d48550c24defda9876bbb73f8ac"
model_rev="d90ca5fe260221311c53c58e660288d3deb8d356"
for config in en_us hi_in or_in; do
  curl -fL --retry 1 "https://huggingface.co/datasets/google/fleurs/resolve/$data_rev/$config/test-00000-of-00001.parquet" -o "$dir/$config.parquet.part"
  mv "$dir/$config.parquet.part" "$dir/$config.parquet"
done
for file in config.json model.bin tokenizer.json vocabulary.txt; do
  curl -fL --retry 1 "https://huggingface.co/Systran/faster-whisper-tiny/resolve/$model_rev/$file" -o "$dir/model/$file.part"
  mv "$dir/model/$file.part" "$dir/model/$file"
done
sha256sum "$dir"/*.parquet "$dir/model/model.bin"
