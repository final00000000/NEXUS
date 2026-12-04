# SQLite 本地数据中心

更新：2026-12-04。实际实现：src-tauri/src/database。使用唯一 rusqlite 连接，数据目录来自 Tauri app_data_dir（Windows 通常 `%APPDATA%\com.nexus.controlcenter`，以 Settings 显示为准），主文件 `nexus.sqlite`。数据库不放在工程或临时目录。测试使用独立目录。

## 结构与迁移

当前 user_version=6。001_core.sql 创建业务表；002_indexes.sql 添加检索索引；003_model_runtime.sql 新增模型能力/调用/用量报告标记；004_execution.sql 新增进程运行和日志；005_collaboration.sql 新增计划/运行/步骤；006_memory_automation.sql 新增记忆/关系/定时项/调度历史。每个 migration 在 IMMEDIATE 事务中执行并记录规范化换行后的 SHA-256、版本、应用时间；user_version 同事务更新。

启动执行 integrity_check、foreign_key_check，验证已执行迁移的校验和及实际 sqlite_master 结构，拒绝未知数据库、未来版本、结构篡改。迁移前使用 Backup API 创建 pre-migration 备份。迁移失败不重置或吞错。未来变更必须追加 SQL migration，不能编辑已发布文件。

| 表                | 字段及关系                                                                                                                           |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| app_settings      | id PK、key UNIQUE、value JSON、created_at、updated_at、version；允许 workspaceName/preferences/autoBackup/legacyImport/activeModelId |
| model_configs     | id PK、name、provider、base_url、model_name、enabled、credential_ref（系统凭据引用，可空）、created_at、updated_at、version          |
| agents            | id PK、name、description、agent_type、model_id FK、status、config_json JSON、created_at、updated_at、version                         |
| tasks             | id PK、title、description、status、priority、agent_id FK、target、created_at、updated_at、started_at、finished_at、version           |
| task_logs         | id PK、task_id FK、log_level、content、created_at                                                                                    |
| conversations     | id PK、title、agent_id FK、created_at、updated_at、version                                                                           |
| messages          | id PK、conversation_id FK、role、content、token_input、token_output、created_at                                                      |
| token_usage       | id PK、model_id FK、task_id FK、input_tokens、output_tokens、duration_ms、success、created_at                                        |
| activities        | id PK、kind、summary、created_at、updated_at、version；保留最近 500 条工作区活动                                                     |
| workflows         | id PK、name、graph_json、created_at、updated_at、version；当前单个草稿                                                               |
| workspace_meta    | id=1、revision、initialized、created_at、updated_at                                                                                  |
| schema_migrations | version PK、checksum、applied_at                                                                                                     |

实体标识 UUID（迁入的旧草稿保留原 ID）；时间 UTC RFC3339。可变实体带 version；日志、用量是事件记录。任务只允许 draft/archived，Agent 仅 offline/disabled；started_at/finished_at 预留运行时，不产生假执行时间。token_usage 输入/输出/耗时非负；无记录时成功率与平均调用耗时为 null。

模型被 Agent/用量引用时 RESTRICT；Agent 被任务/会话引用时 RESTRICT；删除任务级联日志并将用量 task_id 置空；删除会话级联消息。索引覆盖任务状态/时间/Agent、日志任务/时间、会话 Agent/时间、消息会话/时间、用量模型/任务/时间。完整 DDL 以 migrations 文件为准。

## Repository 与事务

SettingsRepository、ModelRepository、AgentRepository、TaskRepository、TaskLogRepository、ConversationRepository、MessageRepository、TokenUsageRepository 集中参数化 SQL 和映射。workspace.rs 负责快照与设置/任务/活动/画布的事务映射。Database service 管理生命周期、迁移、事务与操作分发；页面不能触及 SQL。

多表变更在 IMMEDIATE 事务中提交，单条设置/凭据引用更新使用 SQLite 原子语句。模型/Agent/会话使用乐观版本检查；工作区要求下一次 revision。故障会回滚整个事务。token_usage 仅由 Rust 模型运行服务写入，task_logs 预留后续 CLI runtime；UI 没有伪造统计的入口。会话与手动消息支持增删改查。真实统计按近 7/30 个 UTC 日期聚合输入/输出、次数、成功率、平均调用耗时、趋势和模型排行。

