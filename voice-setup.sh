#!/bin/bash
# Cài bộ nhận giọng nói tiếng Việt, chạy tại máy. Chạy lại thì không tải lại. Gỡ: rm -rf ~/.local/share/agent-lobby-voice
set -euo pipefail
SRC=$(cd "$(dirname "$0")" && pwd)
DIR=$HOME/.local/share/agent-lobby-voice
PY=/usr/bin/python3 # đúng bản Python chạy app
VERSION=2.0.4
MODEL=sherpa-onnx-zipformer-vi-int8-2025-04-20
URL=https://github.com/k2-fsa/sherpa-onnx/releases/download/asr-models/$MODEL.tar.bz2
SHA256=48d0fdc9b3515eb9b00c4dfec2883207ee5ebe5c95b1959e7afce87fc3391938 # từ checksum.txt của cùng bản phát hành

mkdir -p "$DIR"
TMP=$(mktemp -d "$DIR/tmp-XXXXXX")
trap 'rm -rf "$TMP"' EXIT

if [ ! -d "$DIR/site/sherpa_onnx-$VERSION.dist-info" ]; then
  rm -rf "$DIR/site"
  TMPDIR=$TMP $PY -m pip install --target "$TMP/site" --no-cache-dir --only-binary :all: "sherpa-onnx==$VERSION"
  mv "$TMP/site" "$DIR/site"
fi

if [ ! -f "$DIR/model/tokens.txt" ]; then
  curl -L --fail -o "$TMP/model.tar.bz2" "$URL"
  echo "$SHA256  $TMP/model.tar.bz2" | sha256sum -c --quiet
  mkdir "$TMP/model"
  tar -xjf "$TMP/model.tar.bz2" -C "$TMP/model" --strip-components=1
  rm -rf "$DIR/model"
  mv "$TMP/model" "$DIR/model"
fi

echo 'Chép thử một file mẫu:'
PYTHONPATH=$DIR/site $PY "$SRC/voice_stt.py" "$DIR/model/test_wavs/0.wav"
