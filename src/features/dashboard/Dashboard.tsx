import { useI18n, useLocale } from '../../i18n'
import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react'
import { motion } from 'framer-motion'
import {
  Activity,
  AlertTriangle,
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
  Pencil,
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
import type { Task } from '../../domain/types'
import { useData } from '../../stores/dataStore'
import { useExecution } from '../../stores/executionStore'
import { desktop } from '../../services/platform'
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
import {
  countDraftTasks,
  dashboardReadState,
  filterVisibleTasks,
  MAX_VISIBLE_TASKS,
} from './derive'
const TrendChart = lazy(() => import('../../components/TrendChart'))
const emptyTasks: never[] = []
function NexusOrbit() {
  const t = useI18n()

  return (
    <div className="nexus-orbit" aria-hidden="true">
      <svg viewBox="0 0 350 200">
        <defs>
          <linearGradient id="orbit-line" x1="0" y1="0" x2="1" y2="0">
            <stop className="orbit-stop-edge" stopOpacity=".08" />
            <stop offset=".5" className="orbit-stop-mid" stopOpacity=".62" />
            <stop offset="1" className="orbit-stop-edge" stopOpacity=".08" />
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
          className="orbit-dash-ring"
          cx="175"
          cy="103"
          r="72"
          fill="none"
          strokeOpacity=".18"
          strokeDasharray="3 7"
        />
        <path
          d="m69 74 106 29 105-45M74 152l101-49 104 49"
          className="orbit-link"
          strokeOpacity=".2"
          fill="none"
        />
        <circle cx="69" cy="74" r="4" className="orbit-node-accent" />
        <circle cx="279" cy="152" r="4" className="orbit-node-status" />
        <circle cx="280" cy="58" r="3" className="orbit-node-accent" opacity=".72" />
        <circle cx="74" cy="152" r="3" className="orbit-node-muted" />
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
export function Dashboard({
  onNewTask,
  onEditTask,
}: {
  onNewTask(): void
  onEditTask(task: Task): void
}) {
  const t = useI18n()
  const locale = useLocale()
  const tasks = useWorkspace((s) => s.snapshot.tasks)
  const activities = useWorkspace((s) => s.snapshot.activities)
  const workspaceError = useWorkspace((s) => s.error)
  const runtime = useWorkspace((s) => s.runtime)
  const demo = useWorkspace((s) => s.demo)
  const navigate = useWorkspace((s) => s.navigate)
  const archiveTask = useWorkspace((s) => s.archiveTask)
  const deleteTask = useWorkspace((s) => s.deleteTask)
  const saving = useWorkspace((s) => s.saving)
  const dataOverviewAvailable = useData((s) => s.overview !== null)
  const analytics = useData((s) => s.overview?.analytics)
  const agentCount = useData((s) => s.overview?.agents.length ?? 0)
  const modelCount = useData((s) => s.overview?.models.length ?? 0)
  const overviewDays = useData((s) => s.overviewDays)
  const dataError = useData((s) => s.error)
  const dataLoading = useData((s) => s.loading)
  const days = useData((s) => s.days)
  const activeAgentCount = useExecution((s) => s.overview?.activeAgentIds.length)
  const activeTaskCount = useExecution((s) => s.overview?.activeTaskCount)
  const executionError = useExecution((s) => s.refreshError)
  const executionLoading = useExecution((s) => s.refreshing)
  const visibleDataError = dataLoading ? null : dataError
  const visibleExecutionError = executionLoading ? null : executionError
  const hasOverview = dataOverviewAvailable && overviewDays === days
  const currentAnalytics = hasOverview ? analytics : undefined
  const hasExecution = activeAgentCount !== undefined
  const [filter, setFilter] = useState('all')
  const [query, setQuery] = useState('')
  const [deleteId, setDeleteId] = useState<string | null>(null)
  const taskSearchRef = useRef<HTMLInputElement>(null)
  const focusAfterDelete = useRef(false)
  const focusTaskSearch = () => requestAnimationFrame(() => taskSearchRef.current?.focus())
  useEffect(() => {
    if (deleteId !== null || !focusAfterDelete.current) return
    focusAfterDelete.current = false
    const frame = requestAnimationFrame(() => taskSearchRef.current?.focus())
    return () => cancelAnimationFrame(frame)
  }, [deleteId])
  const tasksForDerivation = demo ? emptyTasks : tasks
  const series = useMemo(() => activitySeries(demo ? [] : activities, 7), [activities, demo])
  const labels = useMemo(() => series.map((p) => p.label), [series])
  const values = useMemo(() => (demo ? demoUsage : series.map((p) => p.value)), [demo, series])
  const seriesTotal = useMemo(() => series.reduce((sum, point) => sum + point.value, 0), [series])
  const draftCount = useMemo(() => countDraftTasks(tasksForDerivation), [tasksForDerivation])
  const visibleTasks = useMemo(
    () => filterVisibleTasks(tasksForDerivation, filter, query),
    [tasksForDerivation, filter, query],
  )
  const metrics = useMemo(
    () => [
      {
        label: t('在线 AGENT'),
        value: demo ? '3' : hasExecution ? String(activeAgentCount) : '—',
        suffix: demo ? '/ 3' : hasOverview ? `/ ${agentCount}` : '',
        icon: Bot,
        detail: demo
          ? t('示例 · 3 个协作角色')
          : !desktop
            ? t('桌面端专用')
            : executionLoading
              ? t('正在刷新运行状态…')
              : visibleExecutionError
                ? hasExecution
                  ? t('更新失败，显示上次成功状态')
                  : t('运行数据读取失败')
                : hasExecution
                  ? t('真实进程状态')
                  : t('正在读取本地数据…'),
        accent: demo || (hasExecution && activeAgentCount > 0) ? 'green' : 'neutral',
      },
      {
        label: t('执行中任务'),
        value: demo ? '2' : hasExecution ? String(activeTaskCount) : '—',
        suffix: '',
        icon: CircleDot,
        detail: demo
          ? t('示例 · 12 个已完成')
          : !desktop
            ? t('桌面端专用')
            : executionLoading
              ? t('正在刷新运行状态…')
              : visibleExecutionError
                ? hasExecution
                  ? t('更新失败，显示上次成功状态')
                  : t('运行数据读取失败')
                : hasExecution
                  ? t('{0} 个草稿已准备好', [draftCount])
                  : t('正在读取本地数据…'),
        accent: 'purple',
      },
      {
        label: t('TOKEN 消耗'),
        value: demo
          ? demoTokenTotal.toFixed(1)
          : currentAnalytics
            ? String(currentAnalytics.inputTokens + currentAnalytics.outputTokens)
            : '—',
        suffix: demo ? 'k' : '',
        icon: Zap,
        detail: demo
          ? t('示例 · 本周累计')
          : !desktop
            ? t('桌面端专用')
            : dataLoading
              ? hasOverview
                ? t('正在更新本地数据…')
                : t('正在读取本地数据…')
              : visibleDataError
                ? hasOverview
                  ? t('更新失败，显示上次成功数据')
                  : t('数据读取失败')
                : currentAnalytics
                  ? t('近 {0} 天 · {1} 次调用', [days, currentAnalytics.calls])
                  : t('正在读取本地数据…'),
        accent: 'neutral',
      },
      {
        label: t('本地活动'),
        value: demo ? '—' : String(activities.length),
        suffix: demo ? '' : t('条'),
        icon: Activity,
        detail: demo ? t('演示期间真实活动已隐藏。') : t('本地 · 最近 500 条'),
        accent: 'neutral',
      },
    ],
    [
      t,
      demo,
      activeAgentCount,
      activeTaskCount,
      hasExecution,
      visibleExecutionError,
      executionLoading,
      analytics,
      agentCount,
      hasOverview,
      visibleDataError,
      dataLoading,
      days,
      draftCount,
      activities.length,
    ],
  )
  const systemError = demo ? null : workspaceError || visibleDataError || visibleExecutionError
  const { initialLoading: systemLoading, refreshing: systemRefreshing } = dashboardReadState({
    desktop,
    hasOverview: !demo && hasOverview,
    hasExecution: !demo && hasExecution,
    loading: !demo && (dataLoading || executionLoading),
    hasError: !!systemError,
  })
  const systemTone = demo
    ? 'neutral'
    : systemError
      ? 'red'
      : systemLoading || systemRefreshing || !desktop
        ? 'neutral'
        : 'green'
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
            {!demo && (
              <Button variant="primary" onClick={onNewTask}>
                <Plus size={16} />
                {t('创建任务')}
              </Button>
            )}
          </>
        }
      />
      {!demo && <DataStatus />}
      <section className="welcome-panel">
        <div className="welcome-grid" aria-hidden="true" />
        <div className="welcome-copy">
          <div className="welcome-kicker">
            <span className="status-dot" /> {t('YOUR LOCAL COMMAND CENTER')}
          </div>
          <h2>
            {t('把想法，变成下一步')}
            <span>。</span>
          </h2>
          <p>{t('集中管理模型、Agent、任务与记忆，真实状态与演示内容清楚区分。')}</p>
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
              <span className="metric-icon">
                <metric.icon size={15} />
              </span>
              {demo && <small>{index === 3 ? t('已隐藏') : t('示例')}</small>}
            </div>
            <div className="metric-value">
              {metric.value}
              <span>{metric.suffix}</span>
            </div>
            <div className="metric-detail">
              <span className={`tiny-dot ${metric.accent}`} />
              <span className="metric-detail-text" title={metric.detail}>
                {metric.detail}
              </span>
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
              {demo ? demoTokenTotal.toFixed(1) : seriesTotal}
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
            title={demo ? t('演示状态') : t('系统概况')}
            subtitle={demo ? t('独立样例，不代表真实系统状态。') : t('从你的设备，实时读取')}
            action={<Cpu size={17} className="muted" />}
          />
          {demo ? (
            <div className="system-health">
              <div className={`health-icon health-icon-${systemTone}`}>
                <CircleDot size={18} />
              </div>
              <div>
                <strong>{t('独立示例预览')}</strong>
                <span>{t('演示期间真实系统诊断信息已隐藏。')}</span>
              </div>
              <Badge tone="neutral" dot>
                {t('演示视图')}
              </Badge>
            </div>
          ) : (
            <>
              <div className="system-health">
                <div className={`health-icon health-icon-${systemTone}`}>
                  {systemError ? (
                    <AlertTriangle size={18} />
                  ) : systemLoading || systemRefreshing ? (
                    <CircleDot size={18} />
                  ) : (
                    <Check size={20} />
                  )}
                </div>
                <div>
                  <strong>
                    {workspaceError
                      ? saving
                        ? t('正在重试保存…')
                        : t('存储异常')
                      : systemError
                        ? t('数据读取失败')
                        : systemRefreshing
                          ? t('正在更新本地数据…')
                          : systemLoading
                            ? t('正在读取本地数据…')
                            : !desktop
                              ? t('预览模式')
                              : t('工作区已就绪')}
                  </strong>
                  <span>
                    {workspaceError
                      ? t('上次保存未完成，请查看顶部提示。')
                      : systemError
                        ? t('请查看数据状态提示。')
                        : systemRefreshing
                          ? t('当前显示已读取数据，后台更新中。')
                          : systemLoading
                            ? t('读取完成后会显示真实运行数据。')
                            : !desktop
                              ? t('浏览器预览不读取桌面运行数据。')
                              : t('本地状态已载入')}
                  </span>
                </div>
                <Badge tone={systemTone} dot>
                  {systemTone === 'red'
                    ? t('Attention required')
                    : systemRefreshing
                      ? t('更新中')
                      : systemLoading
                        ? t('载入中')
                        : !desktop
                          ? t('预览模式')
                          : t('Ready')}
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
                  {hasOverview
                    ? `${modelCount} ${t('个本地配置')}`
                    : visibleDataError
                      ? t('数据读取失败')
                      : desktop
                        ? '—'
                        : t('桌面端专用')}
                </Badge>
              </div>
              <div className="system-foot">
                <FolderOpen size={14} />
                <span>{t('所有草稿留在当前设备')}</span>
                <button aria-label={t('查看数据设置')} onClick={() => navigate('settings')}>
                  <ChevronRight size={15} />
                </button>
              </div>
            </>
          )}
        </section>
      </div>
      <div className="dashboard-bottom">
        <section className="panel tasks-panel">
          <SectionHeading
            title={demo ? t('最近任务 · 示例') : t('任务工作台')}
            subtitle={demo ? t('展示未来的任务执行体验') : t('给下一次执行，一个清晰的起点')}
            action={!demo && <TextLink onClick={onNewTask}>{t('新建草稿')}</TextLink>}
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
                    type="button"
                    className={filter === key ? 'selected' : ''}
                    aria-pressed={filter === key}
                    onClick={() => setFilter(key)}
                  >
                    {label}
                    {key === 'all' && <span>{tasks.length}</span>}
                  </button>
                ))}
              </div>
              <div className="small-search">
                <Search size={14} />
                <input
                  ref={taskSearchRef}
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
          ) : visibleTasks.length ? (
            <div className="task-table">
              {visibleTasks.slice(0, MAX_VISIBLE_TASKS).map((task) => (
                <div className="task-row real-task" key={task.id}>
                  <div className="task-name">
                    <span className="task-icon">
                      <FileText size={16} />
                    </span>
                    <span>
                      <strong>{task.title}</strong>
                      <small>
                        {task.target === 'unassigned' ? t('未分配') : task.target} ·{' '}
                        {t(
                          task.priority === 'high' ? '高' : task.priority === 'low' ? '低' : '普通',
                        )}{' '}
                        · {formatTime(task.createdAt)}
                      </small>
                    </span>
                  </div>
                  <Badge tone={task.status === 'draft' ? 'purple' : 'neutral'}>
                    {task.status === 'draft' ? t('草稿') : t('已归档')}
                  </Badge>
                  <div className="row-actions">
                    <IconButton
                      label={t('编辑 {0}', [task.title])}
                      disabled={saving}
                      onClick={() => onEditTask(task)}
                    >
                      <Pencil size={15} />
                    </IconButton>
                    <IconButton
                      label={
                        task.status === 'draft'
                          ? t('归档 {0}', [task.title])
                          : t('恢复 {0}', [task.title])
                      }
                      disabled={saving}
                      onClick={async () => {
                        if ((await archiveTask(task.id)) && filter !== 'all') focusTaskSearch()
                      }}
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
              {visibleTasks.length > MAX_VISIBLE_TASKS && (
                <p className="table-caption">{t('显示前 20 条，请使用搜索缩小范围。')}</p>
              )}
            </div>
          ) : (
            <EmptyState
              compact
              icon={Layers3}
              title={tasks.length ? t('没有匹配的任务') : t('下一件有意思的事，从这里开始')}
              description={
                tasks.length
                  ? t('试试其他关键词或筛选条件。')
                  : t('创建一个任务草稿，记录目标与上下文。')
              }
              action={
                !tasks.length && (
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
            title={demo ? t('真实活动') : t('最近活动')}
            action={<Badge>{demo ? t('已隐藏') : `${activities.length} ${t('条')}`}</Badge>}
          />
          {demo ? (
            <div className="activity-empty">
              <span className="timeline-dot" />
              <div>
                <strong>{t('真实活动已隐藏')}</strong>
                <p>{t('演示期间真实活动已隐藏。')}</p>
                <small>{t('退出演示视图后可查看当前工作区记录。')}</small>
              </div>
            </div>
          ) : activities.length ? (
            <div className="activity-timeline">
              {activities.slice(0, 4).map((item) => (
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
              if (deleteId && (await deleteTask(deleteId))) {
                focusAfterDelete.current = true
                setDeleteId(null)
              }
            }}
          >
            {t('确认删除')}
          </Button>
        </div>
      </Modal>
    </motion.div>
  )
}
