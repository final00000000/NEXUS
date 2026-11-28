import {
  LayoutDashboard,
  Bot,
  Boxes,
  TerminalSquare,
  Workflow,
  BrainCircuit,
  ChartNoAxesCombined,
  Settings2,
} from 'lucide-react'
import type { PageId } from '../domain/types'
export const navigation = [
  {
    id: 'dashboard',
    name: 'Dashboard',
    label: '总控中心',
    icon: LayoutDashboard,
    group: 'workspace',
  },
  { id: 'agents', name: 'Agent Center', label: '智能体中心', icon: Bot, group: 'workspace' },
  { id: 'models', name: 'Model Hub', label: '模型中心', icon: Boxes, group: 'workspace' },
  { id: 'terminal', name: 'Terminal', label: '终端', icon: TerminalSquare, group: 'workspace' },
  { id: 'workflow', name: 'Workflow', label: '工作流', icon: Workflow, group: 'intelligence' },
  { id: 'memory', name: 'Memory', label: '长期记忆', icon: BrainCircuit, group: 'intelligence' },
  {
    id: 'analytics',
    name: 'Analytics',
    label: '使用分析',
    icon: ChartNoAxesCombined,
    group: 'intelligence',
  },
  { id: 'settings', name: 'Settings', label: '设置', icon: Settings2, group: 'system' },
] satisfies { id: PageId; name: string; label: string; icon: typeof Bot; group: string }[]
