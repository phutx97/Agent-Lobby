#!/bin/bash
# down.sh   tắt app test và shell headless. Không đụng service agent-lobby thật.
T=/tmp/lobbytest
pid=$(cat $T/app.pid 2>/dev/null)
if [ -n "$pid" ] && tr '\0' ' ' < /proc/$pid/cmdline 2>/dev/null | grep -q -- "$T/driver.py"; then kill "$pid"; fi
sid=$(cat $T/shell.sid 2>/dev/null)
# chỉ dọn khi trong session đó còn đúng tiến trình của harness (chống nhầm sid bị dùng lại)
if [ -n "$sid" ] && pgrep -s "$sid" -f '[l]obby-0|[l]obbytest' >/dev/null; then
  pkill -TERM -s "$sid"
  sleep 0.7
  pkill -KILL -s "$sid"
fi
rm -f $T/app.pid $T/shell.pid $T/shell.sid $T/bus $T/run/lobby-0 $T/run/lobby-0.lock
echo down
