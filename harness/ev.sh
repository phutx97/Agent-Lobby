#!/bin/bash
# ev.sh '<js của GNOME Shell>'   chạy trong shell headless, in (true, 'kết quả')
DBUS_SESSION_BUS_ADDRESS="$(cat /tmp/lobbytest/bus)" gdbus call --session --timeout 10 -d org.gnome.Shell -o /org/gnome/Shell -m org.gnome.Shell.Eval "$1"