## 旧 JSON 导入

SQLite 未初始化时读取 Phase 1 workspace-v1.json，必要时读有效 workspace-v1.backup.json。写入并校验独立的 workspace-v1.import-backup.json 后，在一个事务中导入设置、任务、活动、画布并记录 legacyImport。原文件不删除、不改写。保护副本不完整或与源不一致时停止导入。initialized 标记阻止后续重复导入。浏览器 localStorage 和 demo fixture 均不导入。

升级完成后不要使用旧 Phase 1/2 程序编辑同一工作区；旧 JSON 仅是历史保护副本，当前数据以 SQLite 为准。

## 备份

- 备份目录固定为 app_data_dir/backups；UI 显示时间、大小、类别和校验结果。
- 手动备份、默认启用的每日自动备份、迁移前备份、恢复前备份使用同一 SQLite Backup API。
- 自动备份在启动或成功写入时检查：每个 UTC 日一份有效自动备份；不是独立后台定时任务。关闭选项持久保存。
- 写入唯一 `.partial` 文件，经完整性检查、关闭、以可写句柄 sync_all 后重命名为 `.sqlite`。未完成文件不会列为可恢复备份。
- 不复制正在写入的主数据库作为一致备份。备份带完整 schema/migration 数据，不含 API Key（密钥在系统保险库）。
- Backup API 分页执行，30 秒超时返回可见错误，释放未完成事务；避免锁占用导致无限等待。
- 数据概览的 lastBackup 是当前会话已验证备份的最近时间，关闭自动备份且未打开备份面板时可以为 null，不代表磁盘上没有备份。概览不扫描备份文件，也不承诺摘要仍是实时完整性状态。
- 每日自动检查仅验证当日 auto 候选；验证成功后缓存文件指纹，常规写入只做路径/元数据检查。文件删除、大小/时间变化或显式刷新后重新验证；失效文件保留，有需要时生成新备份。旧备份不在每次写入时重检，面板和恢复仍完整检查。指纹不是安全真实性校验或恢复许可。

## 恢复与失败保护

用户先选备份，再输入 RESTORE 二次确认。后端要求固定标识、合法文件名、位于 backups 的真实普通文件、非链接、非空且不超过 512 MB；验证 schema、checksum、integrity、FK 和工作区内容。恢复入口不接受任意路径，不提供外部文件导入选择器。

正常恢复：读只读备份 → 暂存内存库 → 升级/校验 → 提高 revision → 创建当前库 pre-restore 备份 → Backup API 原子替换 → 校验；失败则用保护备份回滚。无法创建保护备份时禁止替换。磁盘/权限导致回滚也无法完成时返回明确错误，保留恢复前备份，需人工检查，绝不报告成功。

启动损坏恢复：无需打开损坏库即可列出备份；独占目录锁 → 验证备份并生成/刷盘 staging 文件 → 写 recovery.pending → 将原 DB/WAL/SHM/journal 移到唯一 recovery-original-\* 目录 → 安装新库 → 清理标记。移动失败尝试原路回滚，保护目录和中断标记不清空。重启看见 pending 会阻止普通初始化。主库缺失但存在备份时同样要求显式恢复。

当前不自动删除备份或故障保护目录；按数据增长需要人工归档，后续增加保留策略。完整性校验不等于密码学真实性或加密；备份包含用户业务文本，应按本地文件管理。

## 安全凭据

Phase 3 已接入 Windows Credential Manager。普通会话/草稿不是密钥存储位置。credential_ref 仅保存 NEXUS/model/{model-id}/{端点协议摘要}/{版本 UUID}；实际调用时重新验证引用绑定，防止把旧密钥发往更改后的端点。密钥独立于 SQLite 和备份，跨设备恢复可能需要重新配置。更新密钥保留旧凭据版本，以支持旧数据库备份；移除当前密钥不删除历史版本，历史凭据可从 Windows 凭据管理器手动管理。

## Phase 3 新增结构（2026-12-03）

