# Mac 发布者指南

本页只供维护者使用。下载和试用请看[安装说明](README.md#安装与试用)。

目前发布的 0.4.9 Beta R2（构建 50）使用临时签名，未经 Apple 公证。下述流程用同一份 R2 应用代码构建独立的候选版本（构建 51）。现有 DMG 不会自动获得公证。

## 预检

在装有完整 Xcode 的 Mac 上，从仓库根目录运行以下命令。

```bash
bash tools/release-mac.sh --preflight
```

[GitHub 的预检](https://github.com/huxuyan93/paperclip-sweep/actions/workflows/mac-preflight.yml)也会运行此命令。它检查固定版本的脚本和图标、通用架构、增强运行时、访问访达所需的 Apple 事件权限、磁盘映像和复制后的应用。临时产物用完即清理。预检成功不代表 Apple 已接受提交。

## 首次配置

1. 在自己的 Mac 上登录开发者账号。加入 [Apple Developer Program](https://developer.apple.com/programs/enroll/)，通过 Xcode 的账号设置或[开发者网站](https://developer.apple.com/help/account/certificates/create-developer-id-certificates/)创建 **Developer ID Application** 证书，确保钥匙串中有对应私钥。
2. 在终端执行下方两行。第一行列出可用签名身份，第二行交互式配置公证凭证。按 Apple 的提示操作，团队应与证书一致。不要把密码、私钥或凭证文件发到聊天、仓库或构建日志。

```bash
security find-identity -v -p codesigning
xcrun notarytool store-credentials "Paperclip-Notary"
```

## 生成公证候选包

先审查源码并确认工作目录干净。以下命令会向 Apple 提交应用和 DMG。把第一行引号内的示例替换为上一步中证书的完整名称。

```bash
export PC_IDENTITY='Developer ID Application: Your Name (TEAMID)'
export PC_PROFILE='Paperclip-Notary'
bash tools/release-mac.sh --notarize
```

脚本会为应用和镜像签名，分别提交 Apple，检查两次结果均为 `Accepted`，附加并验证公证票据，再检测 Gatekeeper 与复制后应用的完整性。成功后在新的 `Paperclip-release.*` 目录生成 DMG 与 SHA-256 文件。没有自动上传或替换 GitHub Release 的步骤。

若 Apple 拒绝，请使用输出的提交 ID 查看原因。不要将旧包或预检包作为公证包发布。

```bash
xcrun notarytool log '替换为提交ID' --keychain-profile 'Paperclip-Notary'
```

## 上架前验收

- 在没有为旧版设置过例外的另一台 Mac 上，使用浏览器下载候选包，保留下载安全属性。验证摘要、映像、签名与票据，复制到应用程序、推出镜像，正常双击启动。首次仍可能询问是否打开互联网下载的应用，以及是否允许控制访达或访问桌面。
- 若仍需手动设置信任例外，请停止发布并检查签名和票据。分别在 Apple 芯片和 Intel Mac 上试用，执行[功能检查](docs/MAC-TESTS.md)。只使用练习副本。
- 确认后单独发布构建 51，保留旧版，更新 Release、README 和 INSTALL-AI 中的下载地址、校验值、构建号和签名状态。用最终公开入口重新下载核验。
- 升级应用代码或图标时，同步审查版本号、文件名和脚本内锁定的 SHA-256，避免误发其他版本。

[Apple 公证流程](https://developer.apple.com/documentation/security/customizing-the-notarization-workflow) · [Apple 事件权限](https://developer.apple.com/documentation/bundleresources/entitlements/com.apple.security.automation.apple-events)
