# 开发环境核验

2026-12-03 复核：`node scripts/desktop.mjs info` 确认 Windows 10.0.26200 x64、WebView2 158.0.4370.45、MSVC Build Tools 2022、Rust/Cargo 1.100.1、Node 26.5.0、npm 11.17.0 正常。Phase 3 生产构建与 NSIS 打包通过；沿用已经验证的 Tauri 2.12 组合，没有追逐新主版本。

检查日期：2026-11-28（Asia/Shanghai）。目录：D:\myProject\NEXUS。初始只有 AGENTS.md，无 Git 仓库。

| 项目               | 初始结果                        | 处理                                           |
| ------------------ | ------------------------------- | ---------------------------------------------- |
| Windows            | 10.0.26200.0 / AMD64            | 以实际 Tauri 构建验证                          |
| Node               | 26.5.0                          | 满足选定 Vite engines，保留现有环境            |
| npm                | 11.17.0                         | 使用 package-lock.json                         |
| Git                | 2.55.0.windows.2                | 初始化本地仓库，阶段提交                       |
| WebView2           | 158.0.4370.45                   | 注册表检测到，无需另装                         |
| Rust / Cargo       | PATH 和用户 .cargo 均未发现     | 已安装 1.100.1；rustup 1.29.1；项目工具链固定  |
| MSVC / Windows SDK | 常用安装路径和 vswhere 均未发现 | 已安装 Build Tools 17.14.45 / SDK 10.0.26100.0 |
| Tauri CLI          | 未安装                          | 项目 CLI 2.12.6；API 2.12.5；Rust tauri 2.12.7 |
| FastCtx            | 本会话无该工具                  | 使用现有文件/终端工具                          |

CIM 系统查询被权限限制；改用 .NET OSVersion 与架构环境变量，没有把失败查询作为成功证据。

## 兼容策略

从 npm 官方 registry 查询 engines/peerDependencies，固定 React 19.2、Vite 7.3、React 插件 5、Tailwind 4.1、Tauri 2、React Flow 12。Vite 7 的 Node 要求为 ^20.19.0 或 >=22.12.0；React Flow 12 支持 React >=17。其余依赖以安装、类型检查和实际构建进一步验证。最终精确版本以 package.json 与锁文件为准。

参考：Tauri 官方 prerequisites、Vite 官方 guide、各官方 npm package metadata。运行结果和最终安装版本在 docs/VALIDATION.md 记录。

## 环境问题与解决

- Rustup 首次下载编译器停滞：从同一官方 static.rust-lang.org 下载分块，合并并匹配官方 SHA-256 后安装固定 1.100.1。未使用来源不明的替代二进制。
- 安装后运行中的桌面终端没有新 PATH：通过 scripts/desktop.mjs 注入用户 .cargo/bin；`node scripts/desktop.mjs info` 显示 Windows 所需环境全项通过。
- Node 26 在 Vite 构建时报告 module.register 弃用提示，构建通过；没有为消除提示更改机器全局 Node 版本。
- Cargo 首次索引下载较慢：本轮构建进程关闭 HTTP 多路复用重试，不修改全局 Cargo 配置。
