# NEXUS 实际架构 · Phase 2

更新：2026-11-28。本文是当前架构的唯一规范；根目录 ARCHITECTURE.md 为入口。Phase 0/1 设计系统、八页结构及草稿功能保留。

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

命令仅有 `runtime_info`、`load_workspace`、`save_workspace`、`data_request`、`recovery_request`。DataRequest 是 Rust tagged enum，camelCase 字段，输入拒绝未知字段；TS DataContract 定义每个动作的输入输出。不接收任意 SQL 或任意文件路径。

数据库操作在阻塞线程执行，UI 无同步磁盘阻塞。错误通过校验/冲突/外键/锁/磁盘/结构/完整性等可读消息返回；SQL、密钥、消息内容不写日志。页面显示加载态、空态、行内错误、toast 与刷新入口。启动失败有备份恢复面板，绝不自动清空数据库。

## 安全与阶段边界

- Phase 2 只保存非敏感模型元数据，credential_ref 预留且当前为 NULL。没有 API Key 表单/命令，也没有凭据写入。Phase 3 才接 Rust OS 凭据服务与真实模型请求。
- Base URL 必须 HTTP(S)，拒绝用户名、密码、查询参数和片段。自定义端点当前不会被调用。
- Agent 只有 offline/disabled；任务只支持 draft/archived。执行、命令、PTY、调度尚未接入。
- task_logs/token_usage 写入口只供后续 Rust runtime 使用；WebView 只能读取。集成用量 fixture 仅进入带测试标记的独立目录。
- 会话界面只保存用户手动记录，不伪造 assistant 回复或 Token 数。
- 生产 CSP 限制到应用资源与 IPC；无 shell、HTTP 或通用文件权限插件。

## 备份与恢复

详见 DATABASE.md。正常恢复使用 SQLite Backup API，恢复前生成保护备份；恢复后校验失败会回滚。启动故障恢复先验证备份、建立新文件并刷盘，然后在独占锁下将旧 DB/WAL/SHM/journal 移至独立保护目录。recovery.pending 标记阻止中断后的静默建库。

## 设计系统与性能

保留 canvas/sidebar/surface/elevated 背景层级、8/12/16px 圆角、4px 间距基数、lucide 图标、紫色主操作/绿色正常/琥珀预览/红色错误。新增表单继续使用 Button、Modal、Badge、SectionHeading；列表限制滚动。1366×768 为验收基准。图表有 ResizeObserver/销毁，重页面懒加载，动效遵循系统及用户减少动效设置。

已知容量限制及后续工作见 TECH_DEBT.md，不为 Phase 3/4 提前引入复杂运行时。
