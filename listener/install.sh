#!/usr/bin/env bash
# BYP Listener installer for Chromebook (Linux / Debian).
# Run:  curl -fsSL https://raw.githubusercontent.com/exebyp-rgb/byp-me/main/listener/install.sh | bash
set -e
ask() { local v; read -r -p "$1" v </dev/tty; printf '%s' "$v"; }

echo "== 1/4 Системні пакети"
sudo apt-get update -qq
sudo apt-get install -y -qq git curl ca-certificates >/dev/null

echo "== 2/4 Node.js 22"
if ! command -v node >/dev/null || [ "$(node -p 'process.versions.node.split(".")[0]')" -lt 20 ]; then
  curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash - >/dev/null
  sudo apt-get install -y -qq nodejs >/dev/null
fi
echo "node $(node -v)"

echo "== 3/4 Код BYP"
if [ -d "$HOME/byp-me/.git" ]; then git -C "$HOME/byp-me" pull -q; else git clone -q https://github.com/exebyp-rgb/byp-me.git "$HOME/byp-me"; fi
cd "$HOME/byp-me/listener"
npm install --silent --no-audit --no-fund

echo "== 4/4 Налаштування"
if [ -f .env ]; then
  echo ".env вже є — залишаю як є (змінити: nano ~/byp-me/listener/.env)"
else
  TOKEN=$(ask "LISTENER_TOKEN (вставте токен, Ctrl+Shift+V): ")
  TT=$(ask "TikTok акаунт без @ (Enter — пропустити): ")
  YTK=$(ask "YouTube API key (Enter — пропустити): ")
  YTC=""
  [ -n "$YTK" ] && YTC=$(ask "YouTube channel id (UC...): ")
  cat > .env <<EOF
BYP_URL=https://byp.me
BYP_HOST=vic
LISTENER_TOKEN=${TOKEN}
TIKTOK_USER=${TT#@}
YT_API_KEY=${YTK}
YT_CHANNEL_ID=${YTC}
YT_VIDEO_ID=
YT_POLL_MS=8000
SHOW_ALL=0
EOF
  chmod 600 .env
fi

# short command to start: byp
grep -q "alias byp=" "$HOME/.bashrc" 2>/dev/null || echo "alias byp='cd ~/byp-me/listener && git -C ~/byp-me pull -q; npm start'" >> "$HOME/.bashrc"

echo
echo "Готово. Запуск перед ефіром: відкрийте новий Термінал і наберіть  byp"
