# Phase 3 模型中心实施与验收

更新：2026-12-03。用户已授权进入下一阶段，同时要求默认中文、可切换英文和更清晰的字体。

## 实施计划

1. 保留 Phase 2 架构，先运行前端基线检查，再追加数据库迁移和模型运行服务。
2. Windows 凭据管理器保存密钥；只向前端返回是否已配置。密码输入框为非受控表单，提交后清空，密钥不进入 Zustand、SQLite、日志或备份。凭据绑定模型 ID 和端点，修改端点不得自动携带旧密钥。
3. Rust 适配 Gemini generateContent 和 OpenAI Chat Completions 兼容协议。显式触发连接测试或文本调用；HTTPS，允许本机回环 HTTP；禁止重定向、限制响应大小和超时，无自动重试。数据库锁只覆盖读取和写入；调用期间阻止破坏相关状态的恢复/配置变更。
4. 新增调用记录、模型能力选项、当前模型选择。用量仅采纳服务返回值，缺失用量显示未知，不伪造统计。中断中的调用在重启后标记为中断，不自动重发。
5. 中英文词典与持久化语言偏好覆盖导航、页面、表单和操作反馈。旧工作区缺少语言设置时使用中文；用户录入内容不翻译。
6. 保留布局，使用 Windows 中文系统字体，提高小字字号和对比度，取消影响文本清晰度的缩放/位移动画。
7. 测试本机 HTTP 协议服务器、错误/超时/脱敏、迁移、记录持久化、凭据隔离、中英文切换和 1366×768 页面；执行 TypeScript、前端测试/构建、Rust 测试/Clippy、E2E、桌面构建。

## 范围边界

本阶段只提供文本模型调用和真实连接测试，不接入 CLI/PTY、多 Agent 调度、工具执行、流式输出或自动化。连接测试会发送简短生成请求，可能产生服务费用，界面需明确提示。外部服务实测需要用户自行配置凭据，自动化测试只使用独立测试目录和本机协议服务器。

## 实际交付

后端新增 `src-tauri/src/model_runtime/{mod,credentials,transport,tests}.rs`，数据层新增 `database/model_runtime.rs` 和不可变迁移 `003_model_runtime.sql`。连接和调用采用 reqwest 0.13.5，Windows 原生 CredReadW/CredWriteW/CredDeleteW 管理凭据，零拷贝不是安全承诺：Rust 主动清零持有的临时密钥，JS 输入只作瞬时传递，无法保证运行时和网络库所有内部缓冲都被清零。

前端新增 `domain/models.ts`、`repositories/modelRepository.ts`、`services/modelService.ts`、`stores/modelStore.ts`；重用既有设计组件完成模型工作台、凭据/能力面板、当前模型选择、测试/发送/取消、最近调用和真实统计。保留模型、Agent、任务、会话、工作流与备份功能。

`src/i18n` 包含中英文词典、Context、格式化与词典覆盖测试；全部八页主要界面和操作文案接入。语言保存在 preferences，旧快照自动默认中文。字体优先 Microsoft YaHei UI，正文 14px、小字至少 12px，保留系统抗锯齿，提高暗色辅助文字对比，Dashboard 不再做文字位移动画。布局、圆角、配色与导航结构保留。

## 数据与安全审查

- 已发布 001/002 迁移未修改，数据库升级到 v3。新增模型能力与调用元数据，不保存请求/响应正文。用量缺失保留 NULL 显示未知，统计明确未完整报告次数。
- 密钥不是模型普通字段，不存在前端回读命令；IPC 输入拒绝未知字段。凭据版本绑定端点和协议，配置端点改变即解除引用；备份不含密钥。
- 请求头携带密钥，不在 URL 中传递。仅 HTTPS/回环 HTTP，禁止重定向/代理/自动重试，连接 10 秒/总计 60 秒超时，响应最多 2 MB。上游错误正文不进入日志或界面。
- RuntimeGate 串行化调用与敏感变更；数据库锁不跨网络等待。取消会丢弃网络 future，服务端仍可能计费。完成元数据/用量同事务写入，记录失败明确提醒勿直接重复调用。重启残留请求标记中断，不重发。
- 原生凭据测试使用独立 UUID 测试条目并清理；HTTP 测试只访问本机回环服务器；测试数据库均在标记目录，不触碰用户数据库。
- 自审修复了旧异步状态覆盖、演示模式调用防护、旧端点凭据误用、密码回显、未知用量误作已知统计、连续请求输入框可访问名称及测试桥退出后写入竞态。

