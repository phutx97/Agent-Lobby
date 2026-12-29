#!/bin/bash
# shot.sh <out.png>      chụp cả màn hình ảo 1600x1000
# shot.sh <out.png> -w   chụp rồi cắt đúng cửa sổ Agent Lobby
T=/tmp/lobbytest
out=$(realpath -m -- "${1:?shot.sh <out.png> [-w]}")
DBUS_SESSION_BUS_ADDRESS="$(cat $T/bus)" gdbus call --session -d org.gnome.Shell.Screenshot -o /org/gnome/Shell/Screenshot \
  -m org.gnome.Shell.Screenshot.Screenshot false false "$out" >/dev/null || exit 1
if [ "$2" = -w ]; then
  rect=$($T/ev.sh "let r=global.get_window_actors().map(a=>a.meta_window).find(w=>w.title=='Agent Lobby').get_frame_rect(); [r.x,r.y,r.width,r.height].join(' ')" | sed -nE "s/.*'\"?([0-9 -]+)\"?'.*/\1/p")
  [ -n "$rect" ] || { echo 'ERROR: không thấy cửa sổ Agent Lobby' >&2; exit 1; }
  python3 -c 'import sys; from PIL import Image
x, y, w, h = map(int, sys.argv[2:6]); im = Image.open(sys.argv[1]); im.crop((x, y, x + w, y + h)).save(sys.argv[1])' "$out" $rect
fi
echo "$out"
