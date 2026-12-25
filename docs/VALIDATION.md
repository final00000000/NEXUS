# NEXUS 验证记录

## 2026-12-18：调度状态一致性与失败诊断

本轮目标：调度领取成功后，若派发回写无法匹配到仍处于 `dispatching` 的领取记录，必须明确失败，不能静默报告状态已持久化；计划执行中失败时，定时历史也应保留失败步骤的错误原因。

| 检查           | 已执行结果                                                                        |
| -------------- | --------------------------------------------------------------------------------- |
| 定向 Rust 回归 | `scheduled_plan_failure_includes_step_error_in_schedule_history`：1/1 通过        |
| 自动化模块测试 | `cargo test --locked automation::tests`：6/6 通过                                 |
| 全量 Rust 测试 | `cargo test --locked`：46/46 通过                                                 |
| 严格 Clippy    | `cargo clippy --locked --all-targets --features test-harness -- -D warnings` 通过 |
| Rust 格式      | `cargo fmt --check` 通过                                                          |

派发回写回归覆盖重启后已中断的领取和无效领取 ID，并确认状态/planRunId 未被错误改写。失败诊断回归使用不存在的模型 ID，在不发起网络请求的情况下，通过定时历史分页请求验证计划失败后能显示 `MODEL_NOT_FOUND`。测试先复现了历史 `error=null`，再于状态同步中复制首个失败步骤的错误码。未执行前端、E2E 或桌面构建。

## 2026-12-04：历史分页、备份性能与发行检查

本轮实际实现见 HISTORY_BACKUP_PLAN.md，自审见 REVIEW.md，发行条件见 RELEASE.md。沿用 SQLite v6、既有 UI 和依赖版本。

| 检查                         | 已执行结果                                                                                                               |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| TypeScript / Vite / 前端测试 | npm run check 通过，30/30；最终交互保护后 npm test 再次 30/30，E2E/桌面构建重新编译生产资源                              |
| Rust                         | cargo test --locked 44/44；cargo fmt --check、严格 Clippy（all-targets + test-harness）通过                              |
| 完整 Edge E2E                | 17/17，1366×768，2 workers，2.6 分钟                                                                                     |
| 最后局部回归                 | 最后交互保护修改后，历史/备份及工作区回归 8/8，1.0 分钟                                                                  |
| 数据库新增测试               | 231 条/类型、相同时间戳、插入后游标稳定、类型隔离、定义删除保留历史、非法游标、旧 running/主键读取                       |
| 备份新增测试                 | 三次保存和概览查询触发 0 次备份内容校验；文件损坏/删除后重新检查；损坏恢复拒绝；路径错误警告及恢复后清除；原导入警告保留 |
| 新增 UI 测试                 | 205 条/类型 SQLite fixture，旧终端输出请求/计划结果、事件保留当前页、错误重试、备份刷新仅一次列表请求                    |
| 视觉                         | 已检查真实测试库的 Workflow 历史分页截图；无横向溢出，原字体/间距/双语保留                                               |
| 格式与依赖                   | Prettier、git diff --check 通过；npm audit 0 vulnerabilities；已发布迁移和 lock 文件无修改                               |
| Windows 产物                 | npm run tauri:build 最终成功生成 EXE 与 NSIS                                                                             |
| 本机发行检查                 | release:check 通过，两个产物 NotSigned；严格 --require-signature 按预期返回失败，未报告签名通过                          |
| 原生启动                     | release EXE 实际启动，Responding=True，标题 NEXUS · AI 控制中心；只关闭本轮启动的验证实例，正常退出                      |
| 用户数据                     | 启动前后 v6、integrity_check=ok、原 1 条任务完整行摘要相同；没有写入验收记录                                             |

如实记录过程失败：首次完整回归 17/17 通过；交互保护后的局部回归曾 7/8，一项真实 PowerShell 进程在默认 5 秒断言内仍 running。仅将此进程等待调整为与已有进程测试一致的 20 秒预算，最终 8/8。发行脚本初次签名检查因继承 PowerShell 7 模块目录无法加载 Windows PowerShell 安全模块，已隔离子进程模块路径，随后正确读到 NotSigned。旧包检查曾因产物早于源码返回非零，最终重新打包后本机检查通过。

最终产物（覆盖下方旧记录）：

