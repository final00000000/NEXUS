# Phase 5：多 Agent 协作

2026-12-04。实施计划见 PHASE4_6_PLAN.md，沿用现有 Agent 页面和唯一 SQLite 数据中心。

## 已实现

- `005_collaboration.sql` 新增 execution_plans、plan_runs、plan_steps。计划带乐观版本，运行保存不可变步骤快照；删除计划仍可查看历史。
- `orchestration/PlanHub` 校验 DAG，顺序执行依赖就绪步骤；Agent 调用真实 Codex/Gemini 进程或关联模型，模型节点复用 Phase 3 HTTP/凭据/用量服务。条件为上游文本包含判断，失败或条件不满足时跳过依赖下游。
- 上游结果传递、每步状态/输出、取消与结果汇总。单次计划并发，模型单通道；重启标记 interrupted，不重发。
- Agent Center 可手动拆解、分配、编辑依赖、查看关系图与结果。可选模型建议拆解，生成后必须由用户配置并启动；没有模型也可创建手动计划。
- typed plan_request → PlanHub → Database/PlanRepository，SQL 不进入页面；运行期间禁止恢复。

## 自审与验证

- 修正删除后历史被 UI 过滤的问题，历史单独持久保存 kind。
- 为动态步骤输入增加明确可访问名称，避免选项切换后的表单定位不稳定。
- Rust 三项协作测试通过：环/重复/缺失依赖；条件跳过和结果传递/重启；本机 HTTP 模型→custom Agent 链、失败阻断、取消、备份恢复、删除历史。
- 严格 Clippy 通过；前端 TypeScript、20 项单元测试通过。Edge 1366×768 协作创建→执行→结果→重启 E2E 1/1 通过（4.0 秒）。最终完整回归在 Phase 6 后统一执行。

## 边界

单个计划最多 50 步，顺序调度，不并行烧用量；前置条件为 contains，暂不含脚本表达式。结果与摘要分别限 16000/32000 字符，运行记录读取最近 100 条。CLI 外部付费调用没有自动验收。记忆工具、工作流画布和调度器在 Phase 6 接入。
