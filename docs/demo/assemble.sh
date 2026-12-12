#!/usr/bin/env bash
# Assemble the Hands Off demo: clips (any size) -> 1080x1920 30 fps, joined in name order, lo-fi bed ducked under an optional voice-over.
# Usage: ./assemble.sh <clips-dir> <out.mp4> [voice.wav|voice.m4a]
set -euo pipefail
CLIPS=${1:?clips dir}
OUT=${2:?output mp4}
VOICE=${3:-}
HERE=$(cd "$(dirname "$0")" && pwd)
MUSIC="$HERE/hands-off-lofi.m4a"
[ -f "$MUSIC" ] || MUSIC="$HERE/hands-off-lofi.wav"
if [ ! -f "$MUSIC" ]; then
  MUSIC="$HERE/hands-off-lofi.wav"
  python3 "$HERE/make_lofi.py" "$MUSIC" 190
fi
TMP=$(mktemp -d)
trap 'rm -rf "$TMP"' EXIT

shopt -s nullglob
i=0
for f in "$CLIPS"/*.mp4 "$CLIPS"/*.mov "$CLIPS"/*.webm; do
  i=$((i + 1))
  # Fit inside 1080x1920, pad with the app background colour, constant 30 fps, no audio from the clip.
  ffmpeg -hide_banner -loglevel error -y -i "$f" -an \
    -vf "scale=1080:1920:force_original_aspect_ratio=decrease,pad=1080:1920:(ow-iw)/2:(oh-ih)/2:color=0x0B1020,fps=30,format=yuv420p,setsar=1" \
    -c:v libx264 -preset medium -crf 20 "$TMP/$(printf %02d $i).mp4"
  echo "file '$TMP/$(printf %02d $i).mp4'" >> "$TMP/list.txt"
done
[ "$i" -gt 0 ] || { echo "no clips in $CLIPS" >&2; exit 1; }
ffmpeg -hide_banner -loglevel error -y -f concat -safe 0 -i "$TMP/list.txt" -c copy "$TMP/video.mp4"
DUR=$(ffprobe -v error -show_entries format=duration -of csv=p=0 "$TMP/video.mp4")
FADE_START=$(python3 -c "print(max(0, $DUR - 4))")

if [ -n "$VOICE" ]; then
  # Music at -20 dB, then side-chain compressed by the voice so it dips whenever someone speaks.
  ffmpeg -hide_banner -loglevel error -y -i "$TMP/video.mp4" -i "$MUSIC" -i "$VOICE" -filter_complex \
    "[1:a]atrim=0:$DUR,volume=-20dB,afade=t=out:st=$FADE_START:d=4[m];[2:a]aresample=44100,apad,atrim=0:$DUR,asplit=2[v][vk];[m][vk]sidechaincompress=threshold=0.03:ratio=6:attack=20:release=400[md];[md][v]amix=inputs=2:duration=first:normalize=0,alimiter=limit=0.9[a]" \
    -map 0:v -map "[a]" -c:v copy -c:a aac -b:a 160k -movflags +faststart -shortest "$OUT"
else
  ffmpeg -hide_banner -loglevel error -y -i "$TMP/video.mp4" -i "$MUSIC" -filter_complex \
    "[1:a]atrim=0:$DUR,volume=-14dB,afade=t=out:st=$FADE_START:d=4[a]" \
    -map 0:v -map "[a]" -c:v copy -c:a aac -b:a 160k -movflags +faststart -shortest "$OUT"
fi
SIZE=$(stat -c %s "$OUT")
echo "wrote $OUT ($(printf %.1f "$DUR") s, $((SIZE / 1024 / 1024)) MB)"
python3 -c "import sys; sys.exit(0 if $DUR <= 180 else 1)" || echo "warning: longer than 3:00" >&2
