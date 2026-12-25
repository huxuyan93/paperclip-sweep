#!/bin/bash
# Maintainer-only. Never install, change Gatekeeper, or upload a test build.
set -euo pipefail
export PATH=/usr/bin:/bin:/usr/sbin:/sbin
cd "$(dirname "$0")/.."
die() { echo "$*" >&2; exit 1; }
case "${1:-}" in
  --preflight) release=0 ;;
  --notarize) release=1 ;;
  *) die 'Usage: bash tools/release-mac.sh --preflight | --notarize' ;;
esac
[[ $# == 1 ]] || die 'Unexpected argument'
if (( release )); then
  [[ "${PC_IDENTITY:-}" == "Developer ID Application: "* ]] || die 'Set PC_IDENTITY to a Developer ID Application identity in Keychain.'
  [[ -n "${PC_PROFILE:-}" ]] || die 'Set PC_PROFILE to a notarytool Keychain profile name.'
fi
[[ $(uname -s) == Darwin ]] || die 'macOS required'
shasum -a 256 -c <<'SUMS'
33f3beb6a6e83395575d016dc09517f97c85889bcc28b4d1efaf60e93d02f45b  Paperclip.js
508cb1551ee9370bae148013127452af58f10cfb73b12d8c1242f443cfca9403  assets/Paperclip.icns
SUMS
if (( release )); then
  security find-identity -v -p codesigning | grep -F "\"$PC_IDENTITY\"" >/dev/null || die 'Valid signing identity and private key required'
  xcrun --find stapler >/dev/null
  xcrun notarytool history --keychain-profile "$PC_PROFILE" >/dev/null
fi
tmp=$(mktemp -d "${TMPDIR:-/tmp}/paperclip.XXXXXXXX")
mount="$tmp/mount"
mounted=0
detach() { hdiutil detach "$mount" >/dev/null && mounted=0; }
cleanup() {
  if (( mounted )); then detach || { echo "Unmount $mount before removing $tmp" >&2; return; }; fi
  rm -rf "$tmp"
}
trap cleanup EXIT
mkdir "$tmp/image" "$mount"
image="$tmp/image"
app="$image/Paperclip.app"
file=Paperclip-0.4.9-r2-notarized-macOS.dmg
dmg="$tmp/$file"
if (( ! release )); then dmg="$tmp/test-only.dmg"; fi

notarize() {
  local submission="$1" target="$2" result="$tmp/result.json"
  xcrun notarytool submit "$submission" --keychain-profile "$PC_PROFILE" --wait --output-format json > "$result" || { cat "$result" >&2; die 'Submission failed'; }
  cat "$result"
  [[ $(plutil -extract status raw "$result") == Accepted ]] || die 'Apple did not accept this submission. Check the submission ID.'
  xcrun stapler staple "$target"
  xcrun stapler validate "$target"
}
{ echo 'var PAPERCLIP_APP=true;'; cat Paperclip.js; } | osacompile -s -l JavaScript -o "$app"
plist="$app/Contents/Info.plist"
setkey() { plutil -replace "$1" -string "$2" "$plist"; }
setkey CFBundleIdentifier com.huxuyan93.paperclip-sweep
setkey CFBundleName Paperclip
setkey CFBundleDisplayName Paperclip
setkey CFBundleShortVersionString 0.4.9
setkey CFBundleVersion 51
setkey NSAppleEventsUsageDescription '回形针通过访达读取桌面图标，在结束收集时同步选区。'
setkey NSDesktopFolderUsageDescription '读取桌面文件，执行你确认的移动或移到废纸篓操作。'
plutil -replace LSUIElement -bool NO "$plist"
cp assets/Paperclip.icns "$app/Contents/Resources/applet.icns"
setkey CFBundleIconFile applet.icns
plutil -lint "$plist"
test -s "$app/Contents/Resources/Scripts/main.scpt"
lipo "$app/Contents/MacOS/$(plutil -extract CFBundleExecutable raw "$plist")" -verify_arch arm64 x86_64
cat > "$tmp/rights.plist" <<'PLIST'
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
<key>com.apple.security.automation.apple-events</key><true/>
</dict></plist>
PLIST
if (( release )); then
  signer=(--sign "$PC_IDENTITY" --timestamp)
else
  signer=(--sign -)
fi
codesign --force "${signer[@]}" --options runtime --entitlements "$tmp/rights.plist" "$app"
codesign --verify --strict --deep --verbose=2 "$app"
codesign -dv --verbose=4 "$app" 2>"$tmp/signature"
grep -E 'flags=.*runtime' "$tmp/signature"
codesign -d --entitlements - --xml "$app" >"$tmp/check.plist"
plutil -lint "$tmp/check.plist"
[[ $(/usr/libexec/PlistBuddy -c 'Print :com.apple.security.automation.apple-events' "$tmp/check.plist") == true ]]
if (( release )); then
  grep -Fx "Authority=$PC_IDENTITY" "$tmp/signature"
  grep '^Timestamp=' "$tmp/signature"
  ditto -c -k --keepParent "$app" "$tmp/app.zip"
  notarize "$tmp/app.zip" "$app"
  spctl --assess --type execute --verbose=4 "$app"
fi
ln -s /Applications "$image/Applications"
for sample in '01 行程.txt' '素材/02 海岸.txt' '素材/03 日落.txt' '素材/子目录/04 远山.txt'; do
  mkdir -p "$image/回形针练习/$(dirname "$sample")"
  cp "回形针练习/$sample" "$image/回形针练习/$sample"
done
cat > "$image/安装与试用.txt" <<'HELP'
先将 Paperclip 拖到「应用程序」，如有同名应用请先核对版本并保留已有文件。
将「回形针练习」复制到桌面空闲位置，不要覆盖同名文件。推出映像，从「应用程序」启动。
由你决定是否授权访问访达和桌面。请用练习副本试用，确认整理会移动真实文件。
如系统报告异常，请暂停并核对发布页。https://github.com/huxuyan93/paperclip-sweep/releases
HELP
hdiutil create -volname 'Paperclip 0.4.9 R2' -fs HFS+ -srcfolder "$image" -format UDZO "$dmg"
if (( release )); then
  codesign --force "${signer[@]}" --identifier com.huxuyan93.paperclip-sweep.disk "$dmg"
  notarize "$dmg" "$dmg"
  codesign --verify --verbose=2 "$dmg"
  spctl --assess --type open --context context:primary-signature --verbose=4 "$dmg"
fi
hdiutil verify "$dmg"
hdiutil attach -readonly -nobrowse -mountpoint "$mount" "$dmg"
mounted=1
test "$(readlink "$mount/Applications")" = /Applications
test -f "$mount/回形针练习/01 行程.txt"
ditto "$mount/Paperclip.app" "$tmp/check.app"
detach
codesign --verify --deep --strict --verbose=2 "$tmp/check.app"
cmp assets/Paperclip.icns "$tmp/check.app/Contents/Resources/applet.icns"
if (( ! release )); then
  echo 'Preflight passed. No Apple submission, no distributable, no release.'
  exit 0
fi
xcrun stapler validate "$tmp/check.app"
spctl --assess --type execute --verbose=4 "$tmp/check.app"
out=$(mktemp -d "$PWD/Paperclip-release.XXXXXXXX")
cp "$dmg" "$out/$file"
cd "$out"
shasum -a 256 "$file" | tee "$file.sha256"
shasum -a 256 -c "$file.sha256"
echo "Local release candidate verified: $out"
