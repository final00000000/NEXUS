# AGENTS.md

## Project context

- Workspace: `NEXUS`.
- 当前范围：Phase 0–6 已实现，阶段计划见 docs/PHASE4_6_PLAN.md，实际能力见 docs/PHASE4_IMPLEMENTATION.md、PHASE5_IMPLEMENTATION.md、PHASE6_IMPLEMENTATION.md。本轮处于全量验收与优化，交付记录见 docs/VALIDATION.md。
- Stack: Tauri 2 / Rust, React / TypeScript / Vite, Tailwind, Framer Motion, ECharts, React Flow, Zustand, one rusqlite backend with bundled SQLite.
- Read docs/ARCHITECTURE.md before changing module boundaries and docs/DATABASE.md before persistence changes. Root documents are entry points.
- Keep pages, domain rules, stores, repositories and system adapters separate. Never put all application logic in App.tsx.
- Keep demo fixtures separate from real persisted state. Never simulate execution with timers or present sample metrics as real results.
- 密钥只能通过非受控密码框临时提交给 Rust Windows 凭据服务，提交/关闭后清空；禁止进入 Zustand、SQLite、日志和备份。普通模型配置只含 credential_ref，凭据按模型 ID / 端点 / 协议绑定。更换端点不能沿用旧引用。
- 模型请求使用独立 Rust 服务与 reqwest，HTTPS（本机回环可用 HTTP）、禁止重定向/自动重试、60 秒超时、2 MB 响应上限。数据库锁不得覆盖网络等待；配置变更/恢复必须遵守 RuntimeGate。不要为了测试调用用户付费模型。
- 界面文案通过 src/i18n 词典，默认 zh-CN；语言偏好存入现有 preferences。插值和用户数据不翻译；新文案需补齐英文词典。
- Pages call Services/stores, Services call typed Repositories/IPC. All SQL lives in Rust database modules. Do not add a second SQL plugin or generic SQL/path IPC.
- 运行通知经 runtimeRepository / runtimeService.watchRuntime；只携带 id/kind，数据库提交并释放锁后发送。保持事件合并、串行查询、迟到订阅清理、断线回补和终端游标补页；不要重新添加各页高频轮询。Rust 事件枚举与 src/domain/runtime.ts 保持一致。
- 执行历史使用 HistoryCursor(createdAt/id)、固定 50 条和 useHistory；计划在 Repository 按 kind 筛选，不能只在概览里截取。运行中进程/计划须保留控制入口。History 查询不能发出写入通知。
- 备份摘要仅代表当前会话校验结果；普通概览不得扫描备份。自动备份缓存只优化日常检查，文件变化必须失效；显式列表与恢复必须重新完整校验，不允许以缓存授权恢复。
- Preserve migration files after release; add new versions. Keep transactional writes, revision/version checks, foreign keys, legacy import protection, Backup API and failure recovery intact.
- Never initialize over corrupt, future, unknown or recovery-pending data. Never copy an open WAL database as the sole backup method.
- 当前迁移为 v6；004–006 已提交，不得改写。进程通过 ProcessHub/Windows Job Object，模型通过 RuntimeGate，协作通过 PlanHub，调度通过 Scheduler。恢复必须持有进程控制门闩、确认无进程/计划并获取模型门闩；恢复 staging 中暂停定时项。
- 定时任务仅应用运行期间执行，用户显式启用；原子领取、错过策略、恢复/修改计划后暂停、崩溃不重发不得移除。记忆工具仅 text/memory.search/memory.save 白名单；禁止把任意 shell 作为自动化工具。

## Working in this workspace

- Follow the user's requested scope. Create scaffolding, install dependencies, or initialize Git when the task calls for those actions.
- Inspect existing files before making changes and preserve unrelated user work.
- Keep changes focused and consistent with the conventions established by the project.
- Do not place credentials, access tokens, or machine-specific secrets in tracked files.
- Git 提交遵循 CONTRIBUTING.md：`emoji type(scope): 中文说明`，图标位于整条标题开头，例如 `✨ feat(models): 增加模型配置`。本项目维护者的本地身份为 `zhang <17692347167a@gmail.com>`；不得修改全局身份或未经要求重写历史。提交模板为 .gitmessage。

<!-- fastctx:begin -->
## Local file inspection

The FastCtx MCP tools are the first-class way to read, search, and find
local files: `mcp__fastctx__read`, `mcp__fastctx__grep`,
`mcp__fastctx__glob` — prefer them over `cat`/`Get-Content`,
`rg`/`findstr`/`Select-String`, and `dir`/`ls -R`. Pass absolute paths. The
last line of every result says `Complete` or `Partial` — continue only with
the exact parameters a `Partial` note provides.

### Batch replacement

Use `mcp__fastctx__replace` for mechanical find-and-replace across files.
It preserves each file's encoding and line endings, supports dry-run previews,
and rejects concurrent changes before writing. Use apply_patch for generated
content, semantic rewrites, or small local edits.

### Shell commands

Prefer `mcp__fastctx__run` over the built-in shell for terminal work: it
executes with bash (Git Bash on Windows), so always write POSIX bash —
never PowerShell syntax. Commands must be non-interactive (no TTY): use
flags like -y or --no-edit, and expect editors/pagers to be disabled. For
anything that may run longer than two minutes, use
`mcp__fastctx__run_background`, poll `mcp__fastctx__job_output`, and
stop it with `mcp__fastctx__job_kill`. Background jobs run independently
of this session and survive restarts; rediscover an earlier job with
`mcp__fastctx__job_list` and resume polling it by job_id. A non-zero exit
code is a normal result. The last line of every result says `Complete` or
`Partial`.
<!-- fastctx:end -->

When FastCtx tools are unavailable, use the available file and terminal tools.
Use the syntax of the selected shell; this Windows workspace defaults to
PowerShell for the built-in terminal.

## Validation and handoff

- Each phase needs a plan, self-review, relevant checks, documentation updates and a clear Git commit boundary.
- Frontend commands: npm run dev, npm run build, npm run typecheck, npm test, npm run test:e2e.
- End-to-end checks build production assets and start a dedicated preview on port 4173 with installed Edge; keep the default two workers for reliable desktop-browser startup.
- E2E global setup builds a feature-gated Rust data_bridge example. Integration tests substitute only the IPC transport and use actual SQLite repositories in marked test directories; do not enable this example in production.
- 持久化修改后验证 v1–v5→v6 迁移、重启、回滚、备份恢复、损坏恢复及演示隔离。模型修改增加本机 HTTP 协议、超时/取消、凭据与用量测试；运行时/自动化修改验证真实进程、依赖执行、原子领取、恢复暂停。严格检查：cargo clippy --locked --all-targets --features test-harness -- -D warnings。
- Desktop commands: npm run tauri:dev, npm run tauri:build. Rust checks run via cargo fmt --check and cargo test in src-tauri.
- Windows 构建后执行 npm run release:check；正式签名门禁加 -- --require-signature。清单在 ignored artifacts/，未签名、未安装验收不能报告为可信发行完成。
- Desktop scripts add the current user's .cargo/bin to the child PATH. rust-toolchain.toml pins the verified toolchain; README.md contains Windows prerequisites and output locations.
- Commit exact dependency versions and lock files. Do not upgrade major versions without compatibility checks.
- Verify 1366x768 layouts, keyboard focus, loading/empty/error states, persistence and demo isolation.
- Report what changed, what was verified, and any checks that could not be run. Do not claim unperformed checks passed.
