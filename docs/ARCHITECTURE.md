# NEXUS 实际架构 · Phase 0–6

更新：2026-12-04。本文是当前架构规范；根目录 ARCHITECTURE.md 为入口。既有八页布局、设计系统、草稿与 SQLite 数据层保留。

## 技术与边界

Tauri 2 / Rust、React 19 / TypeScript / Vite 7、Tailwind 4、Framer Motion 12、ECharts 6、React Flow 12、Zustand 5。精确版本及 npm/Cargo 锁文件入库。新增单一数据库实现：`rusqlite = 0.43.0`（bundled SQLite、backup feature），Rust 工具链固定为 1.100.1；不安装前端 SQL 插件。`sha2` 校验迁移，`uuid` 生成实体和备份标识。

生产资源随应用打包，无 CDN/远程字体依赖。浏览器工作区预览仍用 localStorage，与桌面 SQLite 完全独立。

```text
页面 / Zustand
  → workspaceService / dataService
  → workspaceRepository / dataRepository（明确的 TS 数据契约）
  → platform / Tauri invoke
  → Rust commands（spawn_blocking + Mutex 串行化）
  → Database service（事务、备份、恢复、迁移）
  → 八类 Repository / workspace repository
  → 单一 rusqlite Connection / SQLite WAL
```

## 目录职责

| 目录                              | 实际职责                                                               |
| --------------------------------- | ---------------------------------------------------------------------- |
| src/app                           | 应用入口、懒加载页面、错误边界                                         |
| src/components                    | 布局、对话框、设计组件、任务编辑、图表、数据状态提示                   |
| src/features                      | 八页和模型/Agent/会话/备份/任务日志组件；只调用 Service/store          |
| src/domain                        | WorkspaceSnapshot、模型/Agent/消息/统计/备份契约和输入校验             |
| src/services                      | workspaceService、dataService、平台适配                                |
| src/repositories                  | 浏览器工作区仓库和 typed IPC 数据仓库；没有 SQL                        |
| src/stores                        | 工作区保存队列与 dataStore 刷新/操作状态；请求序号防止旧响应覆盖新响应 |
| src/data/demo.ts                  | 显式只读演示数据，不写数据库                                           |
| src-tauri/src/database            | Database service、迁移、备份、故障恢复、Repository、工作区映射         |
| src-tauri/migrations              | 不可修改的顺序 SQL 迁移；变更需追加版本                                |
| src-tauri/src/storage.rs          | 旧 JSON 校验与只读导入；旧写入实现仅保留在测试编译中                   |
| src-tauri/examples/data_bridge.rs | feature 限定的 stdin/stdout 集成测试进程；生产不编译、不注册           |
| tests                             | Edge 生产资源 E2E + 真实 Rust SQLite 进程集成测试                      |

## 数据流与并发

工作区快照仍是设置/任务草稿/活动/画布的前端接口，Rust 将其映射到规范化表。保存由 store 排队，SQLite 即时事务内比较 revision，再写设置、任务、活动与画布。保存失败不更新前端已保存状态；新增模型、Agent、会话、用量均不拼入工作区快照。

新增实体使用独立 Service 操作。模型、Agent、会话更新和删除带 id/version，防止陈旧表单覆盖。消息写入同时更新所属会话版本。外键约束保护引用，恢复后提高工作区 revision 并重新载入页面。当前一次只允许一个 NEXUS 数据库实例；应用数据目录锁覆盖连接生命周期。SQLite 配置 WAL、foreign_keys=ON、trusted_schema=OFF、synchronous=FULL、5 秒 busy_timeout。

## IPC 与错误处理

数据命令为 `runtime_info`、`load_workspace`、`save_workspace`、`data_request`、`recovery_request`；模型命令为 `model_request`、`model_call`、`cancel_model_call`。DataRequest/ModelRequest 是 Rust tagged enum，camelCase 字段，输入拒绝未知字段；TS DataContract/ModelContract 定义每个动作的输入输出。不接收任意 SQL 或任意文件路径。

