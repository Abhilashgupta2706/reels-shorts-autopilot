#!/bin/sh
# Final mix: narration 100 %, sound effects 40 %, original beat bed ducked under the voice.
# Usage: final_mix.sh <silent_video.mp4> <voice audio|none> <sfx.wav> <bed.wav> <out.mp4> ["Video title"]
# The bed sits ~20 dB under the voice and is side-chain ducked a further ~6 dB while words are spoken.
V="$1"; VOICE="$2"; SFX="$3"; BED="$4"; OUT="$5"; TITLE="${6:-}"; W=$(mktemp -d)
DUR=$(ffprobe -v error -show_entries format=duration -of csv=p=0 "$V")
if [ "$VOICE" = "none" ]; then ffmpeg -y -loglevel error -f lavfi -i anullsrc=r=48000:cl=stereo -t "$DUR" "$W/voice.wav"
else ffmpeg -y -loglevel error -i "$VOICE" -af "highpass=f=70,loudnorm=I=-16:TP=-2:LRA=9,aresample=48000" -ac 2 -ar 48000 "$W/voice.wav"; fi
ffmpeg -y -loglevel error -i "$SFX" -af "loudnorm=I=-16:TP=-2:LRA=15,aresample=48000,volume=0.4" -ac 2 -ar 48000 "$W/sfx.wav"
ffmpeg -y -loglevel error -i "$BED" -af "loudnorm=I=-34:TP=-8:LRA=7,aresample=48000" -ac 2 -ar 48000 "$W/bed.wav"
ffmpeg -y -loglevel error -i "$W/voice.wav" -i "$W/sfx.wav" -i "$W/bed.wav" -filter_complex \
  "[0:a]asplit=2[v][key];[2:a][key]sidechaincompress=threshold=0.02:ratio=4:attack=15:release=280[bd];[v][1:a][bd]amix=inputs=3:duration=longest:normalize=0,apad,atrim=0:$DUR,alimiter=limit=0.84:level=false" -ar 48000 "$W/mix.wav"
ffmpeg -y -loglevel error -i "$V" -i "$W/mix.wav" -map 0:v -map 1:a -c:v copy -c:a aac -b:a 192k -shortest -movflags +faststart "$W/out.mp4"
sh "$(dirname "$0")/stamp_metadata.sh" "$W/out.mp4" "$OUT" "$TITLE"
ffprobe -v error -show_entries format=duration,size -of compact "$OUT"
rm -rf "$W"
