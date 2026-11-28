# Phase 2 实施与验收

日期：2026-11-28。当前任务：先审查修复，再数据库、UI、验收；不引入真实模型请求或 CLI 执行。

## 实施计划

1. 基线检查与 Phase 1 P1 修复、回归测试，独立提交。
2. Rust 单一 SQLite 访问层：连接、事务、迁移、8 类 Repository、旧 JSON 导入、完整性检查。
3. 一致性备份、启动自动备份、列表、恢复前备份与失败保护。
4. 保留页面视觉，接入设置、模型/Agent CRUD、真实统计、会话与日志接口。
5. 数据库/持久化/备份/IPC 集成测试、生产浏览器测试、桌面构建、自审、文档与提交。

## 实施记录

已完成实施和本机工程验收。原有 UI、页面布局与设计系统保留，Phase 3+ 未提前实施。

## Phase 1 审查与修复

基线 Git 干净，起点 3a024bf。无 P0；P1 包括浏览器主快照缺失时未恢复备份、保存冲突缺少重新载入入口，以及 JSON 无法承担多实体事务。前两项以 d4b6ee8 独立修复；第三项由本轮单一 SQLite 数据层解决。详细分级见 PHASE1_AUDIT.md。

## 实际文件修改

- src-tauri/Cargo.toml、Cargo.lock：固定 rusqlite 0.43.0 bundled/backup、uuid、sha2；测试 bridge feature。
- src-tauri/migrations/001_core.sql、002_indexes.sql：12 张表、外键约束、索引、版本与校验和。
- src-tauri/src/database/{mod,models,migrations,repositories,workspace,backups,recovery,tests}.rs：Service、八类 Repository、事务、迁移、导入、备份、故障恢复、数据库测试。
- src-tauri/src/lib.rs、storage.rs：后台阻塞线程 IPC、生命周期锁、旧 JSON 只读迁移和校验。
- src/domain/data.ts、types.ts、workspace.ts：明确输入输出、任务优先级和关联 Agent；repositories/dataRepository.ts、services/dataService.ts、stores/dataStore.ts：数据访问边界。
- 新增 ModelManager、AgentManager、Conversations、BackupPanel、TaskHistory、DataStatus；八页按需接入；TaskDialog、AppShell、App、TrendChart、globals.css 局部更新。
- src-tauri/examples/data_bridge.rs、scripts/prepare-data-tests.mjs、tests/setup.ts、tests/data-center.spec.ts、playwright.config.ts：真实 Rust SQLite 端到端验证。
- AGENTS.md、README.md、PRD.md、docs/ARCHITECTURE.md、docs/DATABASE.md、docs/ROADMAP.md、PHASE1_AUDIT.md、TECH_DEBT.md、本文与 VALIDATION.md 更新；根架构/数据库/路线图变为规范入口。

## 数据库与 Repository

8 张核心业务表为 app_settings、model_configs、agents、tasks、task_logs、conversations、messages、token_usage，另有 workspace_meta、schema_migrations、activities、workflows。当前 user_version=2。所有 SQL 仅存在 Rust 数据层，不开放 SQL/任意路径 IPC。

Settings/Model/Agent/Task/TaskLog/Conversation/Message/TokenUsage Repository 负责 SQL 与映射；Database Service 负责连接、IMMEDIATE 事务、版本、备份和恢复。UI → Service/store → typed Repository/IPC → Rust Service → Repository → SQLite。保留兼容工作区快照接口，新增实体独立存储。

模型元数据可用，credential_ref 当前为 NULL，完全不接收 API Key。真实凭据在 Phase 3 以 OS 安全存储实现，没有明文密钥迁入数据库或前端的通道。

## 页面接入

| 页面         | 已交付能力                                                                    |
| ------------ | ----------------------------------------------------------------------------- |
| Settings     | 设置持久保存；数据库路径/版本；完整性检查、自动备份开关、手动备份、列表及恢复 |
| Model Hub    | 模型元数据 CRUD、端点校验、启用状态、版本冲突反馈；不发送网络请求             |
| Agent Center | Agent CRUD、模型关联、offline/disabled 状态；保留角色演示和协作布局           |
| Dashboard    | 真实任务/活动、Agent 配置数、Token 与调用统计；无伪造在线和执行任务           |
| Analytics    | 近 7/30 个 UTC 日期的 Token、成功率、平均调用时长、趋势和排行；无调用为 0/—   |
| Memory       | 保留知识空间，新增本地会话/用户消息 CRUD、Agent 关联；无 AI 回复              |
| Terminal     | 保留标签布局，新增 task_logs 读取和空态；不执行命令                           |
| Workflow     | 原有编辑/连线/保存/离开保护保留，画布草稿改为 SQLite 持久化                   |

## 备份、恢复和迁移保护

SQLite Backup API 生成一致快照，分页拷贝设置 30 秒上限；Windows 可写句柄刷盘，完成后才列为可恢复备份。默认启动/写入时每日 UTC 一份自动备份，开关持久保存。没有后台调度或静态假进度。

