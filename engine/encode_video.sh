#!/bin/sh
# Encode rendered frames (jpg or png) into a silent H.264 MP4.
# Usage: encode_video.sh <frames_dir> <out.mp4> [fps]
FR="$1"; OUT="$2"; FPS="${3:-30}"
EXT=jpg; [ -f "$FR/f00000.png" ] && EXT=png
ffmpeg -y -loglevel error -framerate "$FPS" -i "$FR/f%05d.$EXT" -c:v libx264 -preset medium -crf 18 \
  -pix_fmt yuv420p -r "$FPS" -movflags +faststart "$OUT" && \
ffprobe -v error -show_entries format=duration -of csv=p=0 "$OUT"