## 验证依据

协议依据核验于 2026-12-03：Google 官方 generate-content / text-generation 文档、OpenAI 官方 Python SDK `completion_create_params.py` 和 Chat Completions 文档，系统凭据依据 windows-sys 0.61.2 源码签名。未盲目升级已有主要依赖；新增依赖固定版本并经 Rust 编译与严格 Clippy 验证。

参考地址：

```text
https://ai.google.dev/api/generate-content
https://ai.google.dev/gemini-api/docs/text-generation
https://platform.openai.com/docs/api-reference/chat/create
https://raw.githubusercontent.com/openai/openai-python/main/src/openai/types/chat/completion_create_params.py
```

## 测试记录

- 基线：TypeScript、14 项前端单元测试、Vite 生产构建通过。
- 当前前端：TypeScript、20 项单元测试、Vite 生产构建通过。新增旧语言偏好兼容、词典覆盖、插值不翻译用户内容、异步请求防旧响应、演示隔离、失败后清理测试。
- 当前 Rust：29 项测试通过，`cargo clippy --locked --all-targets --features test-harness -- -D warnings` 通过。涵盖 Windows 原生凭据往返、端点绑定、备份无密钥、两协议真实 HTTP、401 脱敏、超时/取消、v1/v2→v3、历史数据、重启中断、能力版本冲突、调用/统计事务、备份恢复和原有异常保护。
- E2E：完整 10/10 通过（生产资源 + Edge，1366×768，2 workers）。覆盖全部原功能、真实 Rust SQLite、真实回环 HTTP、服务 401 脱敏、未知用量、能力参数、模型选择/调用记录/语言重启持久化、八页双语无横向溢出、字体样式断言。
- 格式检查、git diff --check、Rust fmt 和严格 Clippy 通过。
- `npm run tauri:build` 通过，生成 Windows release EXE 和 NSIS 安装包（3.44 MiB）。`node scripts/desktop.mjs info` 再次确认 MSVC、WebView2、Rust 1.100.1、Node 26.5.0 环境正常。保留已验证 Tauri 2.12 版本组合，不因检测到更新而更换依赖。
- 截图已检查，保存在 `artifacts/phase3/`：dashboard-zh-1366.png、settings-en-1366.png、models-zh-1366.png、models-en-1366.png。英文品牌副标题换行已收紧字距。
- 发布 EXE 实际启动，窗口标题为「NEXUS · AI 控制中心」，进程响应正常。2026-12-03 15:27（Asia/Shanghai）由应用自动迁移用户数据库 v2→v3，并生成 pre-migration 一致备份；只读核验 integrity_check=ok，原有 1 条任务保留，模型/Agent/会话/消息/用量/调用仍为 0，无测试数据污染。

## 交付结论

本阶段没有未解决的 P0/P1 阻断项。可进入 Phase 4 的规划与实现；本阶段保留的 P2 范围和发行限制见 TECH_DEBT.md。原生窗口仅验证启动响应和真实数据升级，没有声称完成原生点击自动化、安装/卸载或外部服务计费验收。

启动文件：`src-tauri/target/release/nexus-desktop.exe`；安装文件：`src-tauri/target/release/bundle/nsis/NEXUS_0.1.0_x64-setup.exe`。

## 限制与下一阶段

没有使用用户真实密钥测试外部付费服务；实际模型/权限/配额由用户在桌面配置并测试。当前无流式、多模态、工具执行、Responses 或 CLI。模型结果留在当前内存，Memory 仍为手动上下文记录。Windows 安装包未签名，安装/卸载流程和原生窗口点击自动化不计为通过。字体实际观感仍取决于系统缩放与显示器。

下一阶段建议 Phase 4：制定 PTY/CLI 权限、工作目录、任务状态与异常恢复计划后，接入 Codex/Gemini CLI。不得把模型配置存在视为 Agent 在线。
