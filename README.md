# NEXUS

NEXUS 是一个面向 Windows 的本地 AI 控制中心。它把模型配置、Agent、任务执行、终端、记忆、工作流、自动化和备份恢复放进同一个桌面工作区。

项目采用 Tauri 2、React、TypeScript、Rust 和 SQLite。默认界面为简体中文，也支持 English。当前已完成 Phase 0–6 的主要能力，最新验收记录位于 [`docs/VALIDATION.md`](docs/VALIDATION.md)。

## 产品定位

NEXUS 负责协调本机的模型请求、CLI 进程和工作流状态。它保存真实的任务与运行历史，使用 Rust 管理进程、凭据和数据库，再由 React 提供可视化控制台。

当前产品重点是可靠的本地控制、清晰的运行状态和可恢复的数据边界。云端多租户、生产级服务集群和大规模容量验证仍属于后续路线。

## 产品亮点

- **一个控制台管理完整链路**：从模型、Agent、任务草稿到执行历史、记忆和自动化，都能在同一工作区完成。
- **真实执行状态**：终端、任务和工作流使用真实进程与持久化记录，不用计时器伪造完成状态，也不把演示数据当作生产数据。
- **安全的模型凭据边界**：API Key 只通过非受控密码框临时提交给 Rust，再写入 Windows 凭据管理器。凭据不会进入 Zustand、SQLite、日志或备份。
- **可恢复的数据层**：SQLite v6 使用事务、外键、迁移保护、完整性检查和备份恢复门禁，恢复期间会检查运行中的进程与计划。
- **演示视图隔离**：演示视图使用独立 fixture，隐藏真实任务、模型、活动、通知和存储信息，并阻止真实写入。
- **响应式交互**：折叠导航、命令面板、键盘焦点、深浅主题、双语界面和窄屏抽屉都经过桌面浏览器回归检查。

## 功能地图

| 区域         | 能力                                                                       |
| ------------ | -------------------------------------------------------------------------- |
| Dashboard    | 查看真实运行状态、任务数量、模型数量、SQLite 用量和近期活动                |
| Workspace    | 创建、搜索、编辑、归档、恢复和删除任务草稿，保存工作区名称与偏好           |
| Model Center | 配置 Gemini、OpenAI 和自定义兼容端点，测试连接，发送文本请求，查看调用历史 |
| Agent Center | 创建 Agent、绑定模型、拆解任务、校验依赖、顺序调度并汇总结果               |
| Memory       | 管理会话、消息、长期记忆、知识、人物和事件，支持标签、搜索与关联           |
| Workflow     | 使用 React Flow 编辑节点、连接依赖、配置条件和工具，保存为可执行计划       |
| Terminal     | 使用 Windows PowerShell ConPTY 管理真实进程、输入、输出、取消和历史        |
| Automation   | 配置应用运行期间的间隔计划、暂停状态、错过策略和触发历史                   |
| Settings     | 管理主题、语言、自动备份、完整性检查和受保护的恢复流程                     |

## 快速开始

### 环境要求

- Windows 10 或更高版本
- Node.js 22.12 或更高版本
- npm
- Rust 工具链，版本由 [`rust-toolchain.toml`](rust-toolchain.toml) 固定
- Visual Studio 2022 C++ Build Tools 与 Windows SDK
- WebView2

### 安装并启动桌面应用

```powershell
git clone https://github.com/final00000000/NEXUS.git
cd NEXUS
npm ci
npm run tauri:dev
```

首次 Rust 编译会下载 crates，耗时取决于网络。桌面脚本会把当前用户的 `.cargo/bin` 加入子进程 PATH，因此刚安装 Rust 后通常不需要重启终端。

### 启动浏览器预览

```powershell
npm run dev
```

Vite 默认监听 `http://127.0.0.1:1420`。浏览器预览使用独立的 localStorage，与桌面应用的 SQLite 数据互不相通。

## 常用命令

