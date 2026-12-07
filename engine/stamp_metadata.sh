#!/bin/sh
# Stamp ownership metadata into an MP4 without re-encoding (proof of authorship if a
# re-upload ever needs a copyright claim). Called by final_mix.sh.
# Usage: stamp_metadata.sh <in.mp4> <out.mp4> ["Video title"]
# Channel details come from the environment (set by the autopilot from the theme):
#   BRAND_NAME (e.g. "My Channel")   BRAND_URL (e.g. "youtube.com/@mychannel")
IN="$1"; OUT="$2"; TITLE="${3:-}"
NAME="${BRAND_NAME:-Unknown channel}"; URL="${BRAND_URL:-}"
NOW=$(date -u +%Y-%m-%dT%H:%M:%SZ); YEAR=$(date -u +%Y)
ffmpeg -y -loglevel error -i "$IN" -map 0 -c copy -movflags +faststart+use_metadata_tags \
  -metadata title="$TITLE" -metadata artist="$NAME" -metadata album_artist="$NAME" \
  -metadata copyright="(c) $YEAR $NAME${URL:+ ($URL)}. All rights reserved." \
  -metadata comment="Original work by $NAME. Code-drawn animation, synthesized sound." \
  -metadata creation_time="$NOW" "$OUT"
