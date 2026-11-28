# AGENTS.md

## Project context

- Workspace: `NEXUS`.
- Product: a local-first AI desktop control center. Phase 0/1 are delivered; current scope includes Phase 2 SQLite persistence. Phase 3+ requires its own implementation plan.
- Stack: Tauri 2 / Rust, React / TypeScript / Vite, Tailwind, Framer Motion, ECharts, React Flow, Zustand, one rusqlite backend with bundled SQLite.
- Read docs/ARCHITECTURE.md before changing module boundaries and docs/DATABASE.md before persistence changes. Root documents are entry points.
- Keep pages, domain rules, stores, repositories and system adapters separate. Never put all application logic in App.tsx.
- Keep demo fixtures separate from real persisted state. Never simulate execution with timers or present sample metrics as real results.
- Phase 2 must not accept API keys. Future secrets belong in the Rust OS credential service; model_configs only reserves credential_ref. No key fields in frontend state, logs or ordinary SQLite tables.
- Pages call Services/stores, Services call typed Repositories/IPC. All SQL lives in Rust database modules. Do not add a second SQL plugin or generic SQL/path IPC.
- Preserve migration files after release; add new versions. Keep transactional writes, revision/version checks, foreign keys, legacy import protection, Backup API and failure recovery intact.
- Never initialize over corrupt, future, unknown or recovery-pending data. Never copy an open WAL database as the sole backup method.

## Working in this workspace

- Follow the user's requested scope. Create scaffolding, install dependencies, or initialize Git when the task calls for those actions.
- Inspect existing files before making changes and preserve unrelated user work.
- Keep changes focused and consistent with the conventions established by the project.
- Do not place credentials, access tokens, or machine-specific secrets in tracked files.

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
- Verify reopen persistence, v1→v2 migrations, rollback, backup/restore, corruption recovery and demo isolation after persistence changes. cargo clippy --locked --all-targets --features test-harness -- -D warnings is the strict Rust check.
- Desktop commands: npm run tauri:dev, npm run tauri:build. Rust checks run via cargo fmt --check and cargo test in src-tauri.
- Desktop scripts add the current user's .cargo/bin to the child PATH. rust-toolchain.toml pins the verified toolchain; README.md contains Windows prerequisites and output locations.
- Commit exact dependency versions and lock files. Do not upgrade major versions without compatibility checks.
- Verify 1366x768 layouts, keyboard focus, loading/empty/error states, persistence and demo isolation.
- Report what changed, what was verified, and any checks that could not be run. Do not claim unperformed checks passed.