- `src-tauri/target/release/nexus-desktop.exe`：14,687,232 字节，SHA-256 `6CE6399786DB23FB30137608551D260E3BD21B7DAA30A3FB78E94E8415331DBF`。
- `src-tauri/target/release/bundle/nsis/NEXUS_0.1.0_x64-setup.exe`：3,956,254 字节，SHA-256 `FCD14B564930FE5E0BE1656214309B9169AC98A3EC735DFC32B3B07B219C522B`。
- 本机检查清单：`artifacts/release-check.json`；严格模式：`artifacts/release-check-signed.json`，不提交到 Git。
- 用户任务完整行 JSON 摘要启动前后均为 `6BD406F2FD2C829BE41EF603F4D723A9F23802238D7F6D067092A5495EBCC301`。

未执行：可信代码签名、NSIS 安装/升级/卸载、更新发布、付费模型/CLI 账户调用、原生窗口逐控件点击。没有已知本轮 P0/P1 阻断问题，剩余边界记录为 TECH_DEBT.md 的 P2。

## 2026-12-04：运行反馈与空闲查询增强

本轮实施与自审见 IMPROVEMENTS_20261204.md、REVIEW.md。

| 检查                         | 已执行结果                                                                      |
| ---------------------------- | ------------------------------------------------------------------------------- |
| TypeScript / 前端测试 / Vite | `npm run check` 通过，30/30 前端测试                                            |
| Rust                         | `cargo test --locked` 42/42；fmt、严格 Clippy（all-targets + test-harness）通过 |
| 完整 E2E                     | 最终 15/15，Edge 1366×768、2 workers、2.3 分钟                                  |
| 新增事件回归                 | 真实进程事件、无换行尾部输出、任务日志、分析页更新、空闲与结束后查询次数通过    |
| 订阅生命周期                 | 事件合并、读取竞争、重连、迟到订阅/响应、前台恢复和游标补页通过                 |
| 依赖/格式                    | npm audit 0 vulnerabilities；Prettier、git diff --check 通过                    |

首次完整回归为 14 通过/1 失败：新增任务日志用例的精确标签定位超时。补齐可访问名称后，局部用例和最终 15 项全部通过。保留真实失败记录，不将首次运行记为全通过。

生产事件订阅使用已安装 Tauri 2 的 `listen` / `unlisten` 契约；浏览器桥转发正式 Rust 事件，但不等同原生 WebView 的逐控件验收。未调用用户付费模型，未执行安装/卸载和代码签名。Node module.register 与测试颜色环境提示仍为工具链提示。

`npm run tauri:build` 成功，最新产物（本节覆盖下方历史产物信息）：

- `src-tauri/target/release/nexus-desktop.exe`：14,767,104 字节，SHA-256 `2FD8B4CB0B0F4F56E7A89DE85B489EEBD37D6E6C70BC02949E244209DB52D7AC`。
- `src-tauri/target/release/bundle/nsis/NEXUS_0.1.0_x64-setup.exe`：3,947,376 字节，SHA-256 `96DB79483133C263C4EC1D2B38860179997A841A83BCB4A603E399BF18D2F73B`。
- release EXE 实际启动，进程 Responding=True，窗口标题为 `NEXUS · AI 控制中心`，检查后正常关闭本轮验证实例。
- 用户库保持 v6、`integrity_check=ok`、原有 1 条任务；启动前后任务行（sqlite3 JSON 输出）的 SHA-256 均为 `6BD406F2FD2C829BE41EF603F4D723A9F23802238D7F6D067092A5495EBCC301`。没有向用户库写入测试记录。

## 2026-12-04：Phase 4–6 最终验收

| 检查                  | 已执行结果                                                                                                |
| --------------------- | --------------------------------------------------------------------------------------------------------- |
| TypeScript / 前端构建 | npm run check 通过；最终桌面构建再次编译生产资源                                                          |
| 前端单元测试          | 20/20，含静态双语词典覆盖、持久化、保存队列、错误与演示隔离                                               |
| Rust 测试             | 41/41，真实 Windows 进程/PTY、SQLite、迁移、HTTP、凭据、协作、记忆、调度                                  |
| 完整 E2E              | 14/14，Edge 1366×768、2 workers，2.1 分钟；其中定时用例实际等待一分钟触发                                 |
| 最后局部回归          | 协作表单与结果保存改进后计划 E2E 1/1 再次通过（3.9 秒）                                                   |
| Rust 静态检查         | cargo fmt --check、严格 Clippy --locked --all-targets --features test-harness -- -D warnings 通过         |
| 格式/空白/依赖        | Prettier、git diff --check 通过；npm audit 0 vulnerabilities                                              |
| Windows 构建          | Tauri release EXE 与 x64 NSIS 安装包生成成功                                                              |
| 数据库升级            | v1/v2/v3/v4/v5→v6 测试通过；已发布 001–003 迁移未修改                                                     |
| 原生启动与用户库      | release EXE 实际启动并响应，窗口标题 NEXUS · AI 控制中心；用户库 v3→v6，integrity_check=ok；重启后仍为 v6 |
| 用户数据保留          | 原有 1 条任务完整行 SHA-256 升级前后及重启后相同；模型/Agent 仍为 0，没有导入验收数据                     |
| 视觉检查              | 已查看真实测试数据的 Memory/Workflow 1366×768 截图；八页双语、字号和无横向溢出由 E2E 验证                 |