数据库操作在阻塞线程执行，UI 无同步磁盘阻塞。错误通过校验/冲突/外键/锁/磁盘/结构/完整性等可读消息返回；SQL、密钥、消息内容不写日志。页面显示加载态、空态、行内错误、toast 与刷新入口。启动失败有备份恢复面板，绝不自动清空数据库。

## 安全与阶段边界

- Phase 3 凭据在 Windows Credential Manager 保存，密码框非受控，立即清空；SQLite 只保存按模型/协议/端点绑定的引用。接口不返回密钥；Rust 临时字符串使用 Zeroizing，HeaderValue 标为敏感，响应中的密钥原文替换为 [REDACTED]。
- Base URL 配置拒绝用户名、密码、查询参数和片段；实际调用仅 HTTPS 或本机回环 HTTP。禁用重定向、代理和自动重试，10 秒连接超时、60 秒总超时、2 MB 响应限制。不返回上游错误正文或含 URL 的 reqwest 错误。
- Agent 配置状态为 offline/disabled，真实在线状态由 task_runs 和运行中的计划步骤计算（包括模型型 Agent）。任务草稿为 draft/archived，执行生命周期独立保存，避免快照覆盖运行状态。
- task_logs 保存关联草稿的执行开始/结束事件，详细分块输出在 run_logs；token_usage 由真实 Rust 模型调用完成事务写入，WebView 不能伪造统计。集成 fixture 仅进入带测试标记的独立目录。
- 会话界面只保存用户手动记录，不伪造 assistant 回复或 Token 数。
- 生产 CSP 限制到应用资源与 IPC；无 shell、HTTP 或通用文件权限插件。

## 备份与恢复

详见 DATABASE.md。正常恢复使用 SQLite Backup API，恢复前生成保护备份；恢复后校验失败会回滚。启动故障恢复先验证备份、建立新文件并刷盘，然后在独占锁下将旧 DB/WAL/SHM/journal 移至独立保护目录。recovery.pending 标记阻止中断后的静默建库。

## 设计系统与性能

保留 canvas/sidebar/surface/elevated 背景层级、8/12/16px 圆角、4px 间距基数、lucide 图标、紫色主操作/绿色正常/琥珀预览/红色错误。新增表单继续使用 Button、Modal、Badge、SectionHeading；列表限制滚动。1366×768 为验收基准。图表有 ResizeObserver/销毁，重页面懒加载，动效遵循系统及用户减少动效设置。

文字优先 Microsoft YaHei UI / Microsoft YaHei / Segoe UI，正文 14px，小字至少 12px；由系统决定抗锯齿，不强制灰度平滑。Dashboard 入场只改变透明度，避免文字停留在变换图层。语言通过 React Context + 明确的词典调用，默认中文；设置持久化，历史快照无 locale 时兼容为中文，用户内容不翻译。

## 模型服务

`features/models → modelStore / modelService → modelRepository → Tauri → model_runtime / database::model_runtime`。沿用唯一 rusqlite 数据访问，不增加 HTTP/SQL 前端插件。新增 reqwest 0.13.5（沿用已有依赖版本、native-tls 使用系统证书）、tokio 1.52.3、windows-sys 0.61.2、zeroize 1.8.2，精确固定并实际编译。

OpenAI 使用 Chat Completions；自定义兼容服务采用同协议，分别发送 max_completion_tokens / max_tokens。Gemini 使用 generateContent、x-goog-api-key、usageMetadata。当前仅文本请求，系统提示词支持可关闭，最大输出 Token 可设置，不声称支持流式、工具或多模态执行。

调用先在短数据库锁内检查配置/凭据并创建 running 记录，释放锁后异步 HTTP，再短锁原子完成 model_calls/token_usage。RuntimeGate 在同一时间允许一个模型变更或调用，调用期间阻止模型配置变更、凭据操作和数据库恢复，普通工作区与统计读取仍可进行。watch 通知取消网络等待，RAII 在失败或退出时释放门闩。重启/恢复将遗留 running 标记 interrupted，不重发请求。

