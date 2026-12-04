# Phase 6：长期记忆与自动化

2026-12-04。计划见 PHASE4_6_PLAN.md。保留现有 Memory / Workflow 视觉与会话记录，未增加第二套数据库或通用 SQL/文件 IPC。

## 实际交付

- 迁移 006 新增 memories、memory_links、schedules、schedule_runs。记忆支持分类（长期记忆/知识/人物/事件）、正文、标签、双向关联展示、参数化子串检索、分页、编辑版本冲突与删除；关联和内容原子写入。
- MemoryLibrary → memoryService → memoryRepository → memory_request → MemoryRepository。执行结果只允许从已成功的真实步骤保存，来源由 Rust 生成。
- 工作流画布的节点和连线可转为独立执行计划，在计划编辑器配置输入/Agent/模型/条件/白名单工具。编辑画布不隐式改写已保存计划；执行复用 Phase 5，提供实时结果、取消和历史。
- 白名单工具：text 拼接文本、memory.search 中文子串搜索、memory.save 保存输入与上游结果。没有脚本表达式和自动 shell 工具。
- SchedulePanel → scheduleService → scheduleRepository → schedule_request → ScheduleRepository；Rust Scheduler 每秒检查真实到期记录。间隔 1 分钟至 31 天，用户明确勾选后才启用。单个计划执行通道；忙时延后。
- 到期时间与领取记录在同一 IMMEDIATE 事务提交，唯一约束防止同一发生时间重复领取。错过一个完整周期时支持跳过/合并补一次。领取后崩溃不自动重试，以免重复副作用。
- 应用关闭不执行后台任务；定时项跨重启保留。修改计划会暂停关联定时项，恢复数据库在替换前暂停所有定时项；计划存在定时引用时不可删除。恢复保护与失败回滚保持。

## 自审与验证

- 修复 SQL LIKE 转义，验证中文与百分号字面量、注入式查询无匹配、无效关联事务回滚、乐观冲突、重启、删除、备份恢复。
- Rust 全部 39 项测试通过，包含真实工作流 memory.save→memory.search、定时原子领取不重复、错过周期、崩溃中断、恢复暂停。严格 Clippy 通过。
- TypeScript、20 项前端测试、Vite 构建通过。
- 两项真实 SQLite / Edge 端到端测试通过：Memory CRUD/搜索/关联/重启；画布→执行计划→一分钟真实调度→保存记忆→恢复暂停。未用计时器模拟执行，没有外部付费调用。
- 已查看 1366×768 Memory 与 Workflow 截图，保留深色设计与现有布局。最终全量 E2E、发布构建和跨阶段自审见最终 VALIDATION 记录。

## 容量与边界

记忆正文最多 32000 字符、20 个标签/出向关联、每页 50 条；采用 LIKE 子串搜索，暂不做向量语义检索。检索工具取前 10 条，总输出限 16000 字符。计划/自动化历史 UI 显示最近 100 条，原始记录仍保留。恢复后的定时任务必须重新启用。调度器不提供系统服务、cron 表达式或关闭应用后唤醒机器的能力。
