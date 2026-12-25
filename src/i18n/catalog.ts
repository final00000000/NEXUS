/** UI copy only. User-entered content is never passed through this catalog. */
const bilingual = `
执行历史分页|Execution history pages
正在读取历史…|Loading history…
第 {0} 页 · 每页最多 50 条|Page {0} · Up to 50 records per page
返回最新|Back to latest
HISTORY_CURSOR|Invalid history cursor. Return to the latest page and try again.
EXEC_MISSING|This execution record no longer exists. Select another record.
关闭标签|Close tab
画布草稿已保存，可在下方配置执行计划。|Canvas draft saved. Configure an execution plan below.
暂无任务生命周期日志。详细输出请在上方执行历史中查看。|No task lifecycle logs yet. View detailed output in execution history above.
进程执行统计|Process execution statistics
实际终端和 CLI 执行记录 · 近 {0} 个 UTC 日期|Actual terminal and CLI runs over {0} UTC dates
已结束 {0} 次|{0} completed
成功 {0} 次|{0} succeeded
平均耗时|Average duration
EXEC_READ|Failed to read process output.
EXEC_LINE_LIMIT|A single output line exceeded 64 KiB. The process was stopped.
重试|Retry
加载中…|Loading…
人物|People
事件|Events
共 {0} 条记忆|{0} memories
关联分类|Relationship category
新增记忆|New memory
保存重要信息、知识、人物和事件，并建立可检索的关联。|Save useful information, knowledge, people and events with searchable relationships.
知识关联|Knowledge relationships
暂无关联|No relationships yet
来源：执行结果|Source: execution result
编辑记忆|Edit memory
记忆标题|Memory title
记忆分类|Memory category
记忆内容|Memory content
标签（逗号分隔）|Tags (comma separated)
搜索关联目标|Search relationship targets
添加关联目标|Add a relationship target
选择记忆条目|Choose a memory
已关联条目|Linked memory
关系名称 {0}|Relationship name {0}
相关|Related
移除|Remove
保存记忆|Save memory
记忆已保存|Memory saved
删除记忆|Delete memory
条目及其关联将删除，已保存的会话不受影响。|The memory and its relationships will be removed. Saved conversations are unaffected.
上一页|Previous page
下一页|Next page
记忆和知识保存在本机，可搜索、编辑并关联人物与事件。|Memories and knowledge are stored locally, searchable, editable and linked to people and events.
检索长期记忆|Search long-term memory
保存长期记忆|Save long-term memory
保存到长期记忆|Save to long-term memory
从画布配置执行计划|Configure a plan from the canvas
在下方从画布生成执行计划，配置节点输入后保存并执行。|Create a plan from the canvas below, configure node inputs, then save and run.
画布用于设计连接；生成的执行计划独立保存，编辑画布不会修改已保存的执行版本。|Use the canvas to design connections. Generated execution plans are saved separately; canvas edits do not change saved execution versions.
定时自动化|Scheduled automation
仅在应用运行时调度；关闭后不在后台执行。|Schedules run while the app is open. They do not run in the background after closing.
新建定时任务|New schedule
计划修改或数据库恢复后，相关定时项会暂停，请检查后重新启用。|Editing a plan or restoring the database pauses related schedules. Review them before enabling again.
任务名称|Task name
下次执行|Next run
每 {0} 分钟|Every {0} minutes
已启用|Enabled
已暂停|Paused
暂停|Pause
尚无定时任务，先保存一个执行计划。|No schedules yet. Save an execution plan first.
自动化执行记录|Automation history
计划时间|Scheduled time
编辑定时任务|Edit schedule
关联执行计划|Linked execution plan
选择执行计划|Choose an execution plan
间隔（分钟）|Interval (minutes)
错过执行时|When a run is missed
跳过错过的周期|Skip missed cycles
合并补执行一次|Catch up once
保存后从当前时间重新计时。超过一个完整周期视为错过；运行忙时延后，不并发重复执行。|Saving restarts the interval. A full cycle overdue counts as missed. Busy runs are deferred without concurrent duplicates.
启用自动执行（模型或 CLI 可能计费）|Enable automatic execution (models or CLIs may incur charges)
保存定时任务|Save schedule
删除定时任务|Delete schedule
删除不会终止已启动的执行；可在执行历史中取消。|Deleting does not stop an active run. Cancel it in execution history.
MEMORY_DESKTOP|Local memory requires the NEXUS desktop app.
MEMORY_INPUT|Check the title, content, tags and relationship limits.
MEMORY_LINK|A memory cannot link to itself.
MEMORY_CONFLICT|This memory changed or was deleted. Refresh before editing.
MEMORY_RESULT|Only successful, nonempty execution results can be saved.
MEMORY_DATA|Stored memory data is invalid.
MEMORY_WORKER|The memory operation failed. Please retry.
SCHEDULE_INPUT|Check the schedule name, interval and missed-run policy.
SCHEDULE_CONFLICT|This schedule changed. Refresh before editing.
SCHEDULE_INTERRUPTED|The app stopped during dispatch or execution. This occurrence was not replayed.
SCHEDULE_DATA|The saved schedule time is invalid.
SCHEDULE_LOCK|The scheduler lock failed. Restart the app.
SCHEDULE_WORKER|The schedule operation failed. Please retry.
dispatching|Dispatching
可执行工作流|Executable workflows
协作计划|Collaboration plans
按依赖顺序调度，真实结果传递给下游；失败阻断依赖步骤。|Runs in dependency order, passing real results downstream; failures block dependent steps.
新建执行计划|New execution plan
执行计划|Run plan
还没有执行计划。先拆解步骤，再分配 Agent 或模型。|No plans yet. Break down the work and assign agents or models.
操作|Actions
查看结果|View results
取消执行|Cancel execution
编辑执行计划|Edit execution plan
计划名称|Plan name
由模型建议拆解（可能计费）|Suggest steps with a model (may incur charges)
任务目标|Task objective
规划模型|Planning model
选择模型|Choose a model
生成可编辑步骤|Generate editable steps
模型只建议拆解，不自动分配或执行；保存前请检查每一步。|The model only suggests steps. Review assignments and inputs before saving or running.
步骤 {0}|Step {0}
步骤名称|Step name
选择 Agent|Choose an agent
工具|Tool
文本处理|Text processing
上游结果包含的文本|Text required in upstream results
步骤输入|Step input
依赖步骤|Dependencies
移除步骤|Remove step
添加步骤|Add step
保存计划|Save plan
执行结果|Execution results
删除执行计划|Delete execution plan
执行历史保留，计划删除后无法再次启动。|Run history is retained. Deleted plans cannot be started again.
确认删除|Confirm deletion
pending|Pending
skipped|Skipped
PLAN_INPUT|Check the plan name, steps and input lengths.
PLAN_CYCLE|The dependency graph contains a cycle.
PLAN_DEPENDENCY|A dependency is missing or references the same step.
PLAN_DUPLICATE|Step identifiers must be unique.
PLAN_ASSIGNMENT|Assign an agent or model to each step.
PLAN_TOOL|This tool is not supported.
PLAN_CONFLICT|The plan changed. Reload it before saving or running.
PLAN_BUSY|Another plan is running. Wait or cancel it first.
PLAN_IDLE|No plan is running.
PLAN_SUGGESTION|The model returned an invalid plan. Edit steps manually or try again.
PLAN_DEPENDENCY_FAILED|An upstream step failed or its condition was not met.
已支持 Codex CLI、Gemini CLI 进程、实时输出和终止。登录由本机 CLI 管理，执行前需选择任务和工作目录。|Codex/Gemini CLI processes support live output and cancellation. The local CLI manages login. Choose a task and working directory before execution.
打开终端工作台创建真实任务。|Open Terminal to create a real task.
配置持久保存；运行状态来自当前执行记录|Configuration persists; runtime status comes from active executions.
草稿保存在本地，可在终端关联并执行。|Drafts are saved locally and can be linked to terminal runs.
任务草稿已保存，可在终端关联并执行。|Task draft saved. Link it to a terminal run to execute.
Agent 配置保存在本地 SQLite，可在终端分配任务并查看真实执行状态。|Agent configurations are stored in SQLite. Assign terminal tasks to see real execution status.
在终端选择工作目录、CLI 和 Agent 后执行任务。|Choose a working directory, CLI and agent in Terminal to run a task.
真实进程、实时输出和可追溯的执行记录。|Real processes, live output and persistent execution history.
新建终端任务|New terminal task
PowerShell 按本机权限执行；Codex/Gemini 默认只读。关闭应用将停止进程，重启后保留历史。|PowerShell uses your local permissions; Codex/Gemini default to read-only. Closing the app stops processes and keeps history.
停止进程|Stop process
重新执行上次输入|Run previous input again
尚无执行记录|No execution history
选择本机工作目录，打开 PowerShell 或提交 CLI 任务。|Choose a local directory to open PowerShell or submit a CLI task.
执行历史|Execution history
任务|Task
类型|Type
状态|Status
耗时|Duration
退出码|Exit code
执行内容和目录由你指定，输出保存在本机。不要输入密钥。|You choose the task and directory. Output stays on this device. Do not enter secrets.
执行方式|Execution mode
PowerShell 命令|PowerShell command
未安装|Not installed
工作目录|Working directory
关联任务草稿|Link task draft
不关联|No link
分配 Agent|Assign agent
命令或任务描述|Command or task description
启动中…|Starting…
开始执行|Start execution
实时终端输出|Live terminal output
{0} 个本地配置 · 状态来自真实进程|{0} local configurations · status from real processes
running|Running
success|Succeeded
failed|Failed
cancelled|Cancelled
interrupted|Interrupted
EXEC_DESKTOP|Execution requires the NEXUS desktop app.
EXEC_DEMO|Execution is disabled in demo mode.
TASK_DEMO|Demo mode cannot create a real task draft.
TASK_UPDATE_DEMO|Demo mode cannot edit a real task draft.
WORKFLOW_DEMO|Demo mode cannot save a real workflow draft.
WORKSPACE_DEMO|Demo mode cannot rename the real workspace.
演示视图中已隐藏真实执行记录。|Real execution records are hidden in demo view.
演示视图中隐藏工作区名称，退出后可继续编辑。|The workspace name is hidden in demo view. Exit demo view to edit it.
演示视图会隐藏真实存储信息，并停用备份与恢复操作。|Real storage details are hidden, and backup and restore are disabled in demo view.
演示视图下工作流画布为只读，退出演示视图后才能编辑和保存。|The workflow canvas is read-only in demo view. Exit demo view to edit and save.
演示视图展示独立样例流程，真实工作流草稿不会在此显示或修改。|Demo view shows an isolated sample flow. The real workflow draft is hidden and unchanged.
AI 资料整理与摘要|AI research and summary
资料整理 Agent|Research agent
生成摘要|Generate summary
需要人工复核？|Needs human review?
整理行动清单|Prepare action checklist
EXEC_DIRECTORY|Choose an existing absolute local working directory.
EXEC_INPUT|Check the title, prompt and execution timeout.
EXEC_NOT_INSTALLED|The selected CLI is not installed or cannot be located.
EXEC_LIMIT|At most four processes can run at once.
EXEC_FINISHED|This process has already ended.
EXEC_TIMEOUT|The process exceeded its time limit and was stopped.
EXEC_OUTPUT_LIMIT|Output reached the safety limit and the process was stopped.
EXEC_INTERRUPTED|The previous application session ended before this run finished.
EXEC_JOB|Unable to establish process tree management. Execution was stopped.
EXEC_RECORD_FAILED|Process output could not be saved. Execution was stopped.
EXEC_AGENT_DISABLED|The agent is disabled or does not match the selected CLI.
EXEC_TASK_MISSING|The linked task draft is unavailable.
第 {0} 阶段|Phase {0}
有 {0} 次调用未报告完整用量；Token 合计仅包含已报告数量。|{0} calls did not report full usage; token totals include reported quantities only.
Agent 节点|Agent node
模型节点|Model node
条件节点|Condition node
工具节点|Tool node
分配智能体任务|Assign agent tasks
调用语言模型|Call a language model
根据条件选择路径|Choose a conditional path
调用外部能力|Call external capabilities
智能体中心|Agent Center
终端|Terminal
工作流|Workflow
长期记忆|Memory
使用分析|Analytics
设置|Settings
智能体|Agent
词元|Tokens
模型操作正在进行，请等待结束或取消当前调用。|A model operation is in progress. Wait or cancel the current request.
此模型已禁用，请先启用配置。|This model is disabled. Enable its configuration first.
模型不存在，请刷新配置。|The model does not exist. Refresh configurations.
配置已变更，请关闭面板后重新打开。|Configuration changed. Close and reopen the panel.
端点必须使用 HTTPS；仅本机回环地址允许 HTTP。请勿填写账号、查询参数或片段。|Use HTTPS, or HTTP for loopback hosts only. Credentials, queries and fragments are not allowed in URLs.
Gemini 模型标识只能包含字母、数字、点、短横线和下划线。|Gemini model identifiers allow letters, digits, dots, hyphens and underscores only.
请输入 1–16000 个字符的提示词。|Enter a prompt of 1–16000 characters.
输出上限需为 1–32768，系统提示词最多 8000 字符。|Output limit must be 1–32768; system prompt allows up to 8000 characters.
请求超时，未自动重试。服务端可能已产生用量。|Request timed out without retrying. The provider may have incurred usage.
网络连接失败，请检查端点、网络和系统证书。|Connection failed. Check the endpoint, network and system certificates.
请求已取消。服务端可能继续处理并产生用量。|Request cancelled. The provider may continue processing and incur usage.
应用退出时调用尚未结束，未自动重发。|The app exited during this call. It was not retried.
当前没有可取消的请求。|There is no request to cancel.
服务未返回文本，可能触发了内容限制或仅返回推理结果。|No text was returned. Content restrictions or reasoning-only output may apply.
服务响应不是受支持的 JSON 格式。|The service returned an unsupported JSON response.
服务响应超过 2 MB 限制。|The response exceeded the 2 MB limit.
凭据不存在，请在此设备重新保存 API Key。|Credential missing. Save your API key again on this device.
API Key 格式无效；仅接受不含空格的 ASCII 字符。|Invalid API key format. Only ASCII characters without spaces are accepted.
凭据引用与模型端点不匹配，请重新配置。|Credential reference does not match the endpoint. Reconfigure it.
无法读取 Windows 凭据管理器。|Cannot read Windows Credential Manager.
无法保存到 Windows 凭据管理器。|Cannot save to Windows Credential Manager.
无法删除 Windows 凭据。|Cannot delete the Windows credential.
当前凭据服务仅支持 Windows。|The credential service currently supports Windows only.
模型后台任务异常退出，请检查调用记录后重试。|Model background task failed. Check the call history before retrying.
模型服务返回 HTTP {0}。请检查权限、模型标识和服务配额。|Model service returned HTTP {0}. Check permissions, model identifier and quota.
模型调用需要 NEXUS 桌面版。|Model calls require the NEXUS desktop app.
任务草稿已保存。执行能力将在 Phase 4 接入。|Task draft saved. Execution arrives in Phase 4.
任务状态已保存|Task status saved
任务已删除|Task deleted
工作区设置已保存|Workspace settings saved
画布草稿已保存；工作流执行将在 Phase 6 接入。|Canvas draft saved. Workflow execution arrives in Phase 6.
界面遇到了一点问题|Something went wrong with the interface
已保存的数据不受影响。请重新载入界面。|Saved data is unaffected. Reload the interface.
重新载入|Reload
运行时|Runtime
未连接|Not connected
下一步|Next step
第 4 阶段 · 智能体运行时|Phase 4 · Agent Runtime
桌面 / 本地|Desktop / Local
浏览器 / 预览|Browser / Preview
布局预览|Layout preview
0 个进程|0 processes
为你的工具保留一处专注空间。|A focused space for your tools.
正在打开你的工作空间…|Opening your workspace…
正在载入模块…|Loading module…
画布还有未保存的修改|Unsaved canvas changes
离开会丢弃本次修改。可以返回画布保存后再继续。|Leaving will discard these changes. Return to the canvas to save them first.
返回编辑|Return to editor
丢弃修改并离开|Discard and leave
NEXUS 首页|NEXUS home
工作区设置|Workspace settings
本地工作空间|Local workspace
主导航|Main navigation
你的数据，留在你的设备|Your data stays on your device
展开侧边栏|Expand sidebar
收起侧边栏|Collapse sidebar
搜索与快捷操作|Search and commands
活动通知|Activity notifications
工作区活动|Workspace activity
关闭通知|Close notifications
关闭导航|Close navigation
还没有本地活动。|No local activity yet.
打开个人工作区设置|Open personal workspace settings
本地桌面工作区|Local desktop workspace
浏览器预览 · 数据仅保存在当前浏览器|Browser preview · Data stays in this browser
正在保存…|Saving…
存储异常|Storage error
工作区已就绪|Workspace ready
退出演示视图|Exit demo view
探索演示视图|Explore demo view
演示视图|Demo view
演示工作区|Demo workspace
Agent 数量：{0}|Agent count: {0}
演示视图中已隐藏真实模型信息。|Real model information is hidden in demo view.
真实模型名称、服务端点和调用记录在演示视图中隐藏。退出演示视图后可查看。|Real model names, service endpoints and call history are hidden in demo view. Exit demo view to see them.
标记为“示例”的指标和内容来自独立样例，不代表真实运行。|Items marked as samples are isolated demo data, not actual activity.
返回真实工作区|Return to workspace
画布修改尚未保存，确定重新载入吗？|Canvas changes are unsaved. Reload anyway?
重新载入工作区|Reload workspace
本地工作区|Local workspace
第 3 阶段|Phase 3
关闭提示|Dismiss notification
工作区暂时无法载入|Workspace could not be loaded
重试载入|Retry loading
为保护已有数据，没有自动重置工作区。|Your workspace has not been reset, to protect existing data.
跳转与操作|Navigate and act
快速抵达你的工作空间|Find your workspace quickly
搜索页面或操作…|Search pages or actions…
搜索页面|Search pages
创建任务草稿|Create task draft
编辑任务草稿|Edit task draft
修改后保存会更新本地草稿，不影响已有执行记录。|Saving updates the local draft without changing existing execution records.
保存修改|Save changes
编辑 {0}|Edit {0}
任务草稿已更新|Task draft updated
任务不存在。|The task no longer exists.
任务名称需要 1–120 个字符。|Task title must be 1–120 characters.
任务描述不能超过 2000 个字符。|Task description cannot exceed 2000 characters.
任务优先级无效。|Invalid task priority.
没有找到匹配的页面|No matching pages
Tab 选择 · Enter 打开|Tab to select · Enter to open
ESC 关闭|ESC to close
浏览器布局预览 · 模型、Agent、会话与 SQLite 备份请在桌面版管理。|Browser layout preview · Manage models, agents, conversations and SQLite backups in the desktop app.
刷新数据|Refresh data
正在读取本地数据…|Loading local data…
正在更新本地数据…|Updating local data…
当前显示已读取数据，后台更新中。|Showing loaded data while it updates in the background.
更新失败，显示上次成功数据|Update failed. Showing the last successful data.
更新失败，显示上次成功状态|Update failed. Showing the last successful status.
更新中|Updating
先捕捉想法，准备好后交给你的 Agent。|Capture the idea now and hand it to your agent when ready.
任务名称|Task title
例如：整理本周产品迭代计划|For example: Plan this week's product iteration
任务描述|Task description
描述目标、背景和预期结果…|Describe the goal, context and expected outcome…
计划使用的工具|Planned tool
稍后分配|Assign later
Codex CLI（待接入）|Codex CLI (not connected)
Gemini CLI（待接入）|Gemini CLI (not connected)
优先级|Priority
低|Low
普通|Normal
高|High
关联 Agent|Linked agent
草稿只保存在本地。真实执行将在 Phase 4 开启。|Drafts are saved locally. Execution arrives in Phase 4.
取消|Cancel
保存草稿|Save draft
{0}趋势图：{1}|{0} trend: {1}
关闭对话框|Close dialog
本地 Agent 配置|Local agent configurations
配置可持久保存；运行时尚未启动|Configurations persist locally; runtime is not started
添加 Agent 配置|Add agent configuration
已禁用|Disabled
离线|Offline
暂无描述|No description
未关联模型|No linked model
编辑|Edit
删除|Delete
没有匹配的本地 Agent|No matching local agents
还没有 Agent 配置|No agent configurations yet
保存角色、计划使用的 CLI 和关联模型，为后续执行做准备。|Save a role, planned CLI and linked model for future execution.
编辑 Agent 配置|Edit agent configuration
Agent 配置已保存到 SQLite|Agent configuration saved to SQLite
Agent 名称|Agent name
角色描述|Role description
Agent 类型|Agent type
自定义|Custom
关联模型|Linked model
暂不关联|None
配置状态|Configuration status
启用配置 · 离线|Enabled · Offline
禁用配置|Disable configuration
保存中…|Saving…
保存 Agent|Save agent
删除 Agent 配置|Delete agent configuration
确认删除「{0}」？请先解除关联任务和会话。|Delete “{0}”? Unlink related tasks and conversations first.
Agent 配置已删除|Agent configuration deleted
确认删除 Agent|Confirm agent deletion
为每一种想法，找到擅长它的智能伙伴。|Find the right intelligent partner for each idea.
运行时接入说明|Runtime information
Agent 配置保存在本地 SQLite。真实 CLI 与任务执行将在 Phase 4 接入。|Agent configurations are stored in local SQLite. CLI and task execution arrive in Phase 4.
全部 Agent|All agents
搜索 Agent…|Search agents…
搜索 Agent|Search agents
示例 · 只读|Sample · Read only
查看角色详情|View role details
没有匹配的 Agent|No matching agents
你的 AI 团队，即将就位|Your AI team starts here
Agent Runtime 将连接真实 CLI，处理任务、输出与进程生命周期。|Agent Runtime will connect real CLIs and manage tasks, output and process lifecycles.
查看角色示例|View sample roles
协作关系|Collaboration
清晰的分工，连贯的上下文|Clear responsibilities, shared context
示例架构|Sample architecture
待 Phase 5 接入|Planned for Phase 5
执行历史|Execution history
真实执行产生后，结果将在这里汇总|Actual execution results will appear here
还没有执行记录|No execution history yet
尚未启动任何 Agent 进程。|No agent processes have been started.
接入你的第一个 Agent|Connect your first agent
真实运行时计划在 Phase 4 交付。|Runtime integration is planned for Phase 4.
将支持 Codex CLI、Gemini CLI 的进程管理、实时输出、任务分配与终止。当前不会启动进程或读取 CLI 凭据。|Process management, live output, task assignment and termination for Codex CLI and Gemini CLI are planned. No CLI processes or credentials are accessed yet.
可先查看终端工作台的布局。|You can preview the terminal workspace now.
查看 Terminal|Open terminal
{0} · 角色示例|{0} · Sample role
Agent 详情|Agent details
这是只读的界面示例，不是已接入的 Agent。|This is a read-only sample, not a connected agent.
计划适配工具|Planned tool
运行状态|Runtime status
示例 · 未连接|Sample · Not connected
实际执行记录|Actual execution records
TOKEN 使用|Token usage
示例 · 累计输入与输出|Sample · Total input and output
{0} 次真实调用 · UTC 日期|{0} actual calls · UTC dates
API 成功率|API success rate
示例 · 124 次请求|Sample · 124 requests
基于实际调用记录|Based on actual call records
无请求，无法计算|No requests to calculate
平均调用耗时|Average call duration
示例 · 调用时长|Sample · Call duration
依据模型调用记录|Based on model calls
数据已保存，但未能刷新数据。|Data was saved, but the view could not be refreshed.
统计读取失败，刷新后重试。|Statistics could not be loaded. Refresh and try again.
浏览器预览不提供真实统计。|Real statistics are available in the desktop app.
统计暂不可用|Statistics unavailable
模型排行暂不可用|Model rankings unavailable
本地活动|Local activity
真实 · 近 {0} 天|Actual · Last {0} days
看见每次调用的价值，理解你的工作节奏。|Understand each call and your working rhythm.
近|Last
天|days
示例|Sample
Token 用量趋势 · 示例|Token usage trend · Sample
Token 用量趋势|Token usage trend
演示曲线，不计入真实统计|Demo trend, excluded from actual statistics
SQLite token_usage · 按 UTC 日期聚合|SQLite token_usage · Aggregated by UTC date
示例 · 输出 Token (k)|Sample · Output tokens (k)
输出 Token|Output tokens
示例 · 输入 Token (k)|Sample · Input tokens (k)
输入 Token|Input tokens
模型使用排行|Model usage ranking
独立演示数据|Isolated demo data
依据真实调用聚合|Aggregated from actual calls
Gemini · 示例|Gemini · Sample
OpenAI compatible · 示例|OpenAI compatible · Sample
Custom · 示例|Custom · Sample
次调用|calls
还没有模型用量|No model usage yet
真实模型接入后，这里会展示调用分布。|Usage distribution appears after actual model calls.
数据来源|Data sources
每个指标都有明确的来源|Every metric has an identified source
真实本地数据|Actual local data
模型调用与 Token|Model calls and tokens
示例数据|Sample data
SQLite 真实聚合|Actual SQLite aggregation
Agent 执行耗时|Agent execution duration
尚未接入|Not connected
未发生的调用不会填充虚构统计。无请求时，成功率和平均耗时显示为“—”。|No fabricated statistics. Success rate and average duration show “—” when no calls exist.
在线 AGENT|Online agents
示例 · 3 个协作角色|Sample · 3 collaborating roles
{0} 个本地配置 · 运行时待接入|{0} local configurations · Runtime pending
执行中任务|Running tasks
示例 · 12 个已完成|Sample · 12 completed
{0} 个草稿已准备好|{0} drafts ready
TOKEN 消耗|Tokens consumed
示例 · 本周累计|Sample · This week
近 {0} 天 · {1} 次调用|Last {0} days · {1} calls
条|records
真实工作区 · 最近 500 条内|Actual workspace · Latest 500 records
总控中心|Dashboard
一处掌握你的 Agent、任务与数字世界。|Your agents, tasks and digital world in one place.
创建任务|Create task
把想法，变成下一步|Turn an idea into your next step
集中管理模型、Agent、任务与记忆，真实状态与演示内容清楚区分。|Manage models, agents, tasks and memory in one place, with real status kept distinct from demos.
跳到主要内容|Skip to main content
上次保存未完成，请查看顶部提示。|The last save did not complete. See the message above.
正在重试保存…|Retrying save…
运行数据读取失败|Failed to load runtime data
数据读取失败|Failed to load data
请查看数据状态提示。|See the data status message.
刷新运行状态|Refresh runtime status
正在刷新运行状态…|Refreshing runtime status…
正在读取运行统计…|Loading execution statistics…
重试运行统计|Retry execution statistics
读取完成后会显示真实运行数据。|Actual runtime data will appear after loading.
浏览器预览不读取桌面运行数据。|Browser preview does not read desktop runtime data.
桌面端专用|Desktop only
真实进程状态|Live process status
本地 · 最近 500 条|Local · Latest 500
载入中|Loading
探索模型中心|Explore Model Hub
本地优先|Local first
桌面已连接|Desktop connected
预览模式|Preview mode
工作区指标|Workspace metrics
Token 使用趋势|Token usage trend
工作区脉搏|Workspace pulse
独立示例数据 · 不计入真实用量|Isolated samples · Excluded from actual usage
真实本地活动，记录每一次推进|Actual local activity, recording each step forward
示例 · 近 7 天|Sample · Last 7 days
近 7 天|Last 7 days
条本地活动|local activities
示例用量|Sample usage
活动记录|Activity log
图表载入中…|Loading chart…
示例 · Token (k)|Sample · Tokens (k)
系统概况|System overview
从你的设备，实时读取|Read directly from your device
本地状态已载入|Local state loaded
运行环境|Environment
Web · 浏览器预览|Web · Browser preview
应用版本|App version
数据存储|Data storage
SQLite · 本地数据中心|SQLite · Local data center
浏览器本地存储|Browser local storage
模型服务|Model services
演示状态|Demo status
独立样例，不代表真实系统状态。|Isolated samples, not real system status.
独立示例预览|Demo preview
演示期间真实系统诊断信息已隐藏。|Real system diagnostics are hidden in demo view.
个本地配置|local configurations
所有草稿留在当前设备|All drafts stay on this device
查看数据设置|View data settings
最近任务 · 示例|Recent tasks · Sample
任务工作台|Task workspace
展示未来的任务执行体验|Preview the planned task execution experience
给下一次执行，一个清晰的起点|A clear starting point for your next task
新建草稿|New draft
全部|All
草稿|Draft
已归档|Archived
搜索任务|Search tasks
搜索任务…|Search tasks…
任务|Task
状态|Status
未分配|Unassigned
归档 {0}|Archive {0}
恢复 {0}|Restore {0}
删除 {0}|Delete {0}
显示前 20 条，请使用搜索缩小范围。|Showing the first 20 records. Search to narrow the list.
没有匹配的任务|No matching tasks
下一件有意思的事，从这里开始|Your next idea starts here
试试其他关键词或筛选条件。|Try another keyword or filter.
创建一个任务草稿，记录目标与上下文。|Create a task draft to capture the goal and context.
创建第一个任务|Create your first task
最近活动|Recent activity
真实活动|Actual activity
已隐藏|Hidden
真实活动已隐藏|Actual activity is hidden
真实配置已隐藏|Actual configurations are hidden
演示期间真实活动已隐藏。|Real workspace activity is hidden in demo view.
退出演示视图后可查看当前工作区记录。|Return to workspace view to see current activity.
欢迎来到 NEXUS|Welcome to NEXUS
创建草稿或保存设置后，真实操作会出现在这里。|Your actual actions appear here after creating drafts or saving settings.
等待第一条活动|Waiting for your first activity
打开终端工作台|Open terminal workspace
设计一个工作流|Design a workflow
好的工具，让你更接近想做的事。|Good tools bring you closer to what you want to do.
认识 Agent Center|Explore Agent Center
删除这个任务草稿？|Delete this task draft?
此操作会删除本地草稿，活动记录仍会保留。|This deletes the local draft. Activity records are retained.
确认删除|Confirm deletion
本地会话|Local conversations
手动记录上下文，不会生成 AI 回复|Manual context records, without AI replies
新建会话|New conversation
打开|Open
暂无本地会话|No local conversations
保存会话和消息，作为后续模型调用与记忆检索的数据基础。|Save conversations and messages for future model context and memory retrieval.
编辑会话|Edit conversation
会话已保存|Conversation saved
会话标题|Conversation title
保存会话|Save conversation
会话消息|Conversation messages
本地记录 · 最近 500 条消息 · 当前没有 AI 连接|Local records · Latest 500 messages · No AI replies in this view
正在读取消息…|Loading messages…
本地用户记录|Local user record
编辑消息|Edit message
确认删除这条本地消息？|Delete this local message?
消息已删除|Message deleted
删除消息|Delete message
暂无消息，可在下方保存第一条上下文。|No messages yet. Save your first context note below.
消息已保存|Message saved
编辑本地消息|Edit local message
本地消息|Local message
取消编辑|Cancel editing
保存消息|Save message
删除会话及消息|Delete conversation and messages
确认删除「{0}」及其所有本地消息？|Delete “{0}” and all its local messages?
会话及消息已删除|Conversation and messages deleted
确认删除会话|Confirm conversation deletion
全部记忆|All memories
让重要的想法留存，让每次对话更懂你。|Keep meaningful ideas and build context for future conversations.
本地知识空间|Local knowledge space
记忆检索、知识关联、编辑与删除将在 Phase 6 实现。当前示例为只读内容。|Memory retrieval, knowledge links and editing arrive in Phase 6. Current samples are read only.
知识库|Knowledge base
对话记录|Conversation records
人物与事件|People and events
记住值得记住的。|Keep what matters.
连接尚未连接的。|Connect the missing pieces.
搜索记忆、标签与内容…|Search memories, tags and content…
搜索记忆|Search memories
没有匹配的记忆|No matching memories
为你的知识，留一个位置|A place for your knowledge
未来的对话、研究与重要事件，将在这里积累成可检索的上下文。|Conversations, research and events will build searchable context here.
查看记忆示例|View sample memories
记忆详情|Memory details
只读示例 · 不属于真实知识库|Read-only sample · Not part of your knowledge base
已配置模型|Configured models
本地配置 · Gemini 与 OpenAI 兼容协议|Local configurations · Gemini and OpenAI compatible protocols
添加模型|Add model
已启用|Enabled
还没有模型配置|No model configurations yet
添加模型名称、协议和端点，再在模型工作台配置凭据。|Add a model name, protocol and endpoint, then configure credentials in the model workspace.
编辑模型配置|Edit model configuration
添加模型配置|Add model configuration
仅保存非敏感配置，请勿在任何字段填写密钥。|Only non-sensitive configuration belongs here. Do not enter keys in these fields.
模型配置已保存到 SQLite|Model configuration saved to SQLite
配置名称|Configuration name
服务协议|Service protocol
OpenAI 兼容协议|OpenAI compatible
自定义 · OpenAI 兼容|Custom · OpenAI compatible
模型标识|Model identifier
启用此配置|Enable this configuration
保存模型|Save model
删除模型配置|Delete model configuration
确认删除「{0}」？被 Agent 或调用历史引用的配置将受到保护。|Delete “{0}”? Configurations referenced by agents or call history are protected.
模型配置已删除|Model configuration deleted
确认删除模型|Confirm model deletion
模型与连接|Models and connections
模型中心|Model Hub
安全连接模型，测试能力，查看每一次真实调用。|Connect models securely, test capabilities and inspect actual calls.
刷新状态|Refresh status
密钥保存在 Windows 凭据管理器。连接测试会发送简短请求，可能产生费用。|Keys are stored in Windows Credential Manager. Connection tests send a short request and may incur charges.
模型工作台|Model workspace
选择当前模型，配置凭据与文本生成能力|Select an active model and configure credentials and text generation
凭据已配置|Credential configured
未配置凭据 · 可匿名调用|No credential · Anonymous calls allowed
需要配置凭据|Credential required
当前模型|Active model
设为当前|Set active
凭据与能力|Credentials and capabilities
先添加一个模型|Add a model first
保存模型配置后，即可设置密钥并开始调用。|Save a configuration, then set a key and start calling the model.
提示词|Prompt
输入要发送给当前模型的内容…|Enter the content to send to the active model…
尚未选择当前模型|No active model selected
测试连接|Test connection
正在请求…|Requesting…
发送请求|Send request
取消请求|Cancel request
未知|Unknown
仅发送当前提示词和已配置的系统提示词。响应只保留在本次界面；调用记录不保存提示词或响应正文。|Only the current prompt and configured system prompt are sent. Responses stay in this session; call records contain no prompt or response body.
最近调用|Recent calls
最近 100 条真实记录 · 未报告用量时显示未知|Latest 100 actual records · Unreported usage shows as unknown
连接测试|Connection test
文本生成|Text generation
成功|Success
失败|Failed
已取消|Cancelled
已中断|Interrupted
请求中|Requesting
还没有调用记录|No call records yet
测试连接或发送请求后，这里会展示真实状态和服务报告的用量。|After a connection test or request, actual status and provider-reported usage appear here.
仅写入系统凭据管理器|Saved only to the system credential store
保存密钥|Save key
移除当前密钥|Remove current key
未配置凭据|No credential configured
凭据不随数据库备份导出。更换端点后需重新设置；移除只删除当前引用，旧版本由 Windows 凭据管理器管理。|Credentials are not exported with database backups. Reconfigure after changing the endpoint. Removal affects the current reference; older versions remain in Windows Credential Manager.
最大输出 Token|Maximum output tokens
支持系统提示词|Supports system prompt
系统提示词|System prompt
当前支持文本输入输出。能力由你根据服务设置；不支持的参数会显示服务错误。|Text input and output are supported. Configure options for your provider; unsupported parameters produce service errors.
关闭|Close
保存能力设置|Save capabilities
从本地备份恢复工作区|Restore workspace from a local backup
数据库备份与恢复|Database backup and restore
损坏原文件会保存在恢复保护目录中|Damaged originals are preserved in the recovery directory
一致性备份 · 恢复前自动保护当前数据库|Consistent backups · Current database protected before restore
完整备份已创建并校验|Full backup created and verified
立即备份|Back up now
备份列表已刷新|Backup list refreshed
刷新备份|Refresh backups
数据库结构、外键与工作区完整性检查通过|Database structure, foreign keys and workspace integrity checks passed
检查完整性|Check integrity
每日自动备份|Daily automatic backup
启用后，在启动或写入时检查；每个 UTC 日保留一份一致备份。|Checked at startup or after writes. One consistent backup is retained per UTC day.
自动备份设置已保存|Automatic backup setting saved
关闭自动备份|Disable automatic backups
开启自动备份|Enable automatic backups
正在处理数据库，请稍候…|Processing database, please wait…
时间不可用|Time unavailable
校验通过|Verified
无效文件|Invalid file
恢复|Restore
尚无备份。备份只存放于应用数据目录的 backups 文件夹。|No backups yet. Backups are stored in the app data directory's backups folder.
确认恢复数据库|Confirm database restore
恢复会替换当前所有本地业务数据。确认前请核对备份时间。|Restore replaces all current local data. Check the backup time before confirming.
当前数据会先被保护；恢复完成后自动重新载入工作区。|Current data will be protected first. The workspace reloads after restoration.
输入 RESTORE 确认|Type RESTORE to confirm
正在恢复…|Restoring…
确认恢复|Confirm restore
一个符合你工作习惯的控制中心。|A control center that fits the way you work.
工作区|Workspace
属于你的本地数字空间|Your local digital space
工作区名称|Workspace name
保存|Save
显示在侧栏，随工作区状态保存在本地。|Shown in the sidebar and saved locally with your workspace.
外观|Appearance
舒适、清晰、专注|Comfortable, clear and focused
深色|Dark
浅色|Light
界面语言|Interface language
中文或英文，保存后立即生效。|Chinese or English, applied immediately after saving.
简体中文|简体中文
减少动态效果|Reduce motion
减少过渡动画，让界面更加安静。|Reduce transitions for a quieter interface.
为内容留出更多空间。|Make more room for content.
收起侧边栏设置|Collapse sidebar setting
数据与存储|Data and storage
本地优先，持久保留|Local first, durably stored
当前存储|Current storage
SQLite · 应用专属持久目录|SQLite · Dedicated app data directory
浏览器 localStorage · 预览|Browser localStorage · Preview
数据版本|Data version
真实任务草稿|Actual task drafts
SQLite 事务提交后保存。原 JSON 在首次导入后保留，后续数据统一写入数据库。|Saved by SQLite transactions. Original JSON is retained after initial import; subsequent data is stored in the database.
浏览器清理站点数据会删除预览草稿。桌面版本使用独立的应用数据目录。|Clearing browser site data deletes preview drafts. The desktop app uses a separate app data directory.
安全边界|Security boundaries
密钥保存在 Windows 凭据管理器|Keys stored in Windows Credential Manager
没有开放任意命令执行|No arbitrary command execution
演示数据与工作区隔离|Demo data isolated from the workspace
打开模型中心|Open Model Hub
为想法提供空间，为行动连接智能。|Space for ideas. Intelligence for action.
本地任务日志|Local task logs
读取实际 task_logs 记录 · 最近 500 条|Actual task_logs records · Latest 500
选择任务|Select task
选择一个任务草稿|Select a task draft
正在读取日志…|Loading logs…
暂无执行日志。Phase 4 接入真实进程后由运行时写入。|No execution logs yet. The runtime will write them after Phase 4 process integration.
最多打开 8 个终端布局标签。|Up to 8 terminal layout tabs can be opened.
命令、上下文与输出，在同一个工作流中。|Commands, context and output in one workflow.
新建标签|New tab
当前为终端布局预览，不执行命令。真实 PTY、CLI 进程与流式输出将在 Phase 4 接入。|Terminal layout preview only; commands do not run. PTY, CLI processes and live output arrive in Phase 4.
终端会话|Terminal sessions
关闭 {0}|Close {0}
添加终端标签|Add terminal tab
未连接进程|No connected process
终端工作台已准备好|Terminal workspace ready
当前标签仅用于预览布局，没有启动 PowerShell 或其他进程。|This tab is a layout preview. No PowerShell or other process has started.
终端命令输入（Phase 4 开放）|Terminal command input (Phase 4)
命令执行将在真实终端接入后开放|Command execution becomes available with terminal integration
所有标签已关闭|All tabs closed
新建终端标签|New terminal tab
当前没有运行中的进程，无需重启。|No processes are running; there is nothing to restart.
进程状态|Process status
CLI 就在这里|A home for your CLI
预留 Codex CLI 与 Gemini CLI 接入|Prepared for Codex CLI and Gemini CLI
明确的执行边界|Clear execution boundaries
进程、权限与工作目录将独立管理|Processes, permissions and working directories will be managed separately
单个画布最多 100 个节点。|A canvas supports up to 100 nodes.
未命名工作流|Untitled workflow
让每一步有序连接，把重复的事交给流程。|Connect each step and automate repetitive work.
工作流运行将在 Phase 6 接入。当前可编辑和保存画布草稿。|Workflow execution arrives in Phase 6. Canvas drafts can be edited and saved now.
运行说明|Execution information
画布编辑与保存已可用；执行引擎尚未接入。离开页面前请保存草稿。|Canvas editing and saving are available. The execution engine is not connected yet. Save before leaving.
构建你的流程|Build your workflow
点击添加节点，拖动端点连接。|Click to add nodes and drag handles to connect them.
选中节点后按 Delete 删除。拖动背景平移，滚轮缩放。|Select a node and press Delete to remove it. Drag the background to pan; scroll to zoom.
工作流名称|Workflow name
未保存|Unsaved
已保存草稿|Draft saved
节点 ·|nodes ·
连接|connections
从一个节点开始|Start with a node
从左侧添加 Agent、模型、条件或工具节点。|Add an agent, model, condition or tool node from the left.
`
export const en: Record<string, string> = Object.fromEntries(
  bilingual
    .trim()
    .split('\n')
    .map((line) => {
      const at = line.indexOf('|')
      return [line.slice(0, at), line.slice(at + 1)]
    }),
)
Object.assign(en, {
  终端标签已关闭: 'Terminal tabs closed',
  '从下方执行历史重新打开输出，或新建终端任务。':
    'Reopen output from the history below, or start a new terminal task.',
})
export const zh: Record<string, string> = {
  'Attention required': '需要处理',
  EXEC_READ: '读取进程输出失败。',
  EXEC_LINE_LIMIT: '单行输出超过 64 KiB，进程已停止。',
  MEMORY_DESKTOP: '本地记忆需要 NEXUS 桌面版。',
  MEMORY_INPUT: '请检查标题、正文、标签和关联数量。',
  MEMORY_LINK: '记忆不能关联自身。',
  MEMORY_CONFLICT: '该记忆已变更或删除，请刷新后编辑。',
  MEMORY_RESULT: '只能保存已成功且非空的执行结果。',
  MEMORY_DATA: '记忆数据格式异常。',
  MEMORY_WORKER: '记忆操作失败，请重试。',
  SCHEDULE_INPUT: '请检查名称、间隔和错过执行策略。',
  SCHEDULE_CONFLICT: '定时任务已变更，请刷新后编辑。',
  SCHEDULE_INTERRUPTED: '上次应用在调度或执行期间退出，该次任务未重发。',
  SCHEDULE_DATA: '定时任务的时间数据无效。',
  SCHEDULE_LOCK: '调度锁异常，请重启应用。',
  SCHEDULE_WORKER: '定时任务操作失败，请重试。',
  dispatching: '正在调度',
  pending: '等待执行',
  skipped: '已跳过',
  PLAN_INPUT: '请检查计划名称、步骤和输入长度。',
  PLAN_CYCLE: '依赖关系存在循环，请调整连接。',
  PLAN_DEPENDENCY: '依赖步骤不存在或指向自身。',
  PLAN_DUPLICATE: '步骤标识不能重复。',
  HISTORY_CURSOR: '历史游标无效，请返回最新记录后重试。',
  EXEC_MISSING: '此执行记录已不存在，请选择其他记录。',
  PLAN_ASSIGNMENT: '请为步骤指定 Agent 或模型。',
  PLAN_TOOL: '不支持此工具。',
  PLAN_CONFLICT: '计划已经变更，请刷新后重试。',
  PLAN_BUSY: '已有执行计划正在运行，请等待或取消。',
  PLAN_IDLE: '当前没有运行中的计划。',
  PLAN_SUGGESTION: '模型返回的步骤格式无效，可手动编辑或重试。',
  PLAN_DEPENDENCY_FAILED: '上游步骤失败或条件未满足。',
  running: '运行中',
  success: '已成功',
  failed: '已失败',
  cancelled: '已取消',
  interrupted: '已中断',
  EXEC_DESKTOP: '执行能力需要 NEXUS 桌面版。',
  EXEC_DEMO: '演示模式禁止执行任务。',
  TASK_DEMO: '演示视图禁止创建真实任务草稿。',
  TASK_UPDATE_DEMO: '演示视图禁止修改真实任务草稿。',
  WORKFLOW_DEMO: '演示视图禁止保存真实工作流草稿。',
  WORKSPACE_DEMO: '演示视图禁止修改真实工作区名称。',
  EXEC_DIRECTORY: '请选择已存在的本机绝对路径目录。',
  EXEC_INPUT: '请检查标题、输入内容和超时设置。',
  EXEC_NOT_INSTALLED: '未找到所选 CLI，请先安装并配置本机环境。',
  EXEC_LIMIT: '最多同时运行四个进程。',
  EXEC_FINISHED: '该进程已结束。',
  EXEC_TIMEOUT: '执行超时，进程已停止。',
  EXEC_OUTPUT_LIMIT: '输出达到上限，进程已停止。',
  EXEC_INTERRUPTED: '上次应用退出时执行尚未完成，未自动重试。',
  EXEC_JOB: '无法建立进程树管理，已停止执行。',
  EXEC_RECORD_FAILED: '输出保存失败，已停止执行。',
  EXEC_AGENT_DISABLED: 'Agent 已禁用或与 CLI 类型不匹配。',
  EXEC_TASK_MISSING: '关联任务草稿已不存在或被归档。',
  'A TEAM THAT THINKS WITH YOU': '与你共同思考的团队',
  'CONNECT IDEAS. DESIGN THE FLOW.': '连接想法，设计流程',
  'YOUR TOOLS, ONE WORKSPACE': '工具齐备，专注一处',
  'CONTEXT THAT STAYS WITH YOU': '让上下文持续积累',
  COLLECTIONS: '分类',
  'NODE LIBRARY': '节点库',
  Dashboard: '总控中心',
  'Agent Center': '智能体中心',
  'Model Hub': '模型中心',
  Terminal: '终端',
  Workflow: '工作流',
  Memory: '长期记忆',
  Analytics: '使用分析',
  Settings: '设置',
  'CONTROL CENTER': '控制中心',
  WORKSPACE: '工作区',
  INTELLIGENCE: '智能空间',
  SYSTEM: '系统',
  'Local first': '本地优先',
  Workspace: '工作区',
  Desktop: '桌面版',
  'Browser preview': '浏览器预览',
  'Built for your next idea.': '为你的下一个想法而构建。',
  'YOUR AI, IN SYNC': '智能协同，尽在掌握',
  'YOUR LOCAL COMMAND CENTER': '你的本地控制中心',
  AGENTS: '智能体',
  MODELS: '模型',
  WORKFLOWS: '工作流',
  Ready: '已就绪',
  'QUICK ACCESS': '快捷入口',
  'MAKE IT YOURS': '按你的习惯设置',
  'Your personal AI control center.': '你的个人 AI 控制中心。',
  'UNDERSTAND YOUR AI WORKSPACE': '了解你的智能工作区',
}
