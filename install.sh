#!/bin/bash
# Cài Agent Lobby cho user hiện tại. Gỡ: ./install.sh --remove
set -euo pipefail
SRC=$(cd "$(dirname "$0")" && pwd)
APP=$HOME/.local/share/agent-lobby
UNITS=$HOME/.config/systemd/user
DESKTOP=$HOME/.local/share/applications/vn.agentlobby.App.desktop
ICON=$HOME/.local/share/icons/hicolor/scalable/apps/vn.agentlobby.App.svg

systemctl --user disable --now agent-lobby.path 2>/dev/null || true
systemctl --user stop agent-lobby.service 2>/dev/null || true

if [ "${1:-}" = --remove ]; then
  rm -f "$UNITS/agent-lobby.path" "$UNITS/agent-lobby.service" "$DESKTOP" "$ICON"
  rm -rf "$APP" "$HOME/.local/state/agent-lobby" "$HOME/.config/agent-lobby"
  systemctl --user daemon-reload
  echo 'Đã gỡ Agent Lobby.'
  exit
fi

mkdir -p "$APP" "$UNITS" "$(dirname "$DESKTOP")" "$(dirname "$ICON")"
cp -r "$SRC/agent_lobby.py" "$SRC/agents.py" "$SRC/voice.py" "$SRC/voice_stt.py" "$SRC/voice-setup.sh" "$SRC/ui" "$SRC/icons" "$APP/"
cp "$SRC/icons/vn.agentlobby.App.svg" "$ICON"

cat > "$DESKTOP" <<EOF
[Desktop Entry]
Type=Application
Name=Agent Lobby
Comment=Phòng làm việc của các agent AI
Exec=/usr/bin/python3 $APP/agent_lobby.py
Icon=vn.agentlobby.App
Categories=Development;
StartupNotify=true
EOF

cat > "$UNITS/agent-lobby.service" <<EOF
[Unit]
Description=Agent Lobby
After=graphical-session.target
PartOf=graphical-session.target

[Service]
Type=dbus
BusName=vn.agentlobby.App
ExecStart=/usr/bin/python3 $APP/agent_lobby.py --background
Restart=on-failure
EOF

# Claude Code ghi vào thư mục này mỗi khi một session mở hoặc đổi trạng thái
cat > "$UNITS/agent-lobby.path" <<EOF
[Unit]
Description=Bật Agent Lobby khi có session agent chạy
After=graphical-session.target
PartOf=graphical-session.target

[Path]
PathModified=%h/.claude/sessions

[Install]
WantedBy=graphical-session.target
EOF

update-desktop-database "$(dirname "$DESKTOP")" 2>/dev/null || true
systemctl --user daemon-reload
systemctl --user enable --now agent-lobby.path
systemctl --user start agent-lobby.service
echo 'Đã cài. Click icon người ngồi bàn trên thanh trên cùng để vào phòng.'
