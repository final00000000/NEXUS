import { useState } from 'react'
import {
  ArrowRight,
  Bot,
  GitBranch,
  History,
  Layers3,
  Plus,
  Search,
  TerminalSquare,
} from 'lucide-react'
import { demoAgents } from '../../data/demo'
import { AgentManager } from './AgentManager'
import { useData } from '../../stores/dataStore'
import { useWorkspace } from '../../stores/workspaceStore'
import {
  Badge,
  Button,
  EmptyState,
  Modal,
  PageHeader,
  PhaseNotice,
  SectionHeading,
} from '../../components/ui'
export default function Agents() {
  const { demo, toggleDemo, navigate } = useWorkspace()
  const overview = useData((s) => s.overview)
  const [query, setQuery] = useState('')
  const [detail, setDetail] = useState<(typeof demoAgents)[number] | null>(null)
  const [info, setInfo] = useState(false)
  const agents = demo
    ? demoAgents.filter((a) => `${a.name} ${a.role}`.toLowerCase().includes(query.toLowerCase()))
    : []
  return (
    <div>
      <PageHeader
        eyebrow="A TEAM THAT THINKS WITH YOU"
        title="Agent Center"
        description="为每一种想法，找到擅长它的智能伙伴。"
        actions={
          <Button variant="primary" onClick={() => setInfo(true)}>
            <Plus size={16} />
            运行时接入说明
          </Button>
        }
      />
      <PhaseNotice phase={4}>
        Agent 配置保存在本地 SQLite。真实 CLI 与任务执行将在 Phase 4 接入。
      </PhaseNotice>
      <div className="section-toolbar">
        <div className="tab-label">
          全部 Agent <Badge>{demo ? agents.length : (overview?.agents.length ?? 0)}</Badge>
        </div>
        <div className="search-field">
          <Search size={16} />
          <input
            placeholder="搜索 Agent…"
            aria-label="搜索 Agent"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
      </div>
      {!demo ? (
        <AgentManager query={query} />
      ) : agents.length ? (
        <div className="agent-grid">
          {agents.map((agent) => (
            <button className="agent-card panel" key={agent.id} onClick={() => setDetail(agent)}>
              <div className="agent-card-top">
                <span className={`agent-avatar ${agent.color}`}>{agent.initials}</span>
                <Badge tone="amber">示例 · 只读</Badge>
              </div>
              <h2>
                {agent.name}
                <small>{agent.provider}</small>
              </h2>
              <h3>{agent.role}</h3>
              <p>{agent.description}</p>
              <div className="chip-row">
                {agent.skills.map((skill) => (
                  <span className="chip" key={skill}>
                    {skill}
                  </span>
                ))}
              </div>
              <div className="agent-card-bottom">
                <span>查看角色详情</span>
                <ArrowRight size={15} />
              </div>
            </button>
          ))}
        </div>
      ) : (
        <section className="panel">
          <EmptyState
            icon={Bot}
            title={query ? '没有匹配的 Agent' : '你的 AI 团队，即将就位'}
            description="Agent Runtime 将连接真实 CLI，处理任务、输出与进程生命周期。"
            action={
              <Button onClick={toggleDemo}>
                <Layers3 size={15} />
                {demo ? '退出演示视图' : '查看角色示例'}
              </Button>
            }
          />
        </section>
      )}
      <div className="two-columns section-space">
        <section className="panel">
          <SectionHeading
            title="协作关系"
            subtitle="清晰的分工，连贯的上下文"
            action={<GitBranch size={17} className="muted" />}
          />
          <div className="collaboration-diagram">
            <div className="diagram-root">
              <img src="/nexus.svg" alt="" />
              <span>
                NEXUS Orchestrator<small>{demo ? '示例架构' : '待 Phase 5 接入'}</small>
              </span>
            </div>
            <div className="diagram-connectors" />
            <div className="diagram-children">
              {['Code', 'Research', 'Knowledge'].map((name) => (
                <div key={name}>
                  <Bot size={17} />
                  <span>{name}</span>
                </div>
              ))}
            </div>
          </div>
        </section>
        <section className="panel">
          <SectionHeading
            title="执行历史"
            subtitle="真实执行产生后，结果将在这里汇总"
            action={<History size={17} className="muted" />}
          />
          <EmptyState
            compact
            icon={History}
            title="还没有执行记录"
            description="尚未启动任何 Agent 进程。"
          />
        </section>
      </div>
      <Modal
        open={info}
        onClose={() => setInfo(false)}
        title="接入你的第一个 Agent"
        subtitle="真实运行时计划在 Phase 4 交付。"
      >
        <div className="modal-body">
          <p>
            将支持 Codex CLI、Gemini CLI
            的进程管理、实时输出、任务分配与终止。当前不会启动进程或读取 CLI 凭据。
          </p>
          <div className="inline-note">
            <TerminalSquare size={18} />
            可先查看终端工作台的布局。
          </div>
        </div>
        <div className="modal-footer">
          <Button
            onClick={() => {
              setInfo(false)
              navigate('terminal')
            }}
          >
            查看 Terminal
            <ArrowRight size={15} />
          </Button>
        </div>
      </Modal>
      <Modal
        open={!!detail}
        onClose={() => setDetail(null)}
        title={detail ? `${detail.name} · 角色示例` : 'Agent 详情'}
        subtitle="这是只读的界面示例，不是已接入的 Agent。"
      >
        {detail && (
          <div className="modal-body">
            <Badge tone="purple">{detail.role}</Badge>
            <p>{detail.description}</p>
            <div className="detail-list">
              <div>
                <span>计划适配工具</span>
                <strong>{detail.provider}</strong>
              </div>
              <div>
                <span>运行状态</span>
                <strong>示例 · 未连接</strong>
              </div>
              <div>
                <span>实际执行记录</span>
                <strong>0</strong>
              </div>
            </div>
          </div>
        )}
      </Modal>
    </div>
  )
}