请求与响应正文不写调用记录；工作台结果仅会话内存保留。用量采用服务原值，缺失显示未知；统计注明未完整报告调用数。中断记录因无法确认完成时间/费用，不追加伪造 token_usage。旧凭据版本保留供数据库备份引用使用，显式移除仅删除当前版本，跨设备恢复要求重新配置。

## Phase 4 执行服务

Terminal / executionStore → executionService → executionRepository → execution_request → ProcessHub / Database。PowerShell 交互使用 ConPTY/xterm，一次性命令和只读 CLI 使用标准管道。真实执行状态保存在 task_runs，分页输出保存在 run_logs；不改写任务草稿的生命周期。进程控制锁覆盖开始与恢复校验，Windows Job Object 管理子进程树，退出结束进程、重启标记中断。详见 PHASE4_IMPLEMENTATION.md。

已知容量限制及后续工作见 TECH_DEBT.md。

## Phase 5 协作服务

Agent Center / PlanPanel → planService → planRepository → plan_request → PlanHub → PlanRepository。节点依赖、执行快照、步骤结果与汇总持久保存；进程和模型复用已有服务。详见 PHASE5_IMPLEMENTATION.md。

## Phase 6 记忆与调度服务

MemoryLibrary/SchedulePanel → 独立 Service → typed Repository → memory_request/schedule_request → Rust Repository。Scheduler 在应用存活期间检查到期项，复用 PlanHub 与 ProcessHub 控制门闩；数据库恢复前暂停定时项。详见 PHASE6_IMPLEMENTATION.md。

## 运行事件与查询回补（2026-12-04）

`RuntimeEventKind` / `src/domain/runtime.ts` 定义 `nexus-runtime` 通知，前端仅由 `runtimeRepository` 订阅，`runtimeService.watchRuntime` 管理生命周期。事件仅含 id/kind，不含日志正文、模型输入输出或凭据。通知不替代 Repository 查询，所有页面仍经 Service 读取已提交的数据。

进程输出/状态、计划开始/步骤/结束、计划编辑、调度领取/跳过/错误、模型调用完成和恢复均产生通知。数据库操作返回后才发送事件；PATH 能力探测移出数据库锁。突发事件按 100 ms 合并，每个观察者只允许一个查询，查询中到达的事件触发后续读取。终端继续按序号读取非空分页，直到补齐最后一页。

正常事件连接每 30 秒回补一次，订阅失败时每 1.5 秒查询并重试订阅；窗口回到前台立即回补。组件卸载释放监听器/定时器，丢弃迟到响应；晚到的订阅也会释放。读取错误与操作错误分离，成功读取只清除对应读取错误。

E2E 桥转发真实 Rust 事件和原有 IPC 结果，stdout 完整行持锁写入，避免工作线程通知与命令响应交错。替换的仍只是传输层，业务数据来自正式 SQLite/执行服务，桥不编入生产。

## 历史查询与备份性能（2026-12-04）

`domain/history → useHistory / HistoryPager → executionService / planService / scheduleService → typed IPC → Rust Repository`。三类历史查询每次读取最多 51 条，返回 50 条与可空下一页游标。游标包含 createdAt/id，以两字段倒序确定相同时间的稳定顺序；无 OFFSET、任意 SQL 或任意表名入口。计划历史在 SQL 中按 collaboration/workflow 筛选。

分页状态保留已访问的游标，事件只刷新当前页；上一页、下一页、返回最新、错误重试使用共用控件。切页销毁旧观察者，迟到响应由 watchRuntime 丢弃。概览继续提供最近记录以及全部 running 记录，翻页不影响停止入口。选中旧终端记录后通过独立 record 动作按主键读取，日志仍按序号补页。

`BackupCache` 仅在 Database 生命周期内保留已校验摘要与当日自动备份指纹（大小、修改时间、可用的创建时间）。普通 overview 不读取备份内容；自动写入检查先验证路径与指纹，变化后只校验当日 auto 候选，没有有效候选才创建一致性备份。备份面板每次刷新重新完整校验，恢复入口始终独立校验。自动备份警告与旧导入警告分离，恢复成功后清除相应状态。此优化不改变 SQLite v6、Backup API 或恢复保护流程。
