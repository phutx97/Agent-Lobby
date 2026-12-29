#!/bin/bash
# Chạy app test trong shell headless. State, settings, localStorage đều nằm trong /tmp/lobbytest.
T=/tmp/lobbytest
exec env -i HOME="$HOME" USER="$USER" LANG=vi_VN.UTF-8 PATH=/usr/bin:/bin PYTHONDONTWRITEBYTECODE=1 \
  XDG_RUNTIME_DIR="/run/user/$(id -u)" XDG_CURRENT_DESKTOP=ubuntu:GNOME \
  XDG_DATA_DIRS=$T/home/.local/share:/usr/share XDG_DATA_HOME=$T/data XDG_CACHE_HOME=$T/cache \
  DBUS_SESSION_BUS_ADDRESS="$(cat $T/bus)" WAYLAND_DISPLAY=$T/run/lobby-0 GDK_BACKEND=wayland \
  AGENT_LOBBY_STATE=$T/desks.json LOBBY_SRC="${LOBBY_SRC:-$HOME/agent-lobby}" AGENT_LOBBY_MIC="${AGENT_LOBBY_MIC:-}" \
  LOBBY_PICK="${LOBBY_PICK:-}" LOBBY_ALLOW_ADD="${LOBBY_ALLOW_ADD:-}" LOBBY_ALLOW_LAUNCH="${LOBBY_ALLOW_LAUNCH:-}" \
  /usr/bin/python3 $T/driver.py "$@"
