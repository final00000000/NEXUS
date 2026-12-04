# AGENTS.md

## Project context

- Workspace: `NEXUS`.
- 当前范围：Phase 0–3 已交付，用户已授权连续实施 Phase 4–6 并自测、自查、优化。阶段计划见 docs/PHASE4_6_PLAN.md；按进程运行时 → 多 Agent 协作 → 记忆与自动化顺序推进。
- Stack: Tauri 2 / Rust, React / TypeScript / Vite, Tailwind, Framer Motion, ECharts, React Flow, Zustand, one rusqlite backend with bundled SQLite.
- Read docs/ARCHITECTURE.md before changing module boundaries and docs/DATABASE.md before persistence changes. Root documents are entry points.
- Keep pages, domain rules, stores, repositories and system adapters separate. Never put all application logic in App.tsx.
- Keep demo fixtures separate from real persisted state. Never simulate execution with timers or present sample metrics as real results.
- 密钥只能通过非受控密码框临时提交给 Rust Windows 凭据服务，提交/关闭后清空；禁止进入 Zustand、SQLite、日志和备份。普通模型配置只含 credential_ref，凭据按模型 ID / 端点 / 协议绑定。更换端点不能沿用旧引用。
- 模型请求使用独立 Rust 服务与 reqwest，HTTPS（本机回环可用 HTTP）、禁止重定向/自动重试、60 秒超时、2 MB 响应上限。数据库锁不得覆盖网络等待；配置变更/恢复必须遵守 RuntimeGate。不要为了测试调用用户付费模型。
- 界面文案通过 src/i18n 词典，默认 zh-CN；语言偏好存入现有 preferences。插值和用户数据不翻译；新文案需补齐英文词典。
- Pages call Services/stores, Services call typed Repositories/IPC. All SQL lives in Rust database modules. Do not add a second SQL plugin or generic SQL/path IPC.
- Preserve migration files after release; add new versions. Keep transactional writes, revision/version checks, foreign keys, legacy import protection, Backup API and failure recovery intact.
- Never initialize over corrupt, future, unknown or recovery-pending data. Never copy an open WAL database as the sole backup method.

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
- 持久化修改后验证 v1/v2→v3 迁移、重启、回滚、备份恢复、损坏恢复及演示隔离。模型修改增加本机 HTTP 协议、超时/取消、凭据与用量测试。严格检查：cargo clippy --locked --all-targets --features test-harness -- -D warnings。
- Desktop commands: npm run tauri:dev, npm run tauri:build. Rust checks run via cargo fmt --check and cargo test in src-tauri.
- Desktop scripts add the current user's .cargo/bin to the child PATH. rust-toolchain.toml pins the verified toolchain; README.md contains Windows prerequisites and output locations.
- Commit exact dependency versions and lock files. Do not upgrade major versions without compatibility checks.
- Verify 1366x768 layouts, keyboard focus, loading/empty/error states, persistence and demo isolation.
- Report what changed, what was verified, and any checks that could not be run. Do not claim unperformed checks passed.
