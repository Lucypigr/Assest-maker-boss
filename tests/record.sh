#!/bin/bash
set -euo pipefail
mkdir -p .work/clips
for x in fire ice bolt stack; do
  ffmpeg -nostdin -loglevel error -y -i evidence/$x.webm -vf 'fps=5,scale=152:152,tile=10x1' -frames:v 1 .work/clips/$x.jpg
done
montage .work/clips/{fire,ice,bolt,stack}.jpg -tile 1x -geometry +0+0 evidence/vfx-samples.jpg
ffmpeg -nostdin -loglevel error -y -i evidence/fire.webm -i evidence/ice.webm -i evidence/bolt.webm -i evidence/stack.webm -filter_complex '[0:v]fps=24[a];[1:v]fps=24[b];[2:v]fps=24[c];[3:v]fps=24[d];[a][b][c][d]concat=n=4:v=1:a=0,format=yuv420p' -movflags +faststart -threads 2 evidence/skills.mp4