- `model_options`：model_id 主键/级联外键、max_output_tokens（1–32768）、system_prompt（最多 8000 字符）、supports_system、updated_at。配置写入同时增加 model_configs.version，陈旧表单不能覆盖新配置。
- `model_calls`：UUID 主键、model_id RESTRICT 外键、kind（test/generate）、status（running/success/failed/cancelled/interrupted）、可空 input_tokens/output_tokens/duration_ms、error_code、created_at/finished_at；时间倒序索引。列表读取最近 100 条。提示词和响应正文不存此表。
- `token_usage.usage_reported`：旧历史记录默认 1；新调用未报告完整用量时为 0，缺失计数字段以 0 保持旧表约束，但不是估算值。model_calls 中保留 NULL，前端显示“未知”；Analytics 显示未完整报告次数，Token 合计仅相加已知数量。失败、超时、取消进入失败统计；退出中断记录无法核实用量，不伪造 token_usage。
- `app_settings` 白名单新增 activeModelId；preferences JSON 新增 locale（zh-CN/en-US），旧快照缺少该项时前端规范化为中文，不覆盖已有用户文本。

`ModelRuntimeRepository` 集中模型能力与调用 SQL，Database 服务实现凭据绑定、准备调用与完成事务。完成调用时 model_calls 与 token_usage 同一 IMMEDIATE 事务提交。启动或恢复将残留 running 标为 interrupted；不会自动重发。调用期间 RuntimeGate 阻止恢复及模型配置变更；普通数据库读取不会等待整个网络请求。

备份/恢复覆盖新表和当前模型选择；安全凭据不复制进备份。v1/v2→v3 升级与恢复沿用原有完整性、SHA-256、结构验证和保护备份流程。

## Phase 5

当前迁移版本 5。005_collaboration.sql 新增 execution_plans（版本化节点定义）、plan_runs（运行快照、kind、状态、汇总）和 plan_steps（依赖步骤结果与进程引用）。删除计划保留执行历史；重启将未完成步骤和计划标为 interrupted。

## Phase 6

当前迁移版本 6。006_memory_automation.sql 新增 memories、memory_links、schedules、schedule_runs。记忆更新和关联同事务提交，删除级联关联。定时项引用计划版本，领取与推进 next_run_at 原子提交；恢复在 staging 数据库暂停定时项后再执行 Backup API 替换。

| 表            | 主要字段及关系                                                                                                                                  |
| ------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| memories      | id、title、kind、content、tags_json、source_ref、version、created_at、updated_at                                                                |
| memory_links  | source_id/target_id 联合主键与级联 FK、label、created_at；拒绝自引用                                                                            |
| schedules     | id、name、plan_id RESTRICT FK、plan_version、enabled、interval_seconds、missed_policy、next_run_at、version、created_at、updated_at             |
| schedule_runs | id、schedule_id SET NULL FK、name、scheduled_at、status、plan_run_id SET NULL FK、error、created_at、finished_at；schedule_id/scheduled_at 唯一 |

定时配置变更和记忆变更带版本校验；计划编辑事务中暂停引用它的定时项。恢复先在暂存库暂停全部定时项，再原子替换，失败仍使用原保护备份回滚。重启先收敛执行/计划状态，再将未完成调度标为中断；已经完成的计划结果同步到调度历史。

## 历史分页（2026-12-04）

task_runs、plan_runs、schedule_runs 使用 `(created_at,id)` 组合游标，每页 50 条，以额外一条判断下一页；游标校验时间格式和 ID 长度，SQL 参数化。plan_runs 先按 kind 筛选，因此不同计划类型不会争用同一批 100 条结果。删除计划后保留的运行仍可分页查询。进程 record 查询按主键，不受最近 200 条概览限制；进程/计划概览还会包含较早的 running 记录。

本轮沿用 v6 和已有 created_at 索引，001–006 未修改；没有历史清理。新记录插入不移动后续页的上界，相同时间戳通过 ID 排序。此游标用于浏览而非长事务快照：手动返回最新会看到新记录，恢复数据库后可能需要返回最新页。更大规模数据的组合索引应通过追加迁移和实测引入，不能修改已发布迁移。
