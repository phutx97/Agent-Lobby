#!/bin/bash
# js.sh '<code>'        chạy JS trong trang lobby, in giá trị biểu thức cuối (JSON)
# js.sh -f file.js      chạy cả file
# js.sh -a '<thân hàm async>'   chờ được Promise: js.sh -a 'await sleep(500); return agents.length'
# Thoát 1 nếu JS ném lỗi (dòng in ra bắt đầu bằng "ERROR: "), 2 nếu app chưa chạy, 3 nếu quá giờ.
T=/tmp/lobbytest
exec 9>$T/js.lock
flock 9
mark=@
[ "$1" = -a ] && { mark='~'; shift; }
if [ "$1" = -f ]; then cp -- "$2" $T/in.js || exit 2; else printf '%s' "$1" > $T/in.js; fi
rm -f $T/out.txt
DBUS_SESSION_BUS_ADDRESS="$(cat $T/bus 2>/dev/null)" gdbus call --session -d vn.agentlobby.App -o /vn/agentlobby/App \
  -m org.gtk.Actions.Activate js "[<'$mark$T/in.js'>]" "{}" >/dev/null 2>$T/js.err ||
  { echo "ERROR: app chưa chạy, gọi up.sh. $(head -c 200 $T/js.err)" >&2; exit 2; }
for _ in $(seq 300); do [ -f $T/out.txt ] && break; sleep 0.05; done
[ -f $T/out.txt ] || { echo 'ERROR: quá 15 giây chưa có kết quả' >&2; exit 3; }
cat $T/out.txt
echo
! grep -q '^ERROR: ' $T/out.txt
