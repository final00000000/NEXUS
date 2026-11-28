# 开发环境核验

检查日期：2026-11-28（Asia/Shanghai）。目录：D:\myProject\NEXUS。初始只有 AGENTS.md，无 Git 仓库。

| 项目 | 初始结果 | 处理 |
| --- | --- | --- |
| Windows | 10.0.26200.0 / AMD64 | 以实际 Tauri 构建验证 |
| Node | 26.5.0 | 满足选定 Vite engines，保留现有环境 |
| npm | 11.17.0 | 使用 package-lock.json |
| Git | 2.55.0.windows.2 | 初始化本地仓库，阶段提交 |
| WebView2 | 158.0.4370.45 | 注册表检测到，无需另装 |
| Rust / Cargo | PATH 和用户 .cargo 均未发现 | winget Rustlang.Rustup 安装中 |
| MSVC / Windows SDK | 常用安装路径和 vswhere 均未发现 | 安装 VS 2022 Build Tools C++ workload |
| Tauri CLI | 未安装 | 作为项目 devDependency 安装 |
| FastCtx | 本会话无该工具 | 使用现有文件/终端工具 |

CIM 系统查询被权限限制；改用 .NET OSVersion 与架构环境变量，没有把失败查询作为成功证据。

## 兼容策略

从 npm 官方 registry 查询 engines/peerDependencies，固定 React 19.2、Vite 7.3、React 插件 5、Tailwind 4.1、Tauri 2、React Flow 12。Vite 7 的 Node 要求为 ^20.19.0 或 >=22.12.0；React Flow 12 支持 React >=17。其余依赖以安装、类型检查和实际构建进一步验证。最终精确版本以 package.json 与锁文件为准。

参考：Tauri 官方 prerequisites、Vite 官方 guide、各官方 npm package metadata。运行结果和最终安装版本在 docs/VALIDATION.md 记录。
