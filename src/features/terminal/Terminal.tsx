import { useEffect, useState } from 'react'
import { Plus, Square, TerminalSquare, RotateCcw } from 'lucide-react'
import { useI18n } from '../../i18n'
import { useExecution } from '../../stores/executionStore'
import { useWorkspace } from '../../stores/workspaceStore'
import { useData, errorMessage } from '../../stores/dataStore'
import { Badge, Button, EmptyState, Modal, PageHeader } from '../../components/ui'
import type { RunKind, RunRecord, StartRun } from '../../domain/execution'
import { executionService } from '../../services/executionService'
import { watchRuntime } from '../../services/runtimeService'
import { useHistory } from '../../hooks/useHistory'
import { HistoryPager } from '../../components/HistoryPager'
import { TerminalView } from './TerminalView'
import { TaskHistory } from './TaskHistory'
const historyEvents = ['changed', 'recordError', 'restored'] as const
export default function Terminal() {
  const t = useI18n()
  const executionRuns = useExecution((s) => s.overview?.runs)
  const codexAvailable = useExecution((s) => s.overview?.capabilities.codex)
  const geminiAvailable = useExecution((s) => s.overview?.capabilities.gemini)
  const executionError = useExecution((s) => s.error)
  const refreshError = useExecution((s) => s.refreshError)
  const loading = useExecution((s) => s.loading)
  const selectedId = useExecution((s) => s.selected)
  const selectExecution = useExecution((s) => s.select)
  const startExecution = useExecution((s) => s.start)
  const cancelExecution = useExecution((s) => s.cancel)
  const tasks = useWorkspace((s) => s.snapshot.tasks)
  const runtime = useWorkspace((s) => s.runtime)
  const demo = useWorkspace((s) => s.demo)
  const agents = useData((s) => s.overview?.agents)
  const [open, setOpen] = useState(false)
  const [cwd, setCwd] = useState('')
  const [kind, setKind] = useState<RunKind>('shell')
  const [prompt, setPrompt] = useState('')
  const [taskId, setTaskId] = useState('')
  const [agentId, setAgentId] = useState('')
  const [last, setLast] = useState<StartRun | null>(null)
  const [closed, setClosed] = useState<string[]>([])
  const [opened, setOpened] = useState<RunRecord | null>(null)
  const [selectedError, setSelectedError] = useState('')
  const history = useHistory(executionService.history, historyEvents, !demo)
  useEffect(() => {
    setSelectedError('')
    if (!selectedId || demo) return
    return watchRuntime({
      kinds: historyEvents,
      id: selectedId,
      read: () => executionService.record(selectedId),
      onData: (record) => {
        setOpened(record)
        setSelectedError('')
      },
      onError: (cause) => {
        setOpened(null)
        setSelectedError(errorMessage(cause))
      },
    })
  }, [selectedId, demo])
  const recent = demo ? [] : (executionRuns ?? [])
  const visibleOpened = demo ? null : opened
  const visibleExecutionError = demo ? '' : executionError || refreshError || selectedError
  const runs =
    visibleOpened?.id === selectedId && !recent.some((r) => r.id === visibleOpened.id)
      ? [...recent, visibleOpened]
      : recent
  const active = selectedError
    ? undefined
    : (runs.find((r) => r.id === selectedId && !closed.includes(r.id)) ??
      runs.find((r) => !closed.includes(r.id)))
  function select(id: string, record?: RunRecord) {
    setSelectedError('')
    if (record) setOpened(record)
    setClosed((ids) => ids.filter((value) => value !== id))
    selectExecution(id)
  }
  async function start(input?: StartRun) {
    const request = input ?? {
      title:
        tasks.find((r) => r.id === taskId)?.title ??
        (kind === 'shell' ? 'PowerShell' : `${kind} · ${prompt.slice(0, 50)}`),
      kind,
      cwd,
      prompt,
      taskId: taskId || null,
      agentId: agentId || null,
      timeoutSeconds: 900,
    }
    if (await startExecution(request)) {
      setLast(request)
      setOpen(false)
    }
  }
  return (
    <div>
      <PageHeader
        eyebrow="YOUR TOOLS, ONE WORKSPACE"
        title={t('Terminal')}
        description={t('真实进程、实时输出和可追溯的执行记录。')}
        actions={
          <Button
            variant="primary"
            onClick={() => setOpen(true)}
            disabled={demo || runtime?.mode !== 'desktop'}
          >
            <Plus size={16} />
            {t('新建终端任务')}
          </Button>
        }
      />
      <p className="runtime-hint">
        {t(
          'PowerShell 按本机权限执行；Codex/Gemini 默认只读。关闭应用将停止进程，重启后保留历史。',
        )}
      </p>
      {demo && <div className="inline-note">{t('演示视图中已隐藏真实执行记录。')}</div>}
      {visibleExecutionError && (
        <p role="alert" className="form-error">
          {t(visibleExecutionError)}
        </p>
      )}
      <section className="terminal-window">
        <div className="terminal-tabs" role="tablist" aria-label={t('终端会话')}>
          {runs
            .filter(
              (r) => !closed.includes(r.id) && (r.status === 'running' || r.id === active?.id),
            )
            .map((r) => (
              <button
                key={r.id}
                role="tab"
                aria-selected={r.id === active?.id}
                className={`terminal-tab ${r.id === active?.id ? 'selected' : ''}`}
                onClick={() => select(r.id)}
              >
                <TerminalSquare size={14} />
                {r.title}
                <Badge tone={r.status === 'running' ? 'green' : 'neutral'}>{t(r.status)}</Badge>
              </button>
            ))}
        </div>
        {active ? (
          <>
            <div className="runtime-toolbar">
              <span>{active.cwd}</span>
              <span>PID {active.pid ?? '—'}</span>
              <Badge>{t(active.status)}</Badge>
              {active.status === 'running' && (
                <Button variant="danger" onClick={() => void cancelExecution(active.id)}>
                  <Square size={14} />
                  {t('停止进程')}
                </Button>
              )}
              {active.status !== 'running' && last && (
                <Button onClick={() => void start(last)} disabled={loading}>
                  <RotateCcw size={14} />
                  {t('重新执行上次输入')}
                </Button>
              )}
              {active.status !== 'running' && (
                <Button onClick={() => setClosed((ids) => [...ids, active.id])}>
                  {t('关闭标签')}
                </Button>
              )}
            </div>
            <TerminalView
              id={active.id}
              interactive={active.status === 'running' && active.kind === 'shell'}
            />
            {active.error && <p className="form-error">{t(active.error)}</p>}
          </>
        ) : (
          <EmptyState
            icon={TerminalSquare}
            title={runs.length ? t('终端标签已关闭') : t('尚无执行记录')}
            description={
              runs.length
                ? t('从下方执行历史重新打开输出，或新建终端任务。')
                : t('选择本机工作目录，打开 PowerShell 或提交 CLI 任务。')
            }
          />
        )}
      </section>
      <section className="panel runtime-history">
        <h2>{t('执行历史')}</h2>
        {history.items.length ? (
          <div className="runtime-table">
            <table>
              <thead>
                <tr>
                  <th>{t('任务')}</th>
                  <th>{t('类型')}</th>
                  <th>{t('状态')}</th>
                  <th>{t('耗时')}</th>
                  <th>{t('退出码')}</th>
                </tr>
              </thead>
              <tbody>
                {history.items.map((r) => (
                  <tr key={r.id}>
                    <td>
                      <button className="text-link" onClick={() => select(r.id, r)}>
                        {r.title}
                      </button>
                    </td>
                    <td>{r.kind}</td>
                    <td>{t(r.status)}</td>
                    <td>{r.durationMs === null ? '—' : `${(r.durationMs / 1000).toFixed(1)} s`}</td>
                    <td>{r.exitCode ?? '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          !history.loading && !history.error && <p>{t('尚无执行记录')}</p>
        )}
        <HistoryPager history={history} />
      </section>
      <TaskHistory />
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title={t('新建终端任务')}
        subtitle={t('执行内容和目录由你指定，输出保存在本机。不要输入密钥。')}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault()
            void start()
          }}
        >
          <div className="modal-body form-grid">
            <label>
              {t('执行方式')}
              <select
                value={kind}
                onChange={(e) => {
                  setKind(e.target.value as RunKind)
                  setAgentId('')
                }}
              >
                <option value="shell">PowerShell</option>
                <option value="command">{t('PowerShell 命令')}</option>
                <option value="codex">Codex CLI {codexAvailable ? '' : t('未安装')}</option>
                <option value="gemini">Gemini CLI {geminiAvailable ? '' : t('未安装')}</option>
              </select>
            </label>
            <label>
              {t('工作目录')}
              <input
                required
                value={cwd}
                onChange={(e) => setCwd(e.target.value)}
                placeholder="D:\\myProject\\NEXUS"
              />
            </label>
            <label>
              {t('关联任务草稿')}
              <select
                value={taskId}
                onChange={(e) => {
                  setTaskId(e.target.value)
                  const task = tasks.find((item) => item.id === e.target.value)
                  if (task) setPrompt(`${task.title}\n${task.description}`)
                }}
              >
                <option value="">{t('不关联')}</option>
                {tasks
                  .filter((r) => r.status === 'draft')
                  .map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.title}
                    </option>
                  ))}
              </select>
            </label>
            <label>
              {t('分配 Agent')}
              <select value={agentId} onChange={(e) => setAgentId(e.target.value)}>
                <option value="">{t('不关联')}</option>
                {agents
                  ?.filter((a) => a.agentType === kind && a.status !== 'disabled')
                  .map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}
                    </option>
                  ))}
              </select>
            </label>
            {kind !== 'shell' && (
              <label className="form-full">
                {t('命令或任务描述')}
                <textarea
                  required
                  maxLength={8000}
                  rows={5}
                  value={prompt}
                  onChange={(e) => setPrompt(e.target.value)}
                />
              </label>
            )}
            {visibleExecutionError && (
              <p role="alert" className="form-error">
                {t(visibleExecutionError)}
              </p>
            )}
          </div>
          <div className="modal-footer">
            <Button type="button" onClick={() => setOpen(false)}>
              {t('取消')}
            </Button>
            <Button variant="primary" disabled={loading}>
              {loading ? t('启动中…') : t('开始执行')}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  )
}