本轮测试覆盖：真实命令退出码/输出/取消/超时、ConPTY 实际输入（断言拼接后的输出而非回显）、跨读取边界凭据过滤；DAG 环与缺失依赖、模型→Agent 上下文、失败阻断、取消、历史与备份；记忆 CRUD/标签搜索/关联回滚/重启、工作流归档检索；定时领取不重复/错过周期/崩溃不重发/编辑暂停/恢复暂停。

自查修复：删除计划后仍展示历史、动态表单可访问名称、执行日志收尾失败反馈、完整分页读取协作 CLI 输出、模型型 Agent 在线状态、避免计划与子进程重复计数、真实执行耗时统计、任务生命周期日志、关闭已结束终端标签、过时阶段提示、表单忙时禁改与模态错误展示、CLI prompt 参数边界。

未执行或不宣称通过：用户付费模型/CLI 账户调用、原生窗口逐控件自动点击、NSIS 安装/卸载、商业代码签名、所有显示器的 ClearType 观感、macOS/Linux。原生窗口访问工具此前拒绝访问，当前使用真实 Rust/SQLite/HTTP/进程集成、Edge UI 及原生启动/重启证据，不将浏览器测试称为原生点击验收。

能力边界详见 TECH_DEBT.md；没有已知未处理 P0/P1。阶段交付见 PHASE4_IMPLEMENTATION.md、PHASE5_IMPLEMENTATION.md、PHASE6_IMPLEMENTATION.md。

最终产物（2026-12-04）：

- `src-tauri/target/release/nexus-desktop.exe`：14,727,680 字节，SHA-256 `67017DD7E09BC6AFCFC135CF315859CD5512477FA433E171AAE1533256D38C25`。
- `src-tauri/target/release/bundle/nsis/NEXUS_0.1.0_x64-setup.exe`：3,945,827 字节，SHA-256 `E7A70589BB5016CA5762980D29C77EAD70327804D6BDD06E1A7243E5AFCCB53E`。
- 用户迁移前保护备份已生成；原任务完整行 SHA-256 在升级/重启前后均为 `a529ce6e6db162908a88106bb32a38b9047c2a668519d15f13ac0eecd54a01a0`。验收没有修改该任务正文。

## Phase 0 / Phase 1 历史验证

> 2026-12-03：当前 Phase 3 验收见 [PHASE3_IMPLEMENTATION.md](PHASE3_IMPLEMENTATION.md)。20 项前端测试、29 项 Rust 测试、10 项完整 E2E、TypeScript、Vite、严格 Clippy、格式检查和 Windows EXE/NSIS 构建通过。模型协议实测使用本机 HTTP 服务，Windows 系统凭据使用独立测试条目；未调用用户付费模型。

> 以下为 Phase 0/1 历史记录。2026-11-28 追加的 Phase 1 审查修复与 Phase 2 最终验收见 [PHASE2_IMPLEMENTATION.md](PHASE2_IMPLEMENTATION.md)：14 项前端测试、21 项 Rust 测试、8 项 E2E、严格 Clippy、生产构建和 Windows EXE/NSIS 构建通过。原生程序实际启动并完成 SQLite 导入与重启读取验证；原生点击自动化和安装/卸载不在已通过范围。

日期：2026-11-28（Asia/Shanghai）。本文件只记录已实际执行的结果，待执行项目明确标记。

## 已完成

