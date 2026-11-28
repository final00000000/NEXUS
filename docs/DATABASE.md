# SQLite 本地数据中心

更新：2026-11-28。实际实现：src-tauri/src/database。使用唯一 rusqlite 连接，数据目录来自 Tauri app_data_dir（Windows 通常 `%APPDATA%\com.nexus.controlcenter`，以 Settings 显示为准），主文件 `nexus.sqlite`。数据库不放在工程或临时目录。测试使用独立目录。

## 结构与迁移

当前 user_version=2。001_core.sql 创建业务表、schema_migrations、workspace_meta、activities、workflows；002_indexes.sql 添加检索索引。每个 migration 在 IMMEDIATE 事务中执行并记录规范化换行后的 SHA-256、版本、应用时间；user_version 同事务更新。

启动执行 integrity_check、foreign_key_check，验证已执行迁移的校验和及实际 sqlite_master 结构，拒绝未知数据库、未来版本、结构篡改。迁移前使用 Backup API 创建 pre-migration 备份。迁移失败不重置或吞错。未来变更必须追加 SQL migration，不能编辑已发布文件。

| 表                | 字段及关系                                                                                                                 |
| ----------------- | -------------------------------------------------------------------------------------------------------------------------- |
| app_settings      | id PK、key UNIQUE、value JSON、created_at、updated_at、version；允许 workspaceName/preferences/autoBackup/legacyImport     |
| model_configs     | id PK、name、provider、base_url、model_name、enabled、credential_ref NULL、created_at、updated_at、version                 |
| agents            | id PK、name、description、agent_type、model_id FK、status、config_json JSON、created_at、updated_at、version               |
| tasks             | id PK、title、description、status、priority、agent_id FK、target、created_at、updated_at、started_at、finished_at、version |
| task_logs         | id PK、task_id FK、log_level、content、created_at                                                                          |
| conversations     | id PK、title、agent_id FK、created_at、updated_at、version                                                                 |
| messages          | id PK、conversation_id FK、role、content、token_input、token_output、created_at                                            |
| token_usage       | id PK、model_id FK、task_id FK、input_tokens、output_tokens、duration_ms、success、created_at                              |
| activities        | id PK、kind、summary、created_at、updated_at、version；保留最近 500 条工作区活动                                           |
| workflows         | id PK、name、graph_json、created_at、updated_at、version；当前单个草稿                                                     |
| workspace_meta    | id=1、revision、initialized、created_at、updated_at                                                                        |
| schema_migrations | version PK、checksum、applied_at                                                                                           |

实体标识 UUID（迁入的旧草稿保留原 ID）；时间 UTC RFC3339。可变实体带 version；日志、用量是事件记录。任务只允许 draft/archived，Agent 仅 offline/disabled；started_at/finished_at 预留运行时，不产生假执行时间。token_usage 输入/输出/耗时非负；无记录时成功率与平均调用耗时为 null。

模型被 Agent/用量引用时 RESTRICT；Agent 被任务/会话引用时 RESTRICT；删除任务级联日志并将用量 task_id 置空；删除会话级联消息。索引覆盖任务状态/时间/Agent、日志任务/时间、会话 Agent/时间、消息会话/时间、用量模型/任务/时间。完整 DDL 以 migrations 文件为准。

## Repository 与事务

SettingsRepository、ModelRepository、AgentRepository、TaskRepository、TaskLogRepository、ConversationRepository、MessageRepository、TokenUsageRepository 集中参数化 SQL 和映射。workspace.rs 负责快照与设置/任务/活动/画布的事务映射。Database service 管理生命周期、迁移、事务与操作分发；页面不能触及 SQL。

所有来自 WebView 的变更在 IMMEDIATE 事务中提交。模型/Agent/会话使用乐观版本检查；工作区要求下一次 revision。故障会回滚整个事务。token_usage/task_logs 写入仅向后续 Rust runtime 开放；当前 UI 没有伪造统计的入口。会话与手动消息支持增删改查。真实统计按近 7/30 个 UTC 日期聚合输入/输出、次数、成功率、平均调用耗时、趋势和模型排行。

## 旧 JSON 导入

SQLite 未初始化时读取 Phase 1 workspace-v1.json，必要时读有效 workspace-v1.backup.json。写入并校验独立的 workspace-v1.import-backup.json 后，在一个事务中导入设置、任务、活动、画布并记录 legacyImport。原文件不删除、不改写。保护副本不完整或与源不一致时停止导入。initialized 标记阻止后续重复导入。浏览器 localStorage 和 demo fixture 均不导入。

升级完成后不要使用旧 Phase 1 程序编辑同一工作区；旧 JSON 仅是历史保护副本，当前数据以 SQLite 为准。

## 备份

- 备份目录固定为 app_data_dir/backups；UI 显示时间、大小、类别和校验结果。
- 手动备份、默认启用的每日自动备份、迁移前备份、恢复前备份使用同一 SQLite Backup API。
- 自动备份在启动或成功写入时检查：每个 UTC 日一份有效自动备份；不是独立后台定时任务。关闭选项持久保存。
- 写入唯一 `.partial` 文件，经完整性检查、关闭、以可写句柄 sync_all 后重命名为 `.sqlite`。未完成文件不会列为可恢复备份。
- 不复制正在写入的主数据库作为一致备份。备份带完整 schema/migration 数据，不含 API Key（本阶段不接收密钥）。
- Backup API 分页执行，30 秒超时返回可见错误，释放未完成事务；避免锁占用导致无限等待。

## 恢复与失败保护

用户先选备份，再输入 RESTORE 二次确认。后端要求固定标识、合法文件名、位于 backups 的真实普通文件、非链接、非空且不超过 512 MB；验证 schema、checksum、integrity、FK 和工作区内容。恢复入口不接受任意路径，不提供外部文件导入选择器。

正常恢复：读只读备份 → 暂存内存库 → 升级/校验 → 提高 revision → 创建当前库 pre-restore 备份 → Backup API 原子替换 → 校验；失败则用保护备份回滚。无法创建保护备份时禁止替换。磁盘/权限导致回滚也无法完成时返回明确错误，保留恢复前备份，需人工检查，绝不报告成功。

启动损坏恢复：无需打开损坏库即可列出备份；独占目录锁 → 验证备份并生成/刷盘 staging 文件 → 写 recovery.pending → 将原 DB/WAL/SHM/journal 移到唯一 recovery-original-\* 目录 → 安装新库 → 清理标记。移动失败尝试原路回滚，保护目录和中断标记不清空。重启看见 pending 会阻止普通初始化。主库缺失但存在备份时同样要求显式恢复。

当前不自动删除备份或故障保护目录；按数据增长需要人工归档，后续增加保留策略。完整性校验不等于密码学真实性或加密；备份包含用户业务文本，应按本地文件管理。

## 安全凭据

credential_ref 已建模，当前只保留 NULL。没有 API Key 输入、前端状态、SQL 字段或日志写入路径。Phase 3 将由 Rust OS Credential Manager/系统凭据服务保存真实密钥，仅把引用写入此表。普通会话/草稿不是密钥存储位置。
