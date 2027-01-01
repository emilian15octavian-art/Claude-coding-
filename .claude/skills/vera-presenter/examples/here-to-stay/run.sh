cd /tmp/claude-0/s/165840792153/scratchpad/vera/lips
T=$HOME/.local/share/toolbelt/latentsync; M=$T/models; Q=/workspace/claude-coding-/.claude/skills/vera-presenter/scripts
G=/tmp/claude-0/-workspace-claude-coding-/f2d0ceb4-0ebd-5106-9bf9-d50693b7ed7d/tasks/bb8aa3nm2.output
for i in $(seq 150); do grep -q "^GATE" $G && break; sleep 10; done
# name first_frame last_frame base_start
while read n a b s; do [ -s $n.ok ] && continue
 ffmpeg -v error -y -i ../voice/final48.wav -af "atrim=start_sample=$((a*2000)):end_sample=$((b*2000)),asetpts=N/SR/TB" -ar 16000 $n.wav
 date +"$n start %T"; $T/v/bin/python $Q/relip.py $T/LatentSync $M/sync/latentsync_unet.pt $M/pose/dw-ll_ucoco_384.onnx $M/vae $M/whisper ../master/clean.mp4 $n.wav $n.mp4 --start $s --steps 8 </dev/null > $n.log 2>&1 && date +%T > $n.ok || { echo "$n FAILED"; tail -3 $n.log; }
done <<P
v1 0 49 0
v4 846 984 0.05
v3 557 751 30.0
v2 76 473 20.85
v5 1069 1421 22.4
P
date +"all done %T"