| 检查           | 结果                                                                                                                          |
| -------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| 环境检查       | Node 26.5.0 / npm 11.17.0 / WebView2 158.0.4370.45                                                                            |
| Windows 工具链 | MSVC Build Tools 17.14.45 / Windows SDK 10.0.26100.0 / Rust & Cargo 1.100.1                                                   |
| Tauri 环境诊断 | node scripts/desktop.mjs info 全部 Windows prerequisites 通过                                                                 |
| 依赖安装       | npm install 成功，无 peer dependency 冲突；package-lock.json 已生成                                                           |
| TypeScript     | npm run typecheck 通过                                                                                                        |
| 单元测试       | 13/13 通过，涵盖数据契约、任务生命周期、并发队列、演示隔离、存储失败、备份恢复和陈旧版本保护                                  |
| 浏览器验收     | 生产资源预览 + 本机 Edge，6/6 通过（2 workers，49.7 秒）                                                                      |
| 页面与交互     | 八页、1366×768 无横向溢出、侧栏持久化、Ctrl+K、草稿 CRUD、主题/名称保存、画布连线/删除/保存、离开提示、终端标签、损坏数据保护 |
| 前端生产构建   | Vite 7.3.8 构建成功，重型图表/画布独立拆包                                                                                    |
| 运行时依赖审计 | npm audit --omit=dev：0 个已知漏洞                                                                                            |
| 代码格式       | npm run format:check 通过                                                                                                     |
| Git 空白检查   | git diff --check 通过                                                                                                         |
| 视觉复核       | 八页深色截图、1440×1000 和浅色 1366×768 已检查；辅助字号、小高度侧栏、图形间距已调整                                          |

浏览器截图由 scripts/capture.mjs 生成，位于 artifacts/screenshots（不提交 Git）。测试输出位于 test-results（不提交 Git）。

## 桌面验收结果

- Cargo.lock 已生成，固定 436 个依赖包；依赖下载和开发配置编译完成。
- Rust 单元测试：5/5 通过，覆盖真实文件持久化/备份恢复、未来 schema 保护、陈旧写入/悬空连接拒绝、损坏文件保护、并发写入互斥。
- `cargo clippy --all-targets -- -D warnings` 通过；`cargo fmt --check` 通过。
- Tauri Windows 生产构建与 NSIS 安装包：最终构建通过，生成 9,262,592 字节的 x64 EXE 和 2,274,368 字节的 NSIS 安装包。
- 原生窗口启动：用户手动启动成功；窗口列表确认存在 `NEXUS · AI Control Center`，进程来自本项目 release EXE。
- 原生界面自动验收：computer-use 在用户授权及手动启动后仍返回 `Computer Use was not approved to use nexus-desktop`，未执行原生点击/输入检查。
- 跨重启持久化：用户手动确认顶部显示 Desktop，创建“桌面持久化验收”任务草稿，关闭并重新打开应用后草稿仍在。此项为用户手动验收，自动化文件级行为另由 5 项 Rust 测试验证。

最终产物：

- `src-tauri/target/release/nexus-desktop.exe`，SHA-256 `9EC5B7506270138E75F876FAEEBC13F1757B0B92144A0639659D4389E96D0118`。
- `src-tauri/target/release/bundle/nsis/NEXUS_0.1.0_x64-setup.exe`，SHA-256 `321C7EA2510CEEC628B7376A6FD378747C7804A81647A9188FE27D2F8E3E861C`。
- NSIS 安装包生成成功；没有运行安装/卸载流程。应用启动验收使用 release EXE。

## 已知限制

- 当前是 Phase 1 基础工程，模型调用、CLI/PTY、Agent 调度、SQLite、知识检索、自动化执行尚未实现，页面内已明确说明。
- 浏览器数据属于独立预览，不会自动同步到桌面。桌面真实数据位于 Settings 显示的应用数据目录。
- Vite 在 Node 26 上有 module.register 弃用提示；不影响已验证构建。测试运行器存在 NO_COLOR/FORCE_COLOR 提示，不是应用错误。
- Windows 安装包尚无发行签名；签名与自动更新属于后续发行配置。

## 验收过程记录

- 增加“保存期间继续编辑”的回归用例，确认保存完成不会清除新修改的未保存状态。
- Vite 开发服务冷启动时并行浏览器验收发生首次导航超时，trace 显示首页响应约 20 秒、后续转换超过 30 秒总时限。端到端配置改为先构建，再在独立 4173 端口验收生产资源；不依赖开发服务的即时转换。
- 4 个 Edge worker 同时创建页面时发生测试夹具启动超时。默认并发设为 2、单项总预算 60 秒，未放宽交互断言时限；最终全部 6 项通过，单项交互用时 1.9–7.5 秒。

## 下一阶段

进入 Phase 2 前单独制定 SQLite 迁移计划，先落实数据库版本、事务、备份恢复和 JSON 导入测试，再进入模型/凭据服务。
