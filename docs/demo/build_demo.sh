#!/usr/bin/env bash
# Build the Hands Off demo video from portrait phone screen recordings.
# Every segment: trim -> cover/blur private regions -> optional speed change -> phone framed on the app background -> caption + footer.
# Then: hook + segments + end card, lo-fi bed (original track, docs/demo/hands-off-lofi.m4a), H.264/AAC 1080x1920 MP4.
#
# Old form (0.1.2):  ./build_demo.sh <recording.mp4> <segments.tsv> <out.mp4>
#   segments.tsv columns (tab separated): start end speed blur caption
#   blur = "-" or "x:y:w:h[,x:y:w:h...]" in the recording's own pixels; caption = text under the phone.
#   Hook = title card (HOOK_S seconds, default 4.5); end card END_S seconds (default 5).
#
# New form (0.2.1, several recordings):  ./build_demo.sh <segments.tsv> <out.mp4>
#   segments.tsv columns: kind src start end speed masks caption
#   kind = hook (a 2 s clip of the recording with a big caption), seg, end (end card; src/start/end/speed/masks = "-")
#   src  = recording path, relative to this folder or absolute
#   masks = "-" or ";"-separated, in the recording's own pixels:
#     blur:x:y:w:h              strong blur
#     box:x:y:w:h:RRGGBB        solid cover
#     pill:x:y:w:h              solid cover in the status-bar colour sampled next to the box (hides the recording pill)
#     optionally "@t0-t1" at the end of a mask: only while the SOURCE time is within t0..t1 seconds
#   Cards: CARDS=v2 selects the 0.2.1 hook/end cards in cards.py. FOOTER sets the footer text.
set -euo pipefail
HERE=$(cd "$(dirname "$0")" && pwd)
if [ $# -eq 3 ]; then SRC=$1; SEGS=$2; OUT=$3; MODE=v1
elif [ $# -eq 2 ]; then SEGS=$1; OUT=$2; MODE=v2
else echo "usage: $0 <recording.mp4> <segments.tsv> <out.mp4> | $0 <segments.tsv> <out.mp4>" >&2; exit 1; fi
WORK=${WORK:-$(mktemp -d)}
mkdir -p "$WORK"
MUSIC="$HERE/hands-off-lofi.m4a"
if [ ! -f "$MUSIC" ]; then MUSIC="$WORK/lofi.wav"; python3 "$HERE/make_lofi.py" "$MUSIC" 190; fi
PH=1560                                   # phone height on the 1080x1920 canvas
HOOK_S=${HOOK_S:-4.5}; END_S=${END_S:-5}
ENC=(-c:v libx264 -preset medium -crf 19 -pix_fmt yuv420p -r 30 -an)

if [ $MODE = v1 ]; then CARDS=${CARDS:-v1}; else CARDS=${CARDS:-v2}; fi
export CARDS

# Normalise the table to: kind src start end speed masks caption
: > "$WORK/norm.tsv"
if [ $MODE = v1 ]; then
  while IFS=$'\t' read -r start end speed blur caption; do
    [[ -z "${start:-}" || "$start" == \#* ]] && continue
    m="-"; if [ "$blur" != "-" ]; then m=$(echo "$blur" | tr ',' '\n' | sed 's/^/blur:/' | paste -sd';'); fi
    printf 'seg\t%s\t%s\t%s\t%s\t%s\t%s\n' "$SRC" "$start" "$end" "$speed" "$m" "$caption" >> "$WORK/norm.tsv"
  done < "$SEGS"
else
  SEGD=$(cd "$(dirname "$SEGS")" && pwd)
  while IFS=$'\t' read -r kind src start end speed masks caption; do
    [[ -z "${kind:-}" || "$kind" == \#* ]] && continue
    [[ "$src" != /* && "$src" != "-" ]] && src="$SEGD/$src"
    printf '%s\t%s\t%s\t%s\t%s\t%s\t%s\n' "$kind" "$src" "$start" "$end" "$speed" "$masks" "$caption" >> "$WORK/norm.tsv"
  done < "$SEGS"
fi

awk -F'\t' '$1!="end" {printf "%02d\t%s\n", ++i, $7}' "$WORK/norm.tsv" > "$WORK/captions.tsv"
FOOTER="${FOOTER:-}" python3 "$HERE/cards.py" "$WORK" "$WORK/captions.tsv" >/dev/null

card() {
  local fo; fo=$(python3 -c "print($2-0.4)")
  ffmpeg -hide_banner -loglevel error -y -loop 1 -t "$2" -i "$1" -vf "fps=30,format=yuv420p,fade=t=in:st=0:d=0.4,fade=t=out:st=$fo:d=0.4" "${ENC[@]}" "$3"
}

# masks -> ffmpeg filter chain operating on [v0]; result label in $RESULT
mask_chain() {  # $1 masks, $2 source start (for @ ranges)
  local masks=$1 s0=$2 k=0 last=v0 m kind rest en box col
  chain="[0:v]fps=30,setsar=1[v0]"
  if [ "$masks" != "-" ] && [ -n "$masks" ]; then
    IFS=';' read -ra ms <<< "$masks"
    for m in "${ms[@]}"; do
      en=""
      if [[ "$m" == *@* ]]; then
        rng=${m##*@}; m=${m%@*}
        en=":enable='between(t+($s0),${rng%-*},${rng#*-})'"
      fi
      kind=${m%%:*}; rest=${m#*:}
      IFS=':' read -r bx by bw bh col <<< "$rest"
      k=$((k+1))
      case $kind in
        blur) chain="$chain;[$last]split[a$k][b$k];[b$k]crop=$bw:$bh:$bx:$by,boxblur=30:3[c$k];[a$k][c$k]overlay=$bx:$by$en[v$k]";;
        box)  chain="$chain;[$last]drawbox=x=$bx:y=$by:w=$bw:h=$bh:color=0x${col}:t=fill$en[v$k]";;
        pill) chain="$chain;[$last]split[a$k][b$k];[b$k]crop=$bw:$bh:4:2,scale=1:1,scale=$bw:$bh:flags=neighbor[c$k];[a$k][c$k]overlay=$bx:$by$en[v$k]";;
        *) echo "bad mask: $m" >&2; exit 1;;
      esac
      last=v$k
    done
  fi
  RESULT=$last
}

echo "file '$WORK/00.mp4'" > "$WORK/list.txt"
if [ $MODE = v1 ]; then card "$WORK/hook.png" "$HOOK_S" "$WORK/00.mp4"; HAVE_HOOK=1; else HAVE_HOOK=0; : > "$WORK/list.txt"; fi

i=0
while IFS=$'\t' read -r kind src start end speed masks caption; do
  i=$((i + 1)); n=$(printf %02d $i)
  if [ "$kind" = end ]; then
    card "$WORK/end.png" "${speed:-$END_S}" "$WORK/e$n.mp4"
    echo "file '$WORK/e$n.mp4'" >> "$WORK/list.txt"; continue
  fi
  IFS=x read -r SW SH < <(ffprobe -v error -select_streams v:0 -show_entries stream=width,height -of csv=p=0:s=x "$src")
  PW=$(( (SW * PH / SH) / 2 * 2 )); PX=$(( (1080 - PW) / 2 ))
  mask_chain "$masks" "$start"
  if [ "$kind" = hook ]; then
    # Full-bleed: the recording scaled to the canvas width, shifted up so the notification sits in the upper half, big caption below.
    HW=1080; HH=$(( SH * HW / SW ))
    chain="$chain;[$RESULT]scale=$HW:$HH:flags=lanczos,crop=1080:1920:0:${HOOK_CROP_Y:-0}[ph];[ph][1:v]overlay=0:0:shortest=1,fps=30,format=yuv420p[out]"
    ffmpeg -hide_banner -loglevel error -y -ss "$start" -to "$end" -i "$src" -loop 1 -i "$WORK/hookclip-$n.png" \
      -filter_complex "$chain" -map "[out]" -t "$(python3 -c "print(($end-$start)/$speed)")" "${ENC[@]}" "$WORK/$n.mp4" < /dev/null
  else
    chain="$chain;[$RESULT]setpts=(PTS-STARTPTS)/$speed,scale=$PW:$PH:flags=lanczos[ph]"
    chain="$chain;color=c=0x0B1020:s=1080x1920:r=30[bg];[bg][ph]overlay=$PX:60:shortest=1[f1];[f1][1:v]overlay=0:1625:shortest=1[f2];[f2][2:v]overlay=0:1862:shortest=1,format=yuv420p[out]"
    ffmpeg -hide_banner -loglevel error -y -ss "$start" -to "$end" -i "$src" -loop 1 -i "$WORK/cap-$n.png" -loop 1 -i "$WORK/footer.png" \
      -filter_complex "$chain" -map "[out]" "${ENC[@]}" "$WORK/$n.mp4" < /dev/null
  fi
  echo "file '$WORK/$n.mp4'" >> "$WORK/list.txt"
done < "$WORK/norm.tsv"

if [ $MODE = v1 ]; then card "$WORK/end.png" "$END_S" "$WORK/99.mp4"; echo "file '$WORK/99.mp4'" >> "$WORK/list.txt"; fi
ffmpeg -hide_banner -loglevel error -y -f concat -safe 0 -i "$WORK/list.txt" -c copy "$WORK/video.mp4"
DUR=$(ffprobe -v error -show_entries format=duration -of csv=p=0 "$WORK/video.mp4")
FADE=$(python3 -c "print(max(0, $DUR - 4))")
# The recording is silent: the lo-fi bed carries the video, fading in and out.
ffmpeg -hide_banner -loglevel error -y -i "$WORK/video.mp4" -i "$MUSIC" -filter_complex \
  "[1:a]atrim=0:$DUR,asetpts=PTS-STARTPTS,volume=-6dB,afade=t=in:st=0:d=2,afade=t=out:st=$FADE:d=4[a]" \
  -map 0:v -map "[a]" -c:v copy -c:a aac -b:a 160k -movflags +faststart -shortest "$OUT"
python3 -c "import sys; d=$DUR; print('wrote $OUT', round(d,1), 's'); sys.exit(0 if d <= 180 else 1)" || echo "warning: longer than 3:00" >&2
