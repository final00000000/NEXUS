# NEXUS 数据库

当前实现和数据安全规范见 [docs/DATABASE.md](docs/DATABASE.md)。使用 Rust rusqlite、统一 Repository、版本迁移及一致性备份恢复；Phase 3 已升级至数据库 v3，新增模型能力与调用记录。完整 DDL 位于 src-tauri/migrations。
