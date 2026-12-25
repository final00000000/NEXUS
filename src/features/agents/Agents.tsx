import { useI18n } from '../../i18n'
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
import { PlanPanel } from './PlanPanel'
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
  const t = useI18n()

  const demo = useWorkspace((s) => s.demo)
  const toggleDemo = useWorkspace((s) => s.toggleDemo)
  const navigate = useWorkspace((s) => s.navigate)
  const agentCount = useData((s) => s.overview?.agents.length ?? 0)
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
        title={t('Agent Center')}
        description={t('为每一种想法，找到擅长它的智能伙伴。')}
        actions={
          <Button variant="primary" onClick={() => setInfo(true)}>
            <Plus size={16} />
            {t('运行时接入说明')}
          </Button>
        }
      />
      <PhaseNotice phase={5}>
        {t('Agent 配置保存在本地 SQLite，可在终端分配任务并查看真实执行状态。')}
      </PhaseNotice>
      <div className="section-toolbar">
        <div className="tab-label">
          {t('全部 Agent')}
          <Badge>{demo ? agents.length : agentCount}</Badge>
        </div>
        <div className="search-field">
          <Search size={16} />
          <input
            placeholder={t('搜索 Agent…')}
            aria-label={t('搜索 Agent')}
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
                <Badge tone="amber">{t('示例 · 只读')}</Badge>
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
                <span>{t('查看角色详情')}</span>
                <ArrowRight size={15} />
              </div>
            </button>
          ))}
        </div>
      ) : (
        <section className="panel">
          <EmptyState
            icon={Bot}
            title={query ? t('没有匹配的 Agent') : t('你的 AI 团队，即将就位')}
            description={t('Agent Runtime 将连接真实 CLI，处理任务、输出与进程生命周期。')}
            action={
              <Button onClick={toggleDemo}>
                <Layers3 size={15} />
                {demo ? t('退出演示视图') : t('查看角色示例')}
              </Button>
            }
          />
        </section>
      )}
      {!demo && <PlanPanel />}
      {demo && (
        <div className="two-columns section-space">
          <section className="panel">
            <SectionHeading
              title={t('协作关系')}
              subtitle={t('清晰的分工，连贯的上下文')}
              action={<GitBranch size={17} className="muted" />}
            />
            <div className="collaboration-diagram">
              <div className="diagram-root">
                <img src="/nexus.svg" alt="" />
                <span>
                  NEXUS Orchestrator<small>{demo ? t('示例架构') : t('待 Phase 5 接入')}</small>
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
              title={t('执行历史')}
              subtitle={t('真实执行产生后，结果将在这里汇总')}
              action={<History size={17} className="muted" />}
            />
            <EmptyState
              compact
              icon={History}
              title={t('还没有执行记录')}
              description={t('尚未启动任何 Agent 进程。')}
            />
          </section>
        </div>
      )}
      <Modal
        open={info}
        onClose={() => setInfo(false)}
        title={t('接入你的第一个 Agent')}
        subtitle={t('在终端选择工作目录、CLI 和 Agent 后执行任务。')}
      >
        <div className="modal-body">
          <p>
            {t(
              '已支持 Codex CLI、Gemini CLI 进程、实时输出和终止。登录由本机 CLI 管理，执行前需选择任务和工作目录。',
            )}
          </p>
          <div className="inline-note">
            <TerminalSquare size={18} />
            {t('打开终端工作台创建真实任务。')}
          </div>
        </div>
        <div className="modal-footer">
          <Button
            onClick={() => {
              setInfo(false)
              navigate('terminal')
            }}
          >
            {t('查看 Terminal')}
            <ArrowRight size={15} />
          </Button>
        </div>
      </Modal>
      <Modal
        open={!!detail}
        onClose={() => setDetail(null)}
        title={detail ? t('{0} · 角色示例', [detail.name]) : t('Agent 详情')}
        subtitle={t('这是只读的界面示例，不是已接入的 Agent。')}
      >
        {detail && (
          <div className="modal-body">
            <Badge tone="purple">{detail.role}</Badge>
            <p>{detail.description}</p>
            <div className="detail-list">
              <div>
                <span>{t('计划适配工具')}</span>
                <strong>{detail.provider}</strong>
              </div>
              <div>
                <span>{t('运行状态')}</span>
                <strong>{t('示例 · 未连接')}</strong>
              </div>
              <div>
                <span>{t('实际执行记录')}</span>
                <strong>0</strong>
              </div>
            </div>
          </div>
        )}
      </Modal>
    </div>
  )
}
