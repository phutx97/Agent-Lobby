#!/bin/bash
# up.sh                  bật shell headless 1600x1000 + app test (đang chạy thì giữ nguyên), hiện cửa sổ
# up.sh --restart        chạy lại riêng app (nạp lại code Python), giữ shell
# LOBBY_SRC=<dir> up.sh --restart   chạy app từ thư mục khác (mặc định: ~/agent-lobby)
T=/tmp/lobbytest
APPS=$T/home/.local/share
mkdir -p $APPS/applications $APPS/icons/hicolor/scalable/apps $T/run $T/data $T/cache
chmod 700 $T/run
[ -f $APPS/applications/vn.agentlobby.App.desktop ] || printf '[Desktop Entry]\nType=Application\nName=Agent Lobby\nExec=/bin/true\nIcon=vn.agentlobby.App\n' > $APPS/applications/vn.agentlobby.App.desktop
cp -n "$HOME/.local/share/agent-lobby/icons/vn.agentlobby.App.svg" $APPS/icons/hicolor/scalable/apps/ 2>/dev/null

# alive <pidfile> <chuỗi phải có trong cmdline>: chống nhầm pid bị dùng lại
alive() { local p; p=$(cat "$1" 2>/dev/null); [ -n "$p" ] && [ -r /proc/$p/cmdline ] && tr '\0' ' ' < /proc/$p/cmdline | grep -q -- "$2"; }
bus() { DBUS_SESSION_BUS_ADDRESS="$(cat $T/bus)" gdbus call --session --timeout 5 "$@"; }

if ! alive $T/shell.pid lobby-0 || [ ! -S $T/run/lobby-0 ]; then
  $T/down.sh >/dev/null 2>&1
  setsid nohup dbus-run-session -- $T/shell.sh > $T/shell.log 2>&1 < /dev/null &
  for _ in $(seq 100); do
    [ -S $T/run/lobby-0 ] && [ -s $T/bus ] && $T/ev.sh '1' 2>/dev/null | grep -q '^(true' && break
    sleep 0.2
  done
  [ -S $T/run/lobby-0 ] || { echo 'ERROR: shell headless không lên'; tail -5 $T/shell.log; exit 1; }
fi

if [ "$1" = --restart ] && alive $T/app.pid $T/driver.py; then
  kill "$(cat $T/app.pid)"
  for _ in $(seq 50); do alive $T/app.pid $T/driver.py || break; sleep 0.1; done
fi
if ! alive $T/app.pid $T/driver.py; then
  rm -f $T/app.pid
  setsid nohup $T/app.sh > $T/app.log 2>&1 < /dev/null &
  child=$!
  for _ in $(seq 100); do
    # chờ cả pid của bản mới: ngay sau khi tắt bản cũ, tên D-Bus vẫn còn chủ cũ trong tích tắc
    alive $T/app.pid $T/driver.py && bus -d org.freedesktop.DBus -o /org/freedesktop/DBus -m org.freedesktop.DBus.NameHasOwner vn.agentlobby.App 2>/dev/null | grep -q true && break
    kill -0 $child 2>/dev/null || break
    sleep 0.1
  done
  alive $T/app.pid $T/driver.py || { echo 'ERROR: app không lên (code Python trong LOBBY_SRC hỏng?)'; tail -15 $T/app.log; exit 1; }
fi

for _ in 1 2 3; do bus -d vn.agentlobby.App -o /vn/agentlobby/App -m org.gtk.Application.Activate "{}" >/dev/null 2>&1 && break; done
for _ in $(seq 50); do
  $T/ev.sh "global.get_window_actors().some(a=>a.meta_window.title=='Agent Lobby')" | grep -q "'true'" && break
  sleep 0.1
done
$T/ev.sh 'Main.overview.hide(); 1' >/dev/null
echo "OK shell=$(cat $T/shell.pid) app=$(cat $T/app.pid) src=$(tr '\0' '\n' < /proc/$(cat $T/app.pid)/environ | sed -n 's/^LOBBY_SRC=//p')"
