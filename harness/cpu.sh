#!/bin/bash
# cpu.sh <nhãn> [giây]: % một nhân của trang và của app trong harness, kèm các luồng nặng
A=$(pgrep -f 'lobbytest/driver.py' | head -1); W=$(pgrep -P $A -f WebKitWebProcess | head -1); S=${2:-10}
t() { awk '{print $14+$15}' /proc/$1/stat; }
th() { for f in /proc/$W/task/*/stat; do awk '{print $2, $14+$15}' $f; done 2>/dev/null | awk '{a[$1]+=$2} END {for (k in a) print k, a[k]}' | sort; }
th > /tmp/lobbytest/th0; w0=$(t $W); a0=$(t $A); sleep $S; th > /tmp/lobbytest/th1; w1=$(t $W); a1=$(t $A)
echo "$1: trang $(( (w1 - w0) / S ))%  app $(( (a1 - a0) / S ))%  [$(join /tmp/lobbytest/th0 /tmp/lobbytest/th1 | awk -v s=$S '{d=($3-$2)/s; if (d >= 1) printf "%s %d%% ", $1, d}')]"
