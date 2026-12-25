import { useI18n } from '../../i18n'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  addEdge,
  Background,
  BackgroundVariant,
  Controls,
  ReactFlow,
  useEdgesState,
  useNodesState,
  type Connection,
  type Edge,
  type Node,
} from '@xyflow/react'
import '@xyflow/react/dist/style.css'
import { Bot, Braces, GitBranch, MousePointer2, Play, Save, Wrench } from 'lucide-react'
import { useWorkspace } from '../../stores/workspaceStore'
import type { FlowNode } from '../../domain/types'
import { demoWorkflow } from '../../data/demo'
import { PlanPanel } from '../agents/PlanPanel'
import { SchedulePanel } from './SchedulePanel'
import { Badge, Button, PageHeader, PhaseNotice } from '../../components/ui'
const kinds = [
  { type: 'agent', name: 'Agent 节点', icon: Bot, description: '分配智能体任务' },
  { type: 'model', name: '模型节点', icon: Braces, description: '调用语言模型' },
  { type: 'condition', name: '条件节点', icon: GitBranch, description: '根据条件选择路径' },
  { type: 'tool', name: '工具节点', icon: Wrench, description: '调用外部能力' },
] as const
type CanvasNode = Node<{ label: string; kind: FlowNode['type'] }>
export default function WorkflowPage() {
  const t = useI18n()

  const draft = useWorkspace((s) => s.snapshot.workflow)
  const theme = useWorkspace((s) => s.snapshot.preferences.theme)
  const saveWorkflow = useWorkspace((s) => s.saveWorkflow)
  const saving = useWorkspace((s) => s.saving)
  const notify = useWorkspace((s) => s.notify)
  const setWorkflowDirty = useWorkspace((s) => s.setWorkflowDirty)
  const demo = useWorkspace((s) => s.demo)
  const [name, setName] = useState(draft.name)
  const [dirty, setDirty] = useState(false)
  const editRevision = useRef(0)
  const markDirty = useCallback(() => {
    editRevision.current += 1
    setDirty(true)
  }, [])
  const [nodes, setNodes, changeNodes] = useNodesState<CanvasNode>(
    draft.nodes.map((n) => ({
      id: n.id,
      position: { x: n.x, y: n.y },
      data: { label: n.label, kind: n.type },
      className: `flow-node-${n.type}`,
    })),
  )
  const [edges, setEdges, changeEdges] = useEdgesState<Edge>(
    draft.edges.map((e) => ({ ...e, animated: false })),
  )
  const demoNodes = useMemo<CanvasNode[]>(
    () =>
      demoWorkflow.nodes.map((node) => ({
        id: node.id,
        position: { x: node.x, y: node.y },
        data: { label: t(node.label), kind: node.type },
        className: `flow-node-${node.type}`,
      })),
    [t],
  )
  const demoEdges = useMemo<Edge[]>(
    () => demoWorkflow.edges.map((edge) => ({ ...edge, animated: false })),
    [],
  )
  const visibleNodes = demo ? demoNodes : nodes
  const visibleEdges = demo ? demoEdges : edges
  const onConnect = useCallback(
    (connection: Connection) => {
      setEdges((items) => addEdge(connection, items))
      markDirty()
    },
    [setEdges, markDirty],
  )
  useEffect(() => {
    setWorkflowDirty(dirty)
  }, [dirty, setWorkflowDirty])
  useEffect(() => () => setWorkflowDirty(false), [setWorkflowDirty])
  useEffect(() => {
    if (!dirty) return
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault()
    }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [dirty])
  function add(type: FlowNode['type'], label: string) {
    if (nodes.length >= 100) {
      notify(t('单个画布最多 100 个节点。'), 'error')
      return
    }
    setNodes((items) => [
      ...items,
      {
        id: crypto.randomUUID(),
        position: { x: 70 + (items.length % 3) * 240, y: 70 + Math.floor(items.length / 3) * 120 },
        data: { label, kind: type },
        className: `flow-node-${type}`,
      },
    ])
    markDirty()
  }
  async function save() {
    const savingRevision = editRevision.current
    const result = await saveWorkflow({
      ...draft,
      name: name.trim() || t('未命名工作流'),
      nodes: nodes.map((n) => ({
        id: n.id,
        type: n.data.kind,
        label: n.data.label,
        x: n.position.x,
        y: n.position.y,
      })),
      edges: edges
        .filter((e) => nodes.some((n) => n.id === e.source) && nodes.some((n) => n.id === e.target))
        .map(({ id, source, target }) => ({ id, source, target })),
    })
    if (result && editRevision.current === savingRevision) setDirty(false)
  }
  return (
    <div>
      <PageHeader
        eyebrow="CONNECT IDEAS. DESIGN THE FLOW."
        title={t('Workflow')}
        description={t('让每一步有序连接，把重复的事交给流程。')}
        actions={
          <>
            <Button
              onClick={() => notify(t('在下方从画布生成执行计划，配置节点输入后保存并执行。'))}
            >
              <Play size={14} />
              {t('运行说明')}
            </Button>
            <Button variant="primary" onClick={() => void save()} disabled={saving || demo}>
              <Save size={15} />
              {saving ? t('保存中…') : t('保存草稿')}
            </Button>
          </>
        }
      />
      <PhaseNotice phase={6}>
        {t(
          demo
            ? '演示视图展示独立样例流程，真实工作流草稿不会在此显示或修改。'
            : '画布用于设计连接；生成的执行计划独立保存，编辑画布不会修改已保存的执行版本。',
        )}
      </PhaseNotice>
      <div className="workflow-editor">
        <aside className="node-palette">
          <div className="eyebrow">{t('NODE LIBRARY')}</div>
          <h3>{t('构建你的流程')}</h3>
          <p>{t('点击添加节点，拖动端点连接。')}</p>
          {kinds.map((kind) => (
            <button key={kind.type} disabled={demo} onClick={() => add(kind.type, t(kind.name))}>
              <span className={`node-icon ${kind.type}`}>
                <kind.icon size={18} />
              </span>
              <span>
                {t(kind.name)}
                <small>{t(kind.description)}</small>
              </span>
              <span className="node-plus">+</span>
            </button>
          ))}
          <div className="palette-tip">
            <MousePointer2 size={17} />
            <span>{t('选中节点后按 Delete 删除。拖动背景平移，滚轮缩放。')}</span>
          </div>
        </aside>
        <div className="canvas-container">
          <div className="canvas-heading">
            <input
              aria-label={t('工作流名称')}
              maxLength={120}
              readOnly={demo}
              value={demo ? t(demoWorkflow.name) : name}
              onChange={(e) => {
                setName(e.target.value)
                markDirty()
              }}
            />
            <Badge tone={dirty ? 'amber' : 'neutral'}>
              {dirty ? t('未保存') : t('已保存草稿')}
            </Badge>
            <span>
              {visibleNodes.length} {t('节点 ·')}
              {visibleEdges.length} {t('连接')}
            </span>
          </div>
          <div className="flow-canvas">
            <ReactFlow
              nodes={visibleNodes}
              edges={visibleEdges}
              onNodesChange={(changes) => {
                if (demo) return
                changeNodes(changes)
                if (changes.some((c) => c.type !== 'select' && c.type !== 'dimensions')) markDirty()
              }}
              onEdgesChange={(changes) => {
                if (demo) return
                changeEdges(changes)
                if (changes.some((c) => c.type !== 'select')) markDirty()
              }}
              onConnect={onConnect}
              nodesDraggable={!demo}
              nodesConnectable={!demo}
              elementsSelectable={!demo}
              fitView
              colorMode={theme}
              deleteKeyCode={demo ? null : ['Backspace', 'Delete']}
              minZoom={0.3}
              maxZoom={1.7}
            >
              <Background variant={BackgroundVariant.Dots} gap={22} size={1} />
              <Controls showInteractive={false} />
              {!visibleNodes.length && (
                <div className="canvas-empty">
                  <GitBranch size={30} />
                  <h3>{t('从一个节点开始')}</h3>
                  <p>{t('从左侧添加 Agent、模型、条件或工具节点。')}</p>
                </div>
              )}
            </ReactFlow>
          </div>
        </div>
      </div>
      {!demo && (
        <>
          <PlanPanel
            kind="workflow"
            initial={
              nodes.length
                ? {
                    name: name.trim() || t('未命名工作流'),
                    kind: 'workflow',
                    nodes: nodes.map((n) => ({
                      id: n.id,
                      title: n.data.label,
                      kind: n.data.kind,
                      agentId: null,
                      modelId: null,
                      cwd: '',
                      prompt: '',
                      tool: 'text',
                      dependsOn: edges.filter((e) => e.target === n.id).map((e) => e.source),
                    })),
                  }
                : undefined
            }
          />
          <SchedulePanel />
        </>
      )}
    </div>
  )
}
