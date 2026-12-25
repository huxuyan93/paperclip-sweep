<p align="center">
  <img src="assets/logo.png" width="116" height="116" alt="回形针夹住两张风景照片">
</p>
<h1 align="center">Paperclip Sweep · 回形针</h1>
<p align="center"><strong>从桌面一路选到子文件夹，按空格一起整理。</strong></p>
<p align="center"><strong><a href="https://github.com/huxuyan93/paperclip-sweep/releases/download/v0.4.9-beta/Paperclip-0.4.9-r2-guide-macOS.dmg">下载 Mac 版 · 0.4.9 Beta R2（DMG）</a></strong> &nbsp; · &nbsp; <a href="https://paperclip-start.huxuyan93.chatgpt.site/#install">图解安装</a> &nbsp; · &nbsp; <a href="#让-ai-帮我安装">让 AI 帮我安装</a> &nbsp; · &nbsp; <a href="#快捷键">快捷键</a></p>
<p align="center"><sub>Apple 芯片与 Intel · 下载后拖到「应用程序」 · 测试版未经 Apple 公证，首次启动可能被拦截</sub></p>
<p align="center"><strong>打不开 Paperclip？ <a href="https://paperclip-start.huxuyan93.chatgpt.site/#open">查看图示，前往 Mac 设置</a></strong> &nbsp; · &nbsp; <a href="https://paperclip-start.huxuyan93.chatgpt.site/#access">已打开，无法选择文件</a></p>

<p align="center">
  <img src="assets/sweep.gif" width="880" alt="沿曲线选中桌面文件，点掉行程单，保留 3 张照片。双击进入相机导入添加 1 张，再进入第二天添加 2 张。在子文件夹按空格，把 6 张照片一起移入旅行照片。">
</p>
<p align="center"><sub>操作示意动画 · 19 秒循环 · <a href="assets/sweep.mp4">查看高清 MP4</a></sub></p>

## 第一次划选

**3 个位置，整理一次。** 演示里先从桌面选出 3 张照片，在「相机导入」加 1 张，再到它的子文件夹「第二天」加 2 张。回形针上的数字从 3 变成 4，再变成 6。

1. **划过要收集的文件。** 按住鼠标左键拖动，经过的文件会叠到回形针上。松手后选区保留，可以分几笔选完。
2. **把多选的去掉。** 再点一下已选文件，或按住 <kbd>⌥ Option</kbd> 划过多个已选项。角标显示还剩多少项。
3. **进文件夹接着选。** 双击未选中的文件夹，之前选中的文件会保留。再双击子文件夹，继续划选。
4. **在子文件夹按空格整理。** 不用回桌面，直接在鼠标旁选择新建文件夹、移入已有文件夹或移到废纸篓。核对名称、目标位置和清单，确认后才会移动文件。

> **第一次试用建议用副本。** 从桌面划选开始。安装版会操作真实文件，想只看效果，可展开「开发者选项」了解源码只读模式。

## 安装与试用

**已安装旧版？** R2 修复了文件夹标题、文件名和操作提示偏右的问题。先退出旧版，再安装下方的 R2。开始收集时，底部会显示「回形针 0.4.9 R2」。

