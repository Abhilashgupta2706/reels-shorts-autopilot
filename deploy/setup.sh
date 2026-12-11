#!/usr/bin/env bash
# One-time setup on a free Ubuntu server (Oracle Cloud Always Free, ARM or x86).
# Run from the project folder:  bash deploy/setup.sh
# Keep your channel's settings in a separate folder?  AGP_HOME=/path/to/my-channel bash deploy/setup.sh
set -euo pipefail
cd "$(dirname "$0")/.."

echo "== system packages"
sudo apt-get update -y
sudo apt-get install -y ffmpeg python3-pip python3-venv zip curl git
if ! command -v node >/dev/null || [ "$(node -p 'process.versions.node.split(".")[0]')" -lt 20 ]; then
  curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash - && sudo apt-get install -y nodejs
fi

echo "== python: renderer, sound, voices"
python3 -m venv .venv
. .venv/bin/activate
pip install -q playwright numpy scipy piper-tts kokoro-onnx soundfile
python -m playwright install --with-deps chromium

echo "== free local voice (Piper)"
mkdir -p voices
V=en_US-hfc_male-medium
B=https://huggingface.co/rhasspy/piper-voices/resolve/main/en/en_US/hfc_male/medium
[ -f voices/$V.onnx ] || { curl -fsSL -o voices/$V.onnx $B/$V.onnx; curl -fsSL -o voices/$V.onnx.json $B/$V.onnx.json; curl -fsSL -o voices/$V.MODEL_CARD $B/MODEL_CARD || true; }
echo "   check voices/$V.MODEL_CARD for the licence before monetising"

echo "== free local voice (Kokoro-82M, Apache-2.0: more natural than Piper; the engine uses it when voice.order lists it)"
K=https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0
[ -f voices/kokoro-v1.0.onnx ] || curl -fsSL -o voices/kokoro-v1.0.onnx $K/kokoro-v1.0.onnx
[ -f voices/voices-v1.0.bin ] || curl -fsSL -o voices/voices-v1.0.bin $K/voices-v1.0.bin

echo "== node packages + Claude Code"
npm install --no-audit --no-fund
sudo npm install -g @anthropic-ai/claude-code
echo "   then run:  claude   (log in with your Claude account once)"

echo "== optional: local model with Ollama (backup brain, needs ~6 GB RAM free)"
read -r -p "Install Ollama + qwen3:8b? [y/N] " a
if [[ "$a" =~ ^[Yy]$ ]]; then curl -fsSL https://ollama.com/install.sh | sh; ollama pull qwen3:8b; fi

echo "== services (daily job at 06:30 local time, comments every 3 h)"
DIR=$(pwd); U=$(whoami); HOME_DIR=$(cd "${AGP_HOME:-$DIR}" && pwd)
for f in deploy/reels-shorts-autopilot-daily.service deploy/reels-shorts-autopilot-comments.service; do
  sed -e "s#__DIR__#$DIR#g" -e "s#__USER__#$U#g" -e "s#__HOME__#$HOME_DIR#g" "$f" | sudo tee /etc/systemd/system/$(basename "$f") >/dev/null
done
sudo cp deploy/reels-shorts-autopilot-daily.timer deploy/reels-shorts-autopilot-comments.timer /etc/systemd/system/
sudo timedatectl set-timezone "${TZ_NAME:-Asia/Kolkata}"   # timers run in this zone
sudo systemctl daemon-reload
sudo systemctl enable --now reels-shorts-autopilot-daily.timer reels-shorts-autopilot-comments.timer
echo "Done. Settings + data folder: $HOME_DIR (config.yaml, .env, themes/, queue/, state/)."
echo "Test:  AGP_HOME=$HOME_DIR npm run produce -- examples/spec-example.json"
