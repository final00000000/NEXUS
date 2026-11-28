# NEXUS

个人 AI 数字世界控制台。Tauri 2 + React + TypeScript + Rust。当前完成范围为 Phase 0 / Phase 1。

## Windows 开发启动

需要 Node >=22.12、npm、Rust（项目通过 rust-toolchain.toml 固定版本）、Visual Studio 2022 C++ Build Tools / Windows SDK 和 WebView2。

```powershell
cd D:\myProject\NEXUS
npm ci
npm run tauri:dev
```

首次 Rust 编译需要下载 crates，时间取决于网络。`scripts/desktop.mjs` 自动把当前用户 `.cargo/bin` 加入子进程 PATH，支持刚安装 Rust、尚未重启终端的情况。

浏览器预览：`npm run dev`，打开终端输出的本机地址（默认 http://127.0.0.1:1420）。同一端口不能同时运行两个开发服务器；启动桌面开发前关闭独立预览服务。

## 构建与检查

```powershell
npm run check
npm run test:e2e
npm run tauri:build
cd src-tauri
cargo fmt --check
cargo test
cargo clippy --all-targets -- -D warnings
```

浏览器验收先构建生产资源，再通过独立的 4173 端口和本机 Microsoft Edge 执行，无需单独下载 Chromium。桌面构建生成 `src-tauri/target/release/nexus-desktop.exe` 和 `src-tauri/target/release/bundle/nsis/` 下的安装包。安装包尚未配置商业代码签名。

## 当前可以做什么

- 八页统一界面、折叠导航、Ctrl/Cmd+K 搜索、深/浅色主题、减少动效。
- 真实任务草稿创建、搜索、归档/恢复和删除；工作区名与偏好持久保存。
- Dashboard 真实运行环境、本地活动与草稿统计。
- React Flow 草稿添加节点、连接、移动、删除、保存；未保存离开提示。
- Terminal 布局标签增删；Agent/Model/Memory 模块结构与只读预览。
- 明确标记且默认关闭的演示视图，用于预览未来的数据丰富状态。

SQLite、模型调用、API Key 保存、真实终端执行、Agent 调度、长期记忆和自动化属于后续阶段，本版本不会假装这些能力已运行。

## 数据位置

桌面：Tauri `app_data_dir` 下的 `workspace-v1.json` 和 `workspace-v1.backup.json`，Windows 通常为 `%APPDATA%\com.nexus.controlcenter`，以 Settings 显示路径为准。保存先校验、写临时文件并同步，再替换；主文件不可用时载入有效备份并提示；两个文件均损坏或版本过新时阻止覆盖。

浏览器：当前 origin 的 `nexus.workspace.v1` localStorage。与桌面数据独立，清理站点数据会移除预览草稿。演示 fixture 不会写入工作区。不要在任务/工作流文本中保存凭据。

## 文档

- PRD.md：产品范围与验收。
- ARCHITECTURE.md：模块边界、数据流、安全与设计系统。
- DATABASE.md：Phase 2 SQLite 方案。
- ROADMAP.md：阶段路线图。
- docs/ENVIRONMENT.md：环境检查。
- docs/PHASE-0-PLAN.md / docs/PHASE-1-PLAN.md：实施计划。
- docs/VALIDATION.md：实际检查结果与已知限制。
- AGENTS.md：后续开发协作规范。
