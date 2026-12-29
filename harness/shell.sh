#!/bin/bash
# Chạy trong dbus-run-session (up.sh gọi). GNOME Shell headless riêng, không đụng phiên thật.
T=/tmp/lobbytest
export HOME=$T/home XDG_RUNTIME_DIR=$T/run XDG_CONFIG_HOME=$T/home/.config XDG_DATA_HOME=$T/home/.local/share
export XDG_CURRENT_DESKTOP=ubuntu:GNOME XDG_SESSION_TYPE=wayland GNOME_SHELL_SESSION_MODE=ubuntu
export XDG_DATA_DIRS=/usr/share/ubuntu:/usr/local/share:/usr/share PATH=/usr/bin:/bin
unset LD_LIBRARY_PATH DISPLAY WAYLAND_DISPLAY GSETTINGS_SCHEMA_DIR
echo $$ > $T/shell.pid
ps -o sid= -p $$ | tr -d ' ' > $T/shell.sid
gsettings set org.gnome.shell enabled-extensions "['ubuntu-appindicators@ubuntu.com']"
gsettings set org.gnome.shell welcome-dialog-last-shown-version '99'
# không hiện banner thông báo đè lên ảnh chụp (thông báo vẫn vào khay)
gsettings set org.gnome.desktop.notifications show-banners false
echo "$DBUS_SESSION_BUS_ADDRESS" > $T/bus
exec gnome-shell --headless --wayland --unsafe-mode --wayland-display=lobby-0 --virtual-monitor 1600x1000
