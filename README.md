# NEXUS

个人 AI 数字世界控制台。Tauri 2 + React + TypeScript + Rust + SQLite。当前已推进到 Phase 3 模型中心，支持中文默认与中英文切换。

## Windows 开发启动

需要 Node >=22.12、npm、Rust（项目通过 rust-toolchain.toml 固定版本）、Visual Studio 2022 C++ Build Tools / Windows SDK 和 WebView2。

```powershell
git clone https://github.com/final00000000/NEXUS.git
cd NEXUS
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

- 八页统一界面、折叠导航、Ctrl/Cmd+K 搜索、深/浅色主题、减少动效、中英文切换；Windows 系统字体与最小 12px 字号。
- 真实任务草稿创建、搜索、归档/恢复和删除；工作区名与偏好持久保存。
- Dashboard 真实运行环境、本地任务、配置数量与 SQLite 用量统计。
- 模型中心支持 Gemini / OpenAI / 自定义兼容端点、Windows 安全凭据、当前模型切换、输出上限与系统提示词、连接测试、文本请求与取消、调用历史。Agent Center 角色配置/模型关联 CRUD。
- Memory 本地会话与用户消息 CRUD；Terminal 读取真实任务日志（无记录时为空）。
- Analytics 聚合真实 token_usage，支持近 7/30 个 UTC 日期、成功率、调用时长与排行。
- Settings 手动备份、每日自动备份开关、完整性检查、二次确认恢复；启动失败时可恢复备份。
- React Flow 草稿添加节点、连接、移动、删除、保存；未保存离开提示。
- Terminal 布局标签增删，保留原有角色/知识只读演示。
- 明确标记且默认关闭的演示视图，用于预览未来的数据丰富状态。

真实终端执行、Agent 调度、长期记忆检索和自动化属于后续阶段。模型配置保存不代表连接成功；需手动测试。Agent 配置保存不代表已经运行。

## 模型使用

打开「模型中心」→「添加模型」，填写服务协议、Base URL 和模型标识；OpenAI 端点通常填写到 `/v1`，Gemini 填写到 `/v1beta`，不带具体调用路径。自定义服务使用 OpenAI Chat Completions 协议。模型标识请依据自己的服务填写，本应用不会虚构可用模型列表。

在「凭据与能力」中保存 API Key；密钥写入 Windows 凭据管理器，界面不会回显，不存 SQLite/备份。更换端点后需重新配置；无鉴权本机服务可用「自定义」协议。实际调用要求 HTTPS，仅回环地址可用 HTTP。当前不使用系统代理。

「设为当前」后可测试连接或发送文本。连接测试也会发送生成请求，可能计费；无自动重试。取消网络等待不保证服务端取消。用量以服务报告为准，未知部分明确标注；请求/响应正文不写调用历史。当前仅文本、非流式、单并发。

「设置 → 外观 → 界面语言」切换简体中文/English，桌面设置持久化在 SQLite，浏览器预览独立存储。

## 数据位置

桌面：Tauri `app_data_dir/nexus.sqlite`，Windows 通常为 `%APPDATA%\com.nexus.controlcenter`，以 Settings 显示路径为准。SQLite WAL + 外键 + 事务；数据库版本为 3。旧 Phase 1 JSON 在首次启动时校验、保护并事务导入，原 JSON 不删除。备份位于同目录的 `backups` 文件夹，损坏恢复时原文件保留在 `recovery-original-*`。升级后不要用旧 Phase 1/2 程序继续编辑该工作区。

自动备份默认启用，在启动或写入时每天（UTC）生成一份；没有后台定时进程。手动恢复需选择已校验备份并输入 RESTORE，恢复前自动保护当前库。恢复入口只读取应用备份目录，当前不支持外部路径选择器。详细恢复策略与容量边界见 docs/DATABASE.md。

浏览器：当前 origin 的 `nexus.workspace.v1` localStorage。与桌面数据独立，清理站点数据会移除预览草稿。演示 fixture 不会写入工作区。不要在任务/工作流文本中保存凭据。

## 文档

- PRD.md：产品范围与验收。
- docs/ARCHITECTURE.md：实际模块边界、数据流、安全与设计系统。
- docs/DATABASE.md：实际表结构、迁移、备份恢复与数据安全。
- docs/ROADMAP.md：阶段路线图。
- docs/PHASE1_AUDIT.md：工程审查与分级问题。
- docs/PHASE2_IMPLEMENTATION.md：本地数据中心验收。
- docs/PHASE3_IMPLEMENTATION.md：模型中心、双语与字体的实施与验收。
- docs/TECH_DEBT.md：未阻断交付的技术债。
- docs/ENVIRONMENT.md：环境检查。
- docs/PHASE-0-PLAN.md / docs/PHASE-1-PLAN.md：实施计划。
- docs/VALIDATION.md：实际检查结果与已知限制。
- AGENTS.md：后续开发协作规范。
- CONTRIBUTING.md：提交身份、带图标的提交消息格式与仓库清理规范。
