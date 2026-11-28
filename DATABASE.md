# NEXUS 数据设计

本文件是 Phase 2 的设计约束，Phase 1 不创建 SQLite 数据库。

## 通用规则

SQLite 数据由 Rust 服务统一访问，位于应用数据目录。启用 foreign_keys、WAL、busy_timeout；时间为 UTC ISO-8601，ID 为 UUID；可变实体包含 created_at、updated_at、version（乐观锁），删除使用明确事务及外键策略。

## 计划表结构

| 表                | 主键与关键字段                                                                                                    | 关系/索引                                  |
| ----------------- | ----------------------------------------------------------------------------------------------------------------- | ------------------------------------------ |
| schema_migrations | version PK, checksum, applied_at                                                                                  | 只追加，校验历史迁移                       |
| workspaces        | id PK, name, timestamps, version                                                                                  | 单工作区起步，保留扩展边界                 |
| settings          | key PK, value_json, updated_at, version                                                                           | 非敏感设置                                 |
| model_profiles    | id PK, provider, base_url, model_id, capabilities_json, secret_ref, timestamps, version                           | provider 索引；不含密钥                    |
| agents            | id PK, workspace_id FK, name, adapter, config_json, timestamps, version                                           | workspace_id 索引                          |
| tasks             | id PK, workspace_id FK, parent_id FK nullable, title, description, status, timestamps, version                    | workspace/status/created_at 组合索引       |
| task_runs         | id PK, task_id FK, agent_id FK nullable, state, started_at, finished_at, error_code                               | task_id、state 索引                        |
| model_calls       | id PK, model_profile_id FK, task_run_id FK nullable, status, input_tokens, output_tokens, duration_ms, created_at | model/time 索引；Token 非负、未知值为 NULL |
| activities        | id PK, workspace_id FK, kind, summary, entity_id, created_at, version                                             | workspace/time 索引，脱敏摘要              |
| workflows         | id PK, workspace_id FK, name, graph_json, timestamps, version                                                     | graph schema 独立版本                      |
| workflow_runs     | id PK, workflow_id FK, state, context_json, started_at, finished_at                                               | workflow/time 索引                         |
| memories          | id PK, workspace_id FK, type, title, content, source_ref, timestamps, version                                     | FTS5 content/title；向量检索另行决策       |
| memory_links      | id PK, source_id FK, target_id FK, relation, timestamps, version                                                  | source/target/relation 唯一                |
| schedules         | id PK, workflow_id FK, rule, timezone, enabled, next_run_at, timestamps, version                                  | next_run_at 索引                           |

## 状态与事务

任务草稿为 draft；后续运行状态机 queued → running → completed/failed/cancelled，不允许前端直接修改运行状态。运行重启后 reconciliation 将失联进程标记 interrupted 并记录原因，不假定仍运行。调用记录与用量更新在同一事务，未知 Token 不填伪造零值。

## 迁移与恢复

1. 启动获取数据库锁，检查版本与 migration checksum。
2. 首次 JSON 导入只处理校验通过的真实 workspace-v1，不读取 demo fixture。
3. 迁移前创建快照；每个迁移事务化；失败回滚并给出可操作错误。
4. 检测不支持的未来版本时只读退出，禁止覆盖。
5. 使用 SQLite backup API 生成一致备份，不直接拷贝正在写入的 WAL 文件。
6. 恢复前验证 integrity_check、schema、manifest 和文件大小；关闭连接，备份当前库，再原子替换。
7. 密钥不进入数据库/导出包/日志；secret_ref 缺失时要求重新配置。

## Phase 1 过渡数据

桌面保存带 schemaVersion=1 的 JSON 文件与有效备份；工作区名、偏好、任务草稿、活动、工作流草稿在启动时校验。文件损坏的恢复路径必须可见。Phase 1 不是数据库 CRUD 或备份管理功能的替代交付。
