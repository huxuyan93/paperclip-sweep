#!/bin/zsh -f
# Build a new per-user app from verified source. Do not overwrite another copy.
set -e
set -o pipefail
base="$HOME/Applications"
name="Paperclip 0.4.9.app"
dst="$base/$name"
if [[ -e "$dst" || -L "$dst" ]]; then
    print -r -- "已有同名应用，未覆盖。请在访达中打开 $dst"
    exit 1
fi
/bin/mkdir -p "$base"
stage=$(/usr/bin/mktemp -d "$base/.paperclip.XXXXXXXX")
app="$stage/$name"
{ print -r -- "var PAPERCLIP_APP=true;"; /bin/cat; } | /usr/bin/osacompile -s -l JavaScript -o "$app"
plist="$app/Contents/Info.plist"
/usr/bin/plutil -replace CFBundleIdentifier -string "local.paperclip.sweep.v049" "$plist"
/usr/bin/plutil -replace NSAppleEventsUsageDescription -string "回形针需要读取访达桌面图标，并在你结束收集时同步选区。" "$plist"
/usr/bin/plutil -replace NSDesktopFolderUsageDescription -string "读取桌面项目并执行你确认的文件整理。" "$plist"
/usr/bin/plutil -replace LSUIElement -bool NO "$plist"
/usr/bin/plutil -replace CFBundleShortVersionString -string "0.4.9" "$plist"
/usr/bin/plutil -replace CFBundleVersion -string "49" "$plist"
/usr/bin/codesign --force --sign - "$app"
/usr/bin/codesign --verify "$app"
/bin/mv -n "$app" "$base/"
/bin/rmdir "$stage"
print -r -- "已创建 $dst。以后可以直接双击这个 App。"
/usr/bin/open "$dst"
