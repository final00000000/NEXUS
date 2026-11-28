# NEXUS

个人 AI 数字世界控制台。Tauri 2 + React + TypeScript + Rust + SQLite。当前包含 Phase 1 工程审查修复和 Phase 2 本地数据中心。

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
cargo test --locked
cargo clippy --locked --all-targets --features test-harness -- -D warnings
```

浏览器验收先构建生产资源，通过独立的 4173 端口和本机 Microsoft Edge 执行，无需单独下载 Chromium。global setup 编译仅测试启用的 Rust data_bridge；SQLite 集成测试使用独立标记目录及真实数据库，不触及用户数据。桌面构建生成 `src-tauri/target/release/nexus-desktop.exe` 和 `src-tauri/target/release/bundle/nsis/` 下的安装包。安装包尚未配置商业代码签名。

## 当前可以做什么

- 八页统一界面、折叠导航、Ctrl/Cmd+K 搜索、深/浅色主题、减少动效。
- 真实任务草稿创建、搜索、归档/恢复和删除；工作区名与偏好持久保存。
- Dashboard 真实运行环境、本地任务、配置数量与 SQLite 用量统计。
- Model Hub 模型元数据 CRUD、Agent Center 角色配置/模型关联 CRUD。
- Memory 本地会话与用户消息 CRUD；Terminal 读取真实任务日志（无记录时为空）。
- Analytics 聚合真实 token_usage，支持近 7/30 个 UTC 日期、成功率、调用时长与排行。
- Settings 手动备份、每日自动备份开关、完整性检查、二次确认恢复；启动失败时可恢复备份。
- React Flow 草稿添加节点、连接、移动、删除、保存；未保存离开提示。
- Terminal 布局标签增删，保留原有角色/知识只读演示。
- 明确标记且默认关闭的演示视图，用于预览未来的数据丰富状态。

模型调用、API Key 保存、真实终端执行、Agent 调度、长期记忆检索和自动化属于后续阶段。模型和 Agent 配置的保存不代表已经连接或运行。

## 数据位置

桌面：Tauri `app_data_dir/nexus.sqlite`，Windows 通常为 `%APPDATA%\com.nexus.controlcenter`，以 Settings 显示路径为准。SQLite WAL + 外键 + 事务；数据库版本为 2。旧 Phase 1 JSON 在首次启动时校验、保护并事务导入，原 JSON 不删除。备份位于同目录的 `backups` 文件夹，损坏恢复时原文件保留在 `recovery-original-*`。升级后不要用旧 Phase 1 程序继续编辑该工作区。

自动备份默认启用，在启动或写入时每天（UTC）生成一份；没有后台定时进程。手动恢复需选择已校验备份并输入 RESTORE，恢复前自动保护当前库。恢复入口只读取应用备份目录，当前不支持外部路径选择器。详细恢复策略与容量边界见 docs/DATABASE.md。

浏览器：当前 origin 的 `nexus.workspace.v1` localStorage。与桌面数据独立，清理站点数据会移除预览草稿。演示 fixture 不会写入工作区。不要在任务/工作流文本中保存凭据。

## 文档

- PRD.md：产品范围与验收。
- docs/ARCHITECTURE.md：实际模块边界、数据流、安全与设计系统。
- docs/DATABASE.md：实际表结构、迁移、备份恢复与数据安全。
- docs/ROADMAP.md：阶段路线图。
- docs/PHASE1_AUDIT.md：工程审查与分级问题。
- docs/PHASE2_IMPLEMENTATION.md：实施与最终验收。
- docs/TECH_DEBT.md：未阻断交付的技术债。
- docs/ENVIRONMENT.md：环境检查。
- docs/PHASE-0-PLAN.md / docs/PHASE-1-PLAN.md：实施计划。
- docs/VALIDATION.md：实际检查结果与已知限制。
- AGENTS.md：后续开发协作规范。
