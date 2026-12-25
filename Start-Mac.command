#!/bin/sh
cd "$(dirname "$0")" || exit 1
command -v node >/dev/null || { echo "请先安装 Node.js：https://nodejs.org/"; read -r _; exit 1; }
node server/preview.cjs --open
