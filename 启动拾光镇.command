#!/bin/zsh
cd "${0:A:h}" || exit 1
export PATH="$HOME/.nvm/versions/node/v24.18.0/bin:$PATH"
url=http://127.0.0.1:8787
if curl --silent --fail "$url/" | grep -q '拾光镇'; then
  open "$url"
  exit
fi
if ! node -e 'require("node:sqlite")' 2>/dev/null; then
  echo "请使用支持 node:sqlite 的 Node.js 24。"
  exit 1
fi
(sleep 1; open "$url") &
exec node server.mjs
