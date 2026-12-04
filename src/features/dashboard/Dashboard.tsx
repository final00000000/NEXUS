import { useI18n, useLocale } from '../../i18n'
import { lazy, Suspense, useMemo, useState } from 'react'
import { motion } from 'framer-motion'
import {
  Activity,
  ArrowDownToLine,
  ArrowRight,
  ArrowUpRight,
  Archive,
  Bot,
  Check,
  ChevronRight,
  CircleDot,
  Cpu,
  FileText,
  FolderOpen,
  Layers3,
  Plus,
  Search,
  ShieldCheck,
  Sparkles,
  TerminalSquare,
  Trash2,
  Workflow,
  Zap,
} from 'lucide-react'
import { useWorkspace } from '../../stores/workspaceStore'
import { useData } from '../../stores/dataStore'
import { useExecution } from '../../stores/executionStore'
import { DataStatus } from '../../components/DataStatus'
import { activitySeries } from '../../domain/workspace'
import { demoTasks, demoUsage, demoTokenTotal } from '../../data/demo'
import {
  Badge,
  Button,
  EmptyState,
  IconButton,
  Modal,
  PageHeader,
  SectionHeading,
  TextLink,
  formatTime,
} from '../../components/ui'
const TrendChart = lazy(() => import('../../components/TrendChart'))
function NexusOrbit() {
  const t = useI18n()

  return (
    <div className="nexus-orbit" aria-hidden="true">
      <svg viewBox="0 0 350 200">
        <defs>
          <linearGradient id="orbit-line">
            <stop stopColor="#7770aa" stopOpacity=".1" />
            <stop offset=".5" stopColor="#aaa0d8" stopOpacity=".6" />
            <stop offset="1" stopColor="#7770aa" stopOpacity=".1" />
          </linearGradient>
        </defs>
        <ellipse
          cx="175"
          cy="103"
          rx="125"
          ry="48"
          fill="none"
          stroke="url(#orbit-line)"
          transform="rotate(-25 175 103)"
        />
        <ellipse
          cx="175"
          cy="103"
          rx="125"
          ry="48"
          fill="none"
          stroke="url(#orbit-line)"
          transform="rotate(25 175 103)"
        />
        <circle
          cx="175"
          cy="103"
          r="72"
          fill="none"
          stroke="#8e83bf"
          strokeOpacity=".12"
          strokeDasharray="3 7"
        />
        <path
          d="m69 74 106 29 105-45M74 152l101-49 104 49"
          stroke="#9b8fc8"
          strokeOpacity=".15"
          fill="none"
        />
        <circle cx="69" cy="74" r="4" fill="#a798df" />
        <circle cx="279" cy="152" r="4" fill="#70b9a8" />
        <circle cx="280" cy="58" r="3" fill="#a798df" />
        <circle cx="74" cy="152" r="3" fill="#657591" />
      </svg>
      <div className="orbit-core">
        <img src="/nexus.svg" alt="" />
      </div>
      <span className="orbit-label label-1">
        <Bot size={12} />
        {t('AGENTS')}
      </span>
      <span className="orbit-label label-2">
        <Layers3 size={12} />
        {t('MODELS')}
      </span>
      <span className="orbit-label label-3">
        <Workflow size={12} />
        {t('WORKFLOWS')}
      </span>
    </div>
  )
}
export function Dashboard({ onNewTask }: { onNewTask(): void }) {
  const t = useI18n()
  const locale = useLocale()

  const { snapshot, runtime, demo, navigate, archiveTask, deleteTask, saving } = useWorkspace()
  const overview = useData((s) => s.overview)
  const execution = useExecution((s) => s.overview)
  const running = execution?.runs.filter((r) => r.status === 'running') ?? []
  const [filter, setFilter] = useState('all')
  const [query, setQuery] = useState('')
  const [deleteId, setDeleteId] = useState<string | null>(null)
  const series = useMemo(() => activitySeries(snapshot, 7), [snapshot])
  const labels = useMemo(() => series.map((p) => p.label), [series])
  const values = useMemo(() => (demo ? demoUsage : series.map((p) => p.value)), [demo, series])
  const draftCount = snapshot.tasks.filter((t) => t.status === 'draft').length
  const tasks = snapshot.tasks.filter(
    (task) =>
      (filter === 'all' || task.status === filter) &&
      `${task.title} ${task.description}`.toLowerCase().includes(query.toLowerCase()),
  )
  const metrics = [
    {
      label: t('在线 AGENT'),
      value: demo ? '3' : String(new Set(running.map((r) => r.agentId).filter(Boolean)).size),
      suffix: demo ? '/ 3' : `/ ${overview?.agents.length ?? 0}`,
      icon: Bot,
      detail: demo
        ? t('示例 · 3 个协作角色')
        : t('{0} 个本地配置 · 状态来自真实进程', [overview?.agents.length ?? 0]),
      accent: 'purple',
    },
    {
      label: t('执行中任务'),
      value: demo ? '2' : String(running.length),
      suffix: '',
      icon: CircleDot,
      detail: demo ? t('示例 · 12 个已完成') : t('{0} 个草稿已准备好', [draftCount]),
      accent: 'blue',
    },
    {
      label: t('TOKEN 消耗'),
      value: demo
        ? demoTokenTotal.toFixed(1)
        : String((overview?.analytics.inputTokens ?? 0) + (overview?.analytics.outputTokens ?? 0)),
      suffix: demo ? 'k' : '',
      icon: Zap,
      detail: demo
        ? t('示例 · 本周累计')
        : t('近 {0} 天 · {1} 次调用', [useData.getState().days, overview?.analytics.calls ?? 0]),
      accent: 'amber',
    },
    {
      label: t('本地活动'),
      value: String(snapshot.activities.length),
      suffix: t('条'),
      icon: Activity,
      detail: t('真实工作区 · 最近 500 条内'),
      accent: 'green',
    },
  ]
  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.2 }}>
      <PageHeader
        eyebrow={t('YOUR AI, IN SYNC')}
        title={t('总控中心')}
        description={t('一处掌握你的 Agent、任务与数字世界。')}
        actions={
          <>
            <Badge>
              {new Date().toLocaleDateString(locale, {
                month: 'long',
                day: 'numeric',
                weekday: 'short',
              })}
            </Badge>
            <Button variant="primary" onClick={onNewTask}>
              <Plus size={16} />
              {t('创建任务')}
            </Button>
          </>
        }
      />
      <DataStatus />
      <section className="welcome-panel">
        <div className="welcome-copy">
          <div className="welcome-kicker">
            <span className="status-dot" /> {t('YOUR LOCAL COMMAND CENTER')}
          </div>
          <h2>
            {t('把想法，变成下一步')}
            <span>。</span>
          </h2>
          <p>{t('连接智能，保持专注。你的工作空间已准备就绪。')}</p>
          <button className="hero-link" onClick={() => navigate('models')}>
            {t('探索模型中心')}
            <ArrowRight size={15} />
          </button>
        </div>
        <NexusOrbit />
        <div className="welcome-status">
          <span>
            <ShieldCheck size={14} />
            {t('本地优先')}
          </span>
          <span>
            <span className="status-dot" />
            {runtime?.mode === 'desktop' ? t('桌面已连接') : t('预览模式')}
          </span>
        </div>
      </section>
      <section className="metric-strip" aria-label={t('工作区指标')}>
        {metrics.map((metric, index) => (
          <div className="metric" key={metric.label}>
            <div className="metric-label">
              <span>{metric.label}</span>
              <metric.icon size={16} />
              {demo && index < 3 && <small>{t('示例')}</small>}
            </div>
            <div className="metric-value">
              {metric.value}
              <span>{metric.suffix}</span>
            </div>
            <div className="metric-detail">
              <span className={`tiny-dot ${metric.accent}`} />
              {metric.detail}
            </div>
          </div>
        ))}
      </section>
      <div className="dashboard-middle">
        <section className="panel trend-panel">
          <SectionHeading
            title={demo ? t('Token 使用趋势') : t('工作区脉搏')}
            subtitle={demo ? t('独立示例数据 · 不计入真实用量') : t('真实本地活动，记录每一次推进')}
            action={<Badge>{demo ? t('示例 · 近 7 天') : t('近 7 天')}</Badge>}
          />
          <div className="chart-summary">
            <strong>
              {demo
                ? demoTokenTotal.toFixed(1)
                : series.reduce((sum, point) => sum + point.value, 0)}
              <small>{demo ? 'k tokens' : t('条本地活动')}</small>
            </strong>
            <span className="chart-legend">
              <i />
              {demo ? t('示例用量') : t('活动记录')}
            </span>
          </div>
          <Suspense fallback={<div className="chart-loading">{t('图表载入中…')}</div>}>
            <TrendChart
              labels={labels}
              values={values}
              label={demo ? t('示例 · Token (k)') : t('本地活动')}
            />
          </Suspense>
        </section>
        <section className="panel system-panel">
          <SectionHeading
            title={t('系统概况')}
            subtitle={t('从你的设备，实时读取')}
            action={<Cpu size={17} className="muted" />}
          />
          <div className="system-health">
            <div className="health-icon">
              <Check size={20} />
            </div>
            <div>
              <strong>{t('工作区已就绪')}</strong>
              <span>{t('本地状态已载入')}</span>
            </div>
            <Badge tone="green" dot>
              {t('Ready')}
            </Badge>
          </div>
          <div className="system-row">
            <span>{t('运行环境')}</span>
            <strong>
              {runtime?.mode === 'desktop' ? 'Tauri · Windows' : t('Web · 浏览器预览')}
            </strong>
          </div>
          <div className="system-row">
            <span>{t('应用版本')}</span>
            <strong>v{runtime?.appVersion}</strong>
          </div>
          <div className="system-row">
            <span>{t('数据存储')}</span>
            <strong>
              {runtime?.mode === 'desktop' ? t('SQLite · 本地数据中心') : t('浏览器本地存储')}
            </strong>
          </div>
          <div className="system-row">
            <span>{t('模型服务')}</span>
            <Badge>
              {overview?.models.length ?? 0} {t('个本地配置')}
            </Badge>
          </div>
          <div className="system-foot">
            <FolderOpen size={14} />
            <span>{t('所有草稿留在当前设备')}</span>
            <button aria-label={t('查看数据设置')} onClick={() => navigate('settings')}>
              <ChevronRight size={15} />
            </button>
          </div>
        </section>
      </div>
      <div className="dashboard-bottom">
        <section className="panel tasks-panel">
          <SectionHeading
            title={demo ? t('最近任务 · 示例') : t('任务工作台')}
            subtitle={demo ? t('展示未来的任务执行体验') : t('给下一次执行，一个清晰的起点')}
            action={<TextLink onClick={onNewTask}>{t('新建草稿')}</TextLink>}
          />
          {!demo && (
            <div className="table-toolbar">
              <div className="segmented">
                {[
                  ['all', t('全部')],
                  ['draft', t('草稿')],
                  ['archived', t('已归档')],
                ].map(([key, label]) => (
                  <button
                    key={key}
                    className={filter === key ? 'selected' : ''}
                    onClick={() => setFilter(key)}
                  >
                    {label}
                    {key === 'all' && <span>{snapshot.tasks.length}</span>}
                  </button>
                ))}
              </div>
              <div className="small-search">
                <Search size={14} />
                <input
                  aria-label={t('搜索任务')}
                  placeholder={t('搜索任务…')}
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                />
              </div>
            </div>
          )}
          {demo ? (
            <div className="task-table">
              <div className="task-table-head">
                <span>{t('任务')}</span>
                <span>{t('智能体')}</span>
                <span>{t('状态')}</span>
                <span>{t('词元')}</span>
              </div>
              {demoTasks.map((task) => (
                <div className="task-row demo-task" key={task.id}>
                  <div className="task-name">
                    <span className="task-icon">
                      <FileText size={16} />
                    </span>
                    <span>
                      <strong>{task.title}</strong>
                      <small>{task.subtitle}</small>
                    </span>
                  </div>
                  <span className="muted">{task.agent}</span>
                  <Badge tone={task.color}>{task.status}</Badge>
                  <span className="mono muted">{task.tokens}</span>
                </div>
              ))}
            </div>
          ) : tasks.length ? (
            <div className="task-table">
              {tasks.slice(0, 20).map((task) => (
                <div className="task-row real-task" key={task.id}>
                  <div className="task-name">
                    <span className="task-icon">
                      <FileText size={16} />
                    </span>
                    <span>
                      <strong>{task.title}</strong>
                      <small>
                        {task.target === 'unassigned' ? t('未分配') : task.target} ·{' '}
                        {formatTime(task.createdAt)}
                      </small>
                    </span>
                  </div>
                  <Badge tone={task.status === 'draft' ? 'purple' : 'neutral'}>
                    {task.status === 'draft' ? t('草稿') : t('已归档')}
                  </Badge>
                  <div className="row-actions">
                    <IconButton
                      label={
                        task.status === 'draft'
                          ? t('归档 {0}', [task.title])
                          : t('恢复 {0}', [task.title])
                      }
                      disabled={saving}
                      onClick={() => void archiveTask(task.id)}
                    >
                      {task.status === 'draft' ? (
                        <Archive size={15} />
                      ) : (
                        <ArrowDownToLine size={15} />
                      )}
                    </IconButton>
                    <IconButton
                      label={t('删除 {0}', [task.title])}
                      onClick={() => setDeleteId(task.id)}
                    >
                      <Trash2 size={15} />
                    </IconButton>
                  </div>
                </div>
              ))}
              {tasks.length > 20 && (
                <p className="table-caption">{t('显示前 20 条，请使用搜索缩小范围。')}</p>
              )}
            </div>
          ) : (
            <EmptyState
              compact
              icon={Layers3}
              title={
                snapshot.tasks.length ? t('没有匹配的任务') : t('下一件有意思的事，从这里开始')
              }
              description={
                snapshot.tasks.length
                  ? t('试试其他关键词或筛选条件。')
                  : t('创建一个任务草稿，记录目标与上下文。')
              }
              action={
                !snapshot.tasks.length && (
                  <Button variant="ghost" onClick={onNewTask}>
                    <Plus size={14} />
                    {t('创建第一个任务')}
                  </Button>
                )
              }
            />
          )}
        </section>
        <section className="panel activity-panel">
          <SectionHeading
            title={t('最近活动')}
            action={
              <Badge>
                {snapshot.activities.length} {t('条')}
              </Badge>
            }
          />
          {snapshot.activities.length ? (
            <div className="activity-timeline">
              {snapshot.activities.slice(0, 4).map((item) => (
                <div className="activity-item" key={item.id}>
                  <span className="timeline-dot" />
                  <div>
                    <p>{item.summary}</p>
                    <small>{formatTime(item.createdAt)}</small>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="activity-empty">
              <span className="timeline-dot" />
              <div>
                <strong>{t('欢迎来到 NEXUS')}</strong>
                <p>{t('创建草稿或保存设置后，真实操作会出现在这里。')}</p>
                <small>{t('等待第一条活动')}</small>
              </div>
            </div>
          )}
          <div className="quick-actions">
            <span className="eyebrow">{t('QUICK ACCESS')}</span>
            <button onClick={() => navigate('terminal')}>
              <TerminalSquare size={15} />
              <span>{t('打开终端工作台')}</span>
              <ArrowUpRight size={14} />
            </button>
            <button onClick={() => navigate('workflow')}>
              <Workflow size={15} />
              <span>{t('设计一个工作流')}</span>
              <ArrowUpRight size={14} />
            </button>
          </div>
        </section>
      </div>
      <div className="dashboard-note">
        <Sparkles size={13} />
        <span>{t('好的工具，让你更接近想做的事。')}</span>
        <button onClick={() => navigate('agents')}>
          {t('认识 Agent Center')}
          <ArrowRight size={13} />
        </button>
      </div>
      <Modal
        open={!!deleteId}
        onClose={() => setDeleteId(null)}
        title={t('删除这个任务草稿？')}
        subtitle={t('此操作会删除本地草稿，活动记录仍会保留。')}
      >
        <div className="modal-footer">
          <Button onClick={() => setDeleteId(null)}>{t('取消')}</Button>
          <Button
            variant="danger"
            disabled={saving}
            onClick={async () => {
              if (deleteId && (await deleteTask(deleteId))) setDeleteId(null)
            }}
          >
            {t('确认删除')}
          </Button>
        </div>
      </Modal>
    </motion.div>
  )
}