| 命令                    | 用途                                             |
| ----------------------- | ------------------------------------------------ |
| `npm run dev`           | 启动 Vite 开发服务器                             |
| `npm run tauri:dev`     | 启动 Tauri 桌面开发环境                          |
| `npm run typecheck`     | 执行 TypeScript 检查                             |
| `npm test`              | 运行 Vitest 单元测试                             |
| `npm run build`         | 构建前端生产资源                                 |
| `npm run check`         | 依次执行类型检查、单元测试和生产构建             |
| `npm run test:e2e`      | 构建生产资源并使用本机 Edge 运行 Playwright 回归 |
| `npm run format:check`  | 检查 Prettier 格式                               |
| `npm run tauri:build`   | 构建 Windows EXE 与 NSIS 安装包                  |
| `npm run release:check` | 检查发行产物和签名状态                           |

Rust 检查在 `src-tauri` 目录执行。

```powershell
cd src-tauri
cargo fmt --check
cargo test --locked
cargo clippy --locked --all-targets --features test-harness -- -D warnings
```

端到端测试默认使用两个 worker，并在 4173 端口启动独立预览。这样可以避免开发服务器首次转换和多 worker 竞争导致的误判。

## 模型配置与凭据安全

在「模型中心」中添加服务协议、Base URL 和模型标识。OpenAI 端点通常填写到 `/v1`，Gemini 填写到 `/v1beta`，不要把具体调用路径写进 Base URL。自定义服务使用 OpenAI Chat Completions 协议。

API Key 通过「凭据与能力」保存到 Windows 凭据管理器。界面关闭或提交后会清空密码框，应用只在模型配置中保存 `credential_ref`。更换端点后必须重新配置凭据，旧引用不会复用到新端点。

模型请求由独立 Rust 服务发起，使用 HTTPS，本机回环地址允许 HTTP。请求禁止自动重定向和自动重试，超时为 60 秒，响应上限为 2 MiB。当前只支持文本、非流式和单并发请求。连接测试会发起真实生成请求，可能产生服务费用，因此验收只使用本机 HTTP 服务，不调用用户付费模型。

## 数据、备份与恢复

桌面数据保存在 Tauri `app_data_dir/nexus.sqlite`。Windows 默认位于 `%APPDATA%\com.nexus.controlcenter`，最终路径以 Settings 页面显示为准。数据库使用 SQLite WAL、外键和事务，当前数据库版本为 v6。

- 旧 JSON 首次启动会经过校验后事务导入，原文件保留。
- 迁移会生成保护备份，旧程序拒绝打开更新版本数据库。
- 自动备份默认启用，每个 UTC 日期最多生成一份日常备份。
- 手动恢复会重新校验备份，要求输入 `RESTORE`，并在恢复前保护当前数据库。
- 运行中的进程或计划会阻止恢复，恢复过程不会覆盖打开的 WAL 数据库。
- 备份缓存只优化日常检查，显式列表与恢复会重新执行完整校验。

详细规则见 [`docs/DATABASE.md`](docs/DATABASE.md)。

## 演示视图

演示视图用于展示界面结构和未来数据形态。它不读取真实工作区，不展示真实模型名称、端点、凭据状态、任务、Agent、通知、活动或备份信息，也不会启动真实进程或写入任务、工作流和工作区数据。

主题、语言和侧栏偏好仍可在演示视图中调整。退出演示视图后，真实数据和真实运行状态会恢复显示。浏览器预览中的 fixture 保存在独立的 localStorage，不会写入桌面 SQLite。

## 架构概览

项目按页面、领域规则、状态、服务、仓储和系统适配器分层。

```text
React pages
  ↓
Zustand stores / typed services
  ↓
typed repositories / Tauri IPC
  ↓
Rust services
  ├─ SQLite database and migrations
  ├─ ProcessHub and Windows Job Object
  ├─ RuntimeGate and model request service
  ├─ PlanHub and Scheduler
  └─ Windows credential service
```

