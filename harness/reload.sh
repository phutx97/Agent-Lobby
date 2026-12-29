#!/bin/bash
# reload.sh          nạp lại UI từ đĩa (bỏ cache), chờ trang xong, rồi nạp demo.js
# reload.sh --real   nạp lại nhưng để phòng thật (không demo)
# In kèm dòng console/lỗi JS mới trong app.log. Đổi code Python thì dùng: up.sh --restart && reload.sh
T=/tmp/lobbytest
$T/js.sh 'window.__old = 1' >/dev/null || exit 1
lines=$(wc -l < $T/app.log)
DBUS_SESSION_BUS_ADDRESS="$(cat $T/bus)" gdbus call --session -d vn.agentlobby.App -o /vn/agentlobby/App \
  -m org.gtk.Actions.Activate reload "[]" "{}" >/dev/null || exit 1
state=; ok=
for _ in $(seq 60); do
  sleep 0.1
  state=$($T/js.sh "typeof __old + ':' + document.readyState + ':' + typeof lobby + ':' + (typeof settings === 'object' ? Object.keys(settings).length : 0)" 2>/dev/null)
  case "$state" in '"undefined:complete:object:0"') ;; '"undefined:complete:object:'*) ok=1; break ;; esac
done
news() { tail -n +$((lines + 1)) $T/app.log | grep -v '^$' | head -20; }
if [ -z "$ok" ]; then
  echo "ERROR: trang chưa sẵn sàng sau 6 giây, trạng thái $state (app.js hỏng?)" >&2
  news >&2
  exit 1
fi
[ "$1" = --real ] || $T/js.sh -f $T/demo.js >/dev/null || { echo 'ERROR: demo.js lỗi' >&2; cat $T/out.txt >&2; news >&2; exit 1; }
sleep 0.3
news
echo "reloaded${1:+ (phòng thật)}"
