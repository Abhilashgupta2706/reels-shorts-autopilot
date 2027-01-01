#!/bin/sh
# Encode rendered frames (jpg or png) into a silent H.264 MP4.
# Usage: encode_video.sh <frames_dir> <out.mp4> [fps] [start_number] [frame_count]
# start_number + frame_count encode only that run of frames (the engine renders long videos in chunks and encodes each chunk on its own).
FR="$1"; OUT="$2"; FPS="${3:-30}"; START="${4:-0}"; COUNT="${5:-}"
# JPEG frames are full range. FFmpeg 7+ keeps that (6 converted it), and a dark navy background then reads as luma 17 = "black bars" to QC and
# players that ignore the flag. So always convert to limited (tv) range, the normal range for H.264.
EXT=jpg; [ -f "$FR/f$(printf %05d "$START").png" ] && EXT=png
ffmpeg -y -loglevel error -framerate "$FPS" -start_number "$START" -i "$FR/f%05d.$EXT" ${COUNT:+-frames:v "$COUNT"} -c:v libx264 -preset medium -crf 18 \
  -vf scale=out_range=tv -pix_fmt yuv420p -color_range tv -r "$FPS" -movflags +faststart "$OUT" && \
ffprobe -v error -show_entries format=duration -of csv=p=0 "$OUT"
