#!/bin/zsh
cd "${0:A:h}" || exit 1
export PATH="$HOME/.nvm/versions/node/v24.18.0/bin:$PATH"
url=http://127.0.0.1:8787
if town_status=$(curl --silent --fail --max-time 2 "$url/setup/status"); then
  if [[ "$town_status" != *'"voiceApi":true'* ]]; then
    echo '8787 仍由旧版拾光城服务占用。请在原服务终端按 Ctrl+C 停止它，再运行这个启动脚本。'
    exit 1
  fi
  open "$url"
  exit
fi
if ! node -e 'require("node:sqlite")' 2>/dev/null; then
  echo "请使用支持 node:sqlite 的 Node.js 24。"
  exit 1
fi
(sleep 1; open "$url") &
exec node server.mjs
