# Phase 4 进程运行时实施记录

日期：2026-12-04。实施计划见 PHASE4_6_PLAN.md。

## 实现

追加 004_execution.sql，task_runs/run_logs 保存每次执行及分块输出；任务草稿仍独立维护，避免快照覆盖运行状态。Rust execution 模块集中管理进程；页面经类型化 Service/Repository 调用 execution_request。交互 PowerShell 使用 portable-pty 0.9.0 / Windows ConPTY，非交互命令和 Codex/Gemini 使用管道。前端 xterm 5.5.0 支持输入、尺寸变化、标签切换、取消与重启历史。

Windows Job Object 负责结束进程树；最多四个进程；非交互默认 15 分钟超时，单个输出流最多 2 MiB。应用退出终止进程，重启把遗留 running 标记 interrupted，不自动重复执行。恢复数据库与进程启动共用控制锁，仍有进程时拒绝恢复。Dashboard 与 Agent 状态从真实执行记录计算。

本机验证 CLI：Codex 0.173.0、Gemini 0.72.0。Codex 使用 exec / read-only，Gemini 使用 plan；用户自行完成 CLI 登录。未运行任何付费模型任务。PowerShell 是用户本机权限，不是沙箱；界面明确执行目录与输出持久化。常见凭据格式脱敏属于尽力保护，不能检测任意秘密，禁止在终端输入凭据。

## 验证

- Rust 33 项测试通过，包括真实命令输出、退出码、取消、超时、重启历史、遗留中断、UTF-8、PTY 输入/调整尺寸/结束，以及全部原数据库/模型测试。
- TypeScript、20 项前端测试、生产构建通过；严格 Clippy 通过。
- 新增真实进程 Edge E2E 通过，原工作区 5 项回归通过；八页导航第一次在工作流懒加载时超时，错误快照显示正常加载态而非页面崩溃，独立复跑通过（5.8 秒）。最终仍执行完整回归。
- Vitest 3.2.7 存在 mocker/tinypool 安全告警，已核验 Node/Vite peer 范围并升级至 4.1.12，全部前端测试通过，npm 审计为 0 项告警。

## 后续

Phase 5 在此基础上增加协作计划与结果汇总，Phase 6 增加记忆和定时工作流。最终交付仍需完整 E2E、发布构建和界面自查。