正常恢复需选备份并输入 RESTORE，验证名称/路径/大小/结构/迁移/checksum/完整性/外键/工作区，再创建当前库 pre-restore 保护。失败回滚；回滚也失败则停止当前服务访问并留下恢复标记。损坏/缺失主库可通过启动页恢复，保留原 DB/WAL/SHM/journal 和中断标记，防止静默覆盖。

旧 JSON 先生成并核验保护副本，再事务导入一次。新程序已在本机真实 app_data_dir 完成导入，原 JSON 和备份保留。未来 schema、结构篡改、备份损坏、未知文件和路径越界均拒绝覆盖。

## 实际测试结果（2026-11-28）

| 检查                                                                       | 执行结果                                                    |
| -------------------------------------------------------------------------- | ----------------------------------------------------------- |
| npm run typecheck / npm run check                                          | 通过：严格 TypeScript、14 项前端单元测试、Vite 生产构建     |
| cargo check --locked                                                       | 基线通过；最终 Clippy 和 native build 再次完成编译          |
| cargo test --locked                                                        | 21/21 通过：16 项数据库测试 + 5 项旧存储回归                |
| cargo clippy --locked --all-targets --features test-harness -- -D warnings | 通过                                                        |
| cargo fmt --check                                                          | 通过                                                        |
| npm run test:e2e                                                           | 8/8 通过：6 项原页面回归 + 2 项真实 Rust/SQLite 跨层测试    |
| npm run tauri:build                                                        | 通过，Windows x64 EXE 与 NSIS 安装包生成                    |
| npm run format:check / git diff --check                                    | 通过                                                        |
| 本地依赖图检查                                                             | 33 个生产 TS 模块、120 条本地导入边，无循环                 |
| 1366×768 界面                                                              | 八页无横向溢出；配置/会话检查；Analytics 和备份截图复查通过 |

数据库测试覆盖：首次/重复初始化；设置、模型、Agent、任务、会话、消息、日志、用量重开持久化；v1→v2 保留数据/迁移前备份；模型/Agent/任务/会话/消息 CRUD；外键限制与级联；陈旧版本；事务回滚；只读迁移失败；schema/checksum/未来版本；SQL 注入文本、密钥字段与 URL 校验；多次/自动备份/写入失败/超时；错误文件恢复；恢复后故障注入回滚；主库损坏或缺失的保护与恢复。

端到端测试只替换 IPC 传输，业务结果来自生产 Rust Database/Repository 和真实 SQLite。测试进程在保存后真正退出并重新启动，验证设置、模型、Agent、任务、会话消息仍在；调用 fixture 仅写入 .nexus-test-harness 标记目录，页面聚合得出 150 Token/100%/1.20s。用户真实目录没有测试用量。

## Windows 本机验收边界

最终发布 EXE 实际启动，窗口存在且 Responding=True。应用通过真实 Tauri IPC 初始化、自动导入旧数据、生成自动备份；独立只读检查得到 user_version=2、integrity_check=ok，保留原有 1 条任务，任务 ID/标题与导入保护副本一致，模型/Agent/Token 表均为空。关闭并重新启动最终发布版后再次检查保持一致。

原生窗口点击自动化在前序任务中持续被工具拒绝，本轮未将其标为通过；点击覆盖使用 Edge 生产资源 + 真实 Rust SQLite bridge。安装包已构建，安装/卸载、签名和发布升级流程未执行。没有要求用户重复已完成的 Phase 1 手动验收。

## 发现并修复的实施问题

Rust digest API 与类型推断编译问题、Windows 只读句柄刷盘失败、IPC 枚举字段 snake_case、Zustand 空数组重复渲染、隐藏表单测试定位、备份无期限等待均已修复并复验。没有保留本阶段引入的已知阻断错误。

## 未解决项与 Phase 3 准入

无未解决 P0/P1。P2 包括备份保留/分页、512 MB 恢复限制与内存暂存、列表分页、快照写入扩展、原生自动化/安装签名、Node 弃用提示，详见 TECH_DEBT.md。外部备份文件选择器尚未开放，当前只管理应用 backups 目录。

满足进入 Phase 3 开发的数据层条件：持久化、类型边界、迁移、回滚、真实统计与恢复保护均已验证。Phase 3 首先制定 OS 凭据服务与模型适配计划，不将“配置已保存”当作“连接成功”。

## Git 交付边界

- d4b6ee8：fix: stabilize phase 1 architecture。
- a527aad：feat: implement sqlite data center（数据库实现、Rust 测试与测试 bridge）。
- 8c93c64：feat: integrate persistent data repositories（服务、页面、架构与产品文档）。
- 本验收文档和浏览器集成测试单独以 test: add database and persistence tests 提交。

安装输出：src-tauri/target/release/nexus-desktop.exe 与 src-tauri/target/release/bundle/nsis/NEXUS_0.1.0_x64-setup.exe。构建产物和测试数据均由 .gitignore 隔离，不提交用户数据库。