页面不直接写 SQL。所有 SQL 位于 Rust 数据库模块，运行通知通过 runtime repository 和 runtime service 发送。执行历史使用 `HistoryCursor(createdAt/id)` 分页，每页固定 50 条，避免各页面重新引入高频轮询。

## 当前验收状态

最近一次 UI 交付包含以下结果。

- `npm run check` 通过，包含 TypeScript、55/55 Vitest 和 Vite 生产构建。
- `npm run format:check` 通过。
- `git diff --check` 通过。
- 任务草稿编辑 Playwright 回归 1/1 通过。
- 上一轮完整 Edge E2E 为 22/22，覆盖 1366×768、窄屏导航、演示隔离、通知边界、焦点交接和运行日志。
- 最新 UI 提交未修改 Rust、IPC、数据库迁移或依赖，因此没有把未重跑的 Rust、原生桌面和签名检查写成当前提交的通过项。

完整过程、失败重试和已知限制见 [`docs/VALIDATION.md`](docs/VALIDATION.md)。

## 百万日活路线

当前分支完成的是桌面端控制台的交互、数据边界和前端热路径优化。活动聚合已经从逐日重复扫描改为一次遍历和日期桶查找，任务派生数量也做了上限控制，但项目没有生产等效容量测试，也没有证据支持“千倍性能提升”或“已支持百万日活”的结论。

要进入百万日活规模，需要单独完成服务端化和容量工程。

1. 将本地控制面拆分为 API、任务队列、运行时网关、事件流和审计服务。
2. 让身份、工作区、权限、配额和租户隔离成为服务端模型。
3. 为读多写少的列表和聚合增加缓存、索引、分页和冷热分层。
4. 为模型请求建立限流、熔断、配额、取消、重试策略和成本追踪。
5. 使用生产等效数据做基准、压测、故障演练和容量回归，再根据实测结果决定优化方向。

路线细节见 [`docs/ROADMAP.md`](docs/ROADMAP.md) 和 [`docs/PHASE4_6_PLAN.md`](docs/PHASE4_6_PLAN.md)。

## 文档入口

- [`PRD.md`](PRD.md)　产品范围与验收目标
- [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md)　模块边界、数据流、安全与设计系统
- [`docs/DATABASE.md`](docs/DATABASE.md)　表结构、迁移、备份与恢复
- [`docs/VALIDATION.md`](docs/VALIDATION.md)　实际检查结果、失败记录与边界
- [`docs/ROADMAP.md`](docs/ROADMAP.md)　后续阶段路线
- [`docs/PHASE4_IMPLEMENTATION.md`](docs/PHASE4_IMPLEMENTATION.md)　真实进程与终端
- [`docs/PHASE5_IMPLEMENTATION.md`](docs/PHASE5_IMPLEMENTATION.md)　协作计划与调度
- [`docs/PHASE6_IMPLEMENTATION.md`](docs/PHASE6_IMPLEMENTATION.md)　记忆、工作流与自动化
- [`docs/RELEASE.md`](docs/RELEASE.md)　Windows 产物、签名门禁与发行检查
- [`AGENTS.md`](AGENTS.md)　开发协作与数据安全约束
- [`CONTRIBUTING.md`](CONTRIBUTING.md)　提交规范与仓库维护规则

## 贡献规范

提交前请保留现有迁移文件，保持页面、领域规则、仓储和系统适配器的边界，不要把凭据写入代码、日志、数据库或备份。新增界面文案需要同时补齐中英文词典，新增持久化行为需要覆盖迁移、重启、备份恢复和损坏数据保护。

提交标题使用 Gitmoji 风格，并以中文说明实际变更。

```text
✨ feat(workspace): 增加任务草稿编辑
⚡ perf(data): 优化活动聚合与运行状态刷新
✅ test(e2e): 增加工作区交互回归覆盖
📝 docs(readme): 完善项目说明与开发指南
```

当前 UI 重构和规模化路线集中在 `zhang/ui-refactor-million-scale` 功能分支，远程分支已同步。是否合并到 `main` 由维护者根据发布节奏决定。