1. **[下载 Mac 版 DMG](https://github.com/huxuyan93/paperclip-sweep/releases/download/v0.4.9-beta/Paperclip-0.4.9-r2-guide-macOS.dmg)**，双击打开。普通安装不需要 ZIP、终端或 `Install.command`。
2. **把 Paperclip 拖到 Applications（应用程序）。** 如果旧版正在收集，先从菜单栏退出。已有同名应用时先核对版本，别直接覆盖。可以把镜像里的「回形针练习」复制到桌面，避免覆盖同名文件夹。
3. **从「应用程序」打开 Paperclip。** 如果打不开，双击镜像里的「00 打不开？双击这里.html」，或[直接查看引导](https://paperclip-start.huxuyan93.chatgpt.site/#open)。用完后推出镜像。启动后按需授权[访达与桌面](https://paperclip-start.huxuyan93.chatgpt.site/#access)。看到回形针光标就能划选。只有菜单栏图标时，点「开始收集」。

**试一下**　先用单屏并关闭桌面叠放。试着划过练习文件，松手按空格，按 Esc 收起，右键结束本轮。确认整理会移动真实文件，请先用副本。

### 首次打开被拦截

**[打开图解引导，跳转至 Mac「隐私与安全性」](https://paperclip-start.huxuyan93.chatgpt.site/#open)** · 已安装 R2 的用户无需重装。按钮仅尝试打开系统设置，授权由你决定。

> **「无法打开 Paperclip，因为 Apple 无法检查其是否包含恶意软件」**
> 此版本只有临时签名，未经 Apple 公证。看到「此软件需要更新」也可能是同一条提示。重新下载相同版本不会改变签名状态。

1. 点「好」或「完成」。确认打开的是「应用程序」里的 **Paperclip**。若提示的是 `Install.command`，请停止运行脚本，改用上面的 DMG。
2. 先核对[发布来源](https://github.com/huxuyan93/paperclip-sweep/releases/tag/v0.4.9-beta)与[文件校验值](INSTALL-AI.md#核对目标和来源)。校验一致只说明文件与发布版本相符。若不确定是否信任，请不要打开，可以先[看演示](assets/sweep.mp4)。
3. 仅在确认可信、文件未被修改且愿意为这份应用单独授权时，打开 **系统设置 → 隐私与安全性 → 安全性**，找到 Paperclip 旁的「仍要打开」，按提示确认。按钮通常在尝试打开后一小时内可用。超过一小时可从「应用程序」重新打开一次，再回到设置查看。

**若提示软件有害、已损坏、被移入废纸篓或受管理员限制，请停止安装。** 不要关闭系统安全保护。公司管理的设备请联系管理员。[Apple 官方说明](https://support.apple.com/zh-cn/102445)

### 让 AI 帮我安装

把下面这句话复制给能操作你这台 Mac 的 AI。只有网页访问权限的助手可以提供下载链接，无法代装。

```text
请在这台 Mac 上安装回形针 Paperclip Sweep 0.4.9 Beta R2 并启动，按 https://github.com/huxuyan93/paperclip-sweep/blob/main/INSTALL-AI.md 核对 DMG 和安装结果。保留已有应用和文件。遇到系统批准或隐私授权请停下让我操作。
```

[AI 安装步骤与 SHA-256 校验](INSTALL-AI.md) · [发布记录与源码](https://github.com/huxuyan93/paperclip-sweep/releases/tag/v0.4.9-beta)

<details>
<summary>开发者选项 · 用源码试用只读模式</summary>

从发布页下载源码 ZIP，完整解压并检查源码。退出已运行的回形针，在包含 `Paperclip.js` 的文件夹内打开终端，运行以下命令。只读模式仅预览整理操作，右键结束本轮。

```sh
/usr/bin/osascript -l JavaScript Paperclip.js compat once
```

</details>

## 到文件夹里继续选

双击桌面上的「回形针练习」，选中「01 行程.txt」。再双击「素材」，划过「02 海岸.txt」和「03 日落.txt」。角标应该显示 **3**。按空格展开整理控件。

0.4.9 使用工具内的文件夹视图。按 Esc 可逐层返回。确认清单时想减选，请先取消，再点掉多选的文件。

## 快捷键

| 想做什么 | 桌面上的操作 |
| --- | --- |
| 追加文件 | 松开后继续划，或单击文件 |
| 减少选择 | 再点一次，或按住 <kbd>⌥</kbd> 划过 |
| 打开文件夹 | 双击未选中的文件夹，或指向它按 <kbd>F</kbd> |
| 打开或收起整理控件 | <kbd>空格</kbd> |
| 清空本轮选区 | <kbd>⌘</kbd> + <kbd>⇧</kbd> + <kbd>A</kbd> |
| 撤销选择或整理 | <kbd>⌘</kbd> + <kbd>Z</kbd>，优先撤销选择 |
| 结束本轮 | 收起控件后点右键。要重新开始，点程序坞图标或菜单栏的「开始收集」 |

## 文件与权限

- **移动范围**　新文件夹建在桌面。暂不支持跨磁盘移动、链接或合并同名文件。移到废纸篓时，文件夹内的内容也会一起移动。
- **撤销范围**　只保留本轮历史。退出、超时或进程中断后，请在访达中检查源目录、目标目录或废纸篓。
- **本机处理**　通过访达读取桌面图标和选区，缩略图在本地生成。
- **兼容性**　请使用单屏并关闭桌面叠放。iCloud 桌面、外接卷和不同 macOS 版本仍需进一步验证。

<details>
<summary>开发与反馈</summary>

程序使用 JXA 和 AppKit。日常使用无需 Node.js。开发时使用 Node.js 24，编辑 `tools/app.js` 后运行以下命令重新生成并测试 `Paperclip.js`。

```sh
npm ci
npm run build
npm test
```

[维护者签名与公证指南](RELEASE-MAC.md) · [Mac 测试清单](docs/MAC-TESTS.md) · [反馈问题](https://github.com/huxuyan93/paperclip-sweep/issues/new)

提交问题时请附版本号和操作步骤，并遮盖截图、日志中的文件名和个人路径。

</details>
