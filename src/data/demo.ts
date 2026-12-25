// Read-only visual fixtures. Never feed these records to a repository or runtime.
import type { WorkflowDraft } from '../domain/types'

export const demoUsage = [18, 26, 21, 41, 33, 52, 46]
export const demoTokenTotal = demoUsage.reduce((total, value) => total + value, 0)
export const demoAgents = [
  {
    id: 'sample-atlas',
    name: 'Atlas',
    role: '代码与工程',
    provider: 'Codex',
    color: 'purple',
    initials: 'A',
    description: '将需求拆解为清晰的工程任务，协助编写、检查与重构代码。',
    skills: ['代码生成', '工程审查', '重构'],
  },
  {
    id: 'sample-nova',
    name: 'Nova',
    role: '研究与分析',
    provider: 'Gemini',
    color: 'blue',
    initials: 'N',
    description: '聚合上下文、探索问题，整理可追溯的研究结论。',
    skills: ['资料研究', '数据分析', '摘要'],
  },
  {
    id: 'sample-echo',
    name: 'Echo',
    role: '知识与记忆',
    provider: 'Custom',
    color: 'green',
    initials: 'E',
    description: '组织长期知识，连接人物、事件与项目上下文。',
    skills: ['知识整理', '上下文', '检索'],
  },
] as const
export const demoTasks = [
  {
    id: 'sample-task-1',
    title: '重构用户认证模块',
    subtitle: 'Engineering / Project Orion',
    agent: 'Atlas',
    status: '已完成',
    color: 'green',
    tokens: '12.4k',
  },
  {
    id: 'sample-task-2',
    title: '整理 AI 产品竞品研究',
    subtitle: 'Research / Market insights',
    agent: 'Nova',
    status: '进行中',
    color: 'purple',
    tokens: '8.2k',
  },
  {
    id: 'sample-task-3',
    title: '归档本周项目知识',
    subtitle: 'Knowledge / Weekly digest',
    agent: 'Echo',
    status: '待执行',
    color: 'neutral',
    tokens: '—',
  },
] as const
export const demoWorkflow: WorkflowDraft = {
  id: 'sample-workflow',
  name: 'AI 资料整理与摘要',
  createdAt: '2026-12-21T00:00:00.000Z',
  updatedAt: '2026-12-21T00:00:00.000Z',
  version: 1,
  nodes: [
    { id: 'sample-source', type: 'agent', label: '资料整理 Agent', x: 60, y: 90 },
    { id: 'sample-summary', type: 'model', label: '生成摘要', x: 290, y: 90 },
    { id: 'sample-review', type: 'condition', label: '需要人工复核？', x: 520, y: 90 },
    { id: 'sample-checklist', type: 'tool', label: '整理行动清单', x: 750, y: 90 },
  ],
  edges: [
    { id: 'sample-edge-source-summary', source: 'sample-source', target: 'sample-summary' },
    { id: 'sample-edge-summary-review', source: 'sample-summary', target: 'sample-review' },
    { id: 'sample-edge-review-checklist', source: 'sample-review', target: 'sample-checklist' },
  ],
}
export const demoMemories = [
  {
    id: 'sample-memory-1',
    title: 'NEXUS 的设计语言',
    category: '知识库',
    excerpt: '克制的深色界面、清晰的信息层级，以及让工作保持专注的交互。',
    tags: ['设计规范', 'NEXUS'],
  },
  {
    id: 'sample-memory-2',
    title: '项目架构讨论摘要',
    category: '对话记录',
    excerpt: '将界面、业务状态与系统能力分层，为后续多模型和 Agent 调度保留边界。',
    tags: ['架构', '工程'],
  },
  {
    id: 'sample-memory-3',
    title: '研究协作中的关键节点',
    category: '人物与事件',
    excerpt: '将研究任务、产出与来源关联，形成可以回溯的知识脉络。',
    tags: ['协作', '研究'],
  },
] as const
