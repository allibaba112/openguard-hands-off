#!/usr/bin/env bash
# Build the Hands Off demo video from a portrait phone screen recording.
# Every segment: trim -> blur private regions -> optional speed-up -> phone framed on the app background -> caption + footer.
# Then: hook card + segments + end card, lo-fi bed (original track, docs/demo/hands-off-lofi.m4a), H.264/AAC 1080x1920 MP4.
# Usage: ./build_demo.sh <recording.mp4> <segments.tsv> <out.mp4>
# segments.tsv columns (tab separated): start end speed blur caption
#   blur = "-" or "x:y:w:h[,x:y:w:h...]" in the recording's own pixels; caption = text under the phone.
# Swap in a 0.2.0 recording later: write a new segments.tsv for it (and FOOTER="..." if needed) and run again.
set -euo pipefail
SRC=${1:?recording}; SEGS=${2:?segments.tsv}; OUT=${3:?out.mp4}
HERE=$(cd "$(dirname "$0")" && pwd)
WORK=${WORK:-$(mktemp -d)}
mkdir -p "$WORK"
MUSIC="$HERE/hands-off-lofi.m4a"
if [ ! -f "$MUSIC" ]; then MUSIC="$WORK/lofi.wav"; python3 "$HERE/make_lofi.py" "$MUSIC" 190; fi
IFS=x read -r SW SH < <(ffprobe -v error -select_streams v:0 -show_entries stream=width,height -of csv=p=0:s=x "$SRC")
PH=1560                                   # phone height on the 1080x1920 canvas
PW=$(( (SW * PH / SH) / 2 * 2 ))
PX=$(( (1080 - PW) / 2 ))
HOOK_S=${HOOK_S:-4.5}; END_S=${END_S:-5}

grep -v '^#' "$SEGS" | awk -F'\t' 'NF>=5 {printf "%02d\t%s\n", ++i, $5}' > "$WORK/captions.tsv"
FOOTER="${FOOTER:-}" python3 "$HERE/cards.py" "$WORK" "$WORK/captions.tsv" >/dev/null

ENC=(-c:v libx264 -preset medium -crf 19 -pix_fmt yuv420p -r 30 -an)
card() {
  local fo; fo=$(python3 -c "print($2-0.4)")
  ffmpeg -hide_banner -loglevel error -y -loop 1 -t "$2" -i "$1" -vf "fps=30,format=yuv420p,fade=t=in:st=0:d=0.4,fade=t=out:st=$fo:d=0.4" "${ENC[@]}" "$3"
}
card "$WORK/hook.png" "$HOOK_S" "$WORK/00.mp4"
echo "file '$WORK/00.mp4'" > "$WORK/list.txt"

i=0
while IFS=$'\t' read -r start end speed blur caption; do
  [[ -z "${start:-}" || "$start" == \#* ]] && continue
  i=$((i + 1)); n=$(printf %02d $i)
  chain="[0:v]fps=30,setsar=1[v0]"; last=v0; k=0
  if [ "$blur" != "-" ]; then
    IFS=',' read -ra boxes <<< "$blur"
    for b in "${boxes[@]}"; do
      IFS=':' read -r bx by bw bh <<< "$b"; k=$((k + 1))
      chain="$chain;[$last]split[a$k][b$k];[b$k]crop=$bw:$bh:$bx:$by,boxblur=30:3[c$k];[a$k][c$k]overlay=$bx:$by[v$k]"
      last=v$k
    done
  fi
  chain="$chain;[$last]setpts=(PTS-STARTPTS)/$speed,scale=$PW:$PH:flags=lanczos[ph]"
  chain="$chain;color=c=0x0B1020:s=1080x1920:r=30[bg];[bg][ph]overlay=$PX:60:shortest=1[f1];[f1][1:v]overlay=0:1625:shortest=1[f2];[f2][2:v]overlay=0:1862:shortest=1,format=yuv420p[out]"
  ffmpeg -hide_banner -loglevel error -y -ss "$start" -to "$end" -i "$SRC" -loop 1 -i "$WORK/cap-$n.png" -loop 1 -i "$WORK/footer.png" \
    -filter_complex "$chain" -map "[out]" "${ENC[@]}" "$WORK/$n.mp4" < /dev/null
  echo "file '$WORK/$n.mp4'" >> "$WORK/list.txt"
done < "$SEGS"

card "$WORK/end.png" "$END_S" "$WORK/99.mp4"
echo "file '$WORK/99.mp4'" >> "$WORK/list.txt"
ffmpeg -hide_banner -loglevel error -y -f concat -safe 0 -i "$WORK/list.txt" -c copy "$WORK/video.mp4"
DUR=$(ffprobe -v error -show_entries format=duration -of csv=p=0 "$WORK/video.mp4")
FADE=$(python3 -c "print(max(0, $DUR - 4))")
# The recording is silent: the lo-fi bed carries the video, fading in and out.
ffmpeg -hide_banner -loglevel error -y -i "$WORK/video.mp4" -i "$MUSIC" -filter_complex \
  "[1:a]atrim=0:$DUR,asetpts=PTS-STARTPTS,volume=-6dB,afade=t=in:st=0:d=2,afade=t=out:st=$FADE:d=4[a]" \
  -map 0:v -map "[a]" -c:v copy -c:a aac -b:a 160k -movflags +faststart -shortest "$OUT"
python3 -c "import sys; d=$DUR; print('wrote $OUT', round(d,1), 's'); sys.exit(0 if d <= 180 else 1)" || echo "warning: longer than 3:00" >&2
