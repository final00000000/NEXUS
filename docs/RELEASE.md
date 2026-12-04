# Windows 发行检查

2026-12-04。当前版本 0.1.0，产物为 x64 EXE 和当前用户安装的中英文 NSIS 包。当前 tauri.conf.json 没有签名证书、签名命令或更新通道配置。

## 本机构建

```powershell
npm run tauri:build
npm run release:check
```

`scripts/release-check.mjs` 检查 npm/Cargo/Tauri 版本一致性、EXE 产品版本、产物非空、源码修改时间、SHA-256、Authenticode 状态；记录 Git 提交号和是否存在未提交修改。脚本仅检查和写入本地清单，不安装、不签名、不发布。使用 Windows 内置 PowerShell 子进程，单独设置内置模块目录，避免继承 PowerShell 7 模块目录导致签名检查失败。

本机构建模式允许 NotSigned，但明确给出提示。早于源码的旧产物、丢失文件、版本不符、异常签名和检查失败返回非零。输出 `artifacts/release-check.json`，该目录不进入 Git。时间检查用于发现常见旧包，不替代可复现构建证明；复制并改时间的产物不应作为可靠发行来源。

## 签名发行门禁

```powershell
npm run release:check -- --require-signature
```

额外要求工作区干净、两个产物的 Authenticode 状态为 Valid，且包含签名时间戳。清单为 `artifacts/release-check-signed.json`。当前未签名包在此模式下应失败，不能当作应用构建失败或把门禁跳过后报告签名完成。

签名证书需由维护者提供并妥善管理；本轮没有创建证书、导出私钥、配置发布令牌或自签名替代品。更新通道也未配置。

## 仍需发行验收

1. 在隔离 Windows 账户/虚拟机安装 NSIS 包，检查中英文、快捷方式和首次启动。
2. 用含历史数据的旧版本执行覆盖升级，确认设置、任务、模型配置、会话与备份保留；升级不可改写已发布 migration。
3. 在明确数据保留策略后验证卸载/重装，禁止将用户工作区作为测试垃圾删除。
4. 获得受信任代码签名证书后完成签名与时间戳，并在干净工作区运行严格门禁。
5. 配置可信发行和更新渠道后再公开发布。安装、升级、卸载与发布未由此检查脚本自动验收。
