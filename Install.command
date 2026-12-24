#!/bin/zsh -f
set -eu
cd "${0:A:h}"
if [[ "$(/usr/bin/uname -s)" != Darwin ]]; then
    print -u2 "回形针需要在 macOS 上运行。"
    exit 1
fi
if [[ ! -f Paperclip.js || ! -f build-local.zsh ]]; then
    print -u2 '请先解压完整文件夹，保留安装脚本和 Paperclip.js 在同一目录。'
    exit 1
fi
print -r -- '正在本机创建 Paperclip 0.4.9，不覆盖旧版本。启动后进入完整版。'
/bin/zsh -f ./build-local.zsh < ./Paperclip.js
