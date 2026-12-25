# 在 Mac 上安装回形针

适用于用户已请求安装的 Mac 本机。公开版为 **0.4.9 Beta R2**，同时包含 Apple 芯片和 Intel 架构。这个版本只有临时签名，**未经 Apple 开发者 ID 签名或公证**。校验值用于比对文件，无法替代 Apple 公证。

## 核对目标和来源

如果用户已复制 R2，启动却提示「无法检查」，请先提供[首次打开图解](https://paperclip-start.huxuyan93.chatgpt.site/#open)，不要反复下载或覆盖安装。新版镜像内还有「00 打不开？双击这里.html」离线指引。

- 先确认能操作用户的目标 Mac。不要把远端工作区、浏览器的下载目录当成用户的应用程序目录。没有本机访问权时，给出[下载链接](https://github.com/huxuyan93/paperclip-sweep/releases/download/v0.4.9-beta/Paperclip-0.4.9-r2-guide-macOS.dmg)和[手动安装步骤](https://github.com/huxuyan93/paperclip-sweep#安装与试用)，注明尚未安装。
- [原始发布页](https://github.com/huxuyan93/paperclip-sweep/releases/tag/v0.4.9-beta) · [下载 Paperclip-0.4.9-r2-guide-macOS.dmg](https://github.com/huxuyan93/paperclip-sweep/releases/download/v0.4.9-beta/Paperclip-0.4.9-r2-guide-macOS.dmg) · [构建检查](https://github.com/huxuyan93/paperclip-sweep/actions/runs/51741072064)
- 只下载这个 DMG。不要用 Latest 推断预发布版本，不要选源码 ZIP 或运行安装脚本。优先用系统浏览器下载，保留下载文件的安全属性。
- SHA-256 为 `1967e7b7c43017788fe78524e89d173eb3a59a7c0096db1fc6018ae29dc2b383`。对本机实际下载的文件运行以下只读检查，示例路径按实际文件名调整。若来源、摘要或磁盘映像校验不符，立即停止。

```sh
dmg="$HOME/Downloads/Paperclip-0.4.9-r2-guide-macOS.dmg"
printf '%s  %s\n' '1967e7b7c43017788fe78524e89d173eb3a59a7c0096db1fc6018ae29dc2b383' "$dmg" | /usr/bin/shasum -a 256 -c - && /usr/bin/hdiutil verify "$dmg"
```

旧包核对（仅用于已下载的原 R2，应用同为构建 50）：原文件名 Paperclip-0.4.9-r2-macOS.dmg，SHA-256 为 f29880d669be9a6e681d20daa98853d2063bc24ac7a8e19f446a645a3f0fc052。核对旧包时需同时替换上方命令中的文件名和对应摘要，二者不能混用。

## 安装与启动

1. 在访达查看 `/Applications` 和 `~/Applications`。核对版本和构建号，旧版 0.4.9（49）仍有文字偏移问题。若同一份 R2（50）已经正确安装，跳到启动步骤。若有同名文件、不同版本、正在运行的旧版或其他来源的应用，先告知用户，保留原件和进行中的操作，不自动退出、删除、降级或替换。
2. 用访达打开校验过的 DMG，将其中的 `Paperclip.app` 拖到「应用程序」。若没有写入权限，可用个人「应用程序」目录。无需提升权限。完成后推出本次打开的磁盘映像。不要直接启动映像里的应用，不要改动用户桌面。
3. 对安装到本机的副本检查以下四项。若装在个人目录，替换第一行路径。版本应为 `0.4.9`，构建号应为 `50`，标识应为 `com.huxuyan93.paperclip-sweep`，签名完整性验证应通过。如不符合，请停止并报告。

```sh
app="/Applications/Paperclip.app"
/usr/bin/plutil -extract CFBundleShortVersionString raw "$app/Contents/Info.plist"
/usr/bin/plutil -extract CFBundleVersion raw "$app/Contents/Info.plist"
/usr/bin/plutil -extract CFBundleIdentifier raw "$app/Contents/Info.plist"
/usr/bin/codesign --verify --deep --strict --verbose=2 "$app"
```

4. 从安装位置正常打开应用。若 macOS 提示「无法检查其是否包含恶意软件」或「无法验证开发者」，报告「已复制，启动被系统拦截」，暂停并给出[带设置按钮的首次打开指引](https://paperclip-start.huxuyan93.chatgpt.site/#open)，由用户本人判断是否信任并按 [Apple 说明](https://support.apple.com/zh-cn/102445)批准这一份应用。不得代点「仍要打开」。出现有害软件、文件损坏、设备管理限制时停止。不得删除隔离属性、关闭系统安全功能、重新签名或改用脚本绕过提示。
5. 启动后如遇访达或桌面权限问题，提供[访达与桌面指引](https://paperclip-start.huxuyan93.chatgpt.site/#access)。首次控制访达和访问桌面的授权由用户选择。不得代点授权、索取密码或操作真实文件来测试。若有多块屏幕，先告知目前只支持单屏。
6. 向用户分别报告校验、安装路径、启动和待授权状态。能看到回形针光标或菜单栏「回形针」入口才算已启动。只有菜单栏入口时，提示用户点「开始收集」。提示用户先在练习副本上划选，空格打开整理，右键结束。不确定启动状态时请写「已复制，启动待确认」。
