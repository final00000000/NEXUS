import { useI18n } from '../../i18n'
import { useEffect, useState } from 'react'
import type { TaskLog } from '../../domain/data'
import { dataService } from '../../services/dataService'
import { watchRuntime } from '../../services/runtimeService'
import { desktop } from '../../services/platform'
import { errorMessage } from '../../stores/dataStore'
import { useWorkspace } from '../../stores/workspaceStore'
import { Badge, SectionHeading, formatTime } from '../../components/ui'

export function TaskHistory() {
  const t = useI18n()

  const tasks = useWorkspace((s) => s.snapshot.tasks)
  const demo = useWorkspace((s) => s.demo)
  const [taskId, setTaskId] = useState('')
  const [logs, setLogs] = useState<TaskLog[]>([])
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  useEffect(() => {
    setLogs([])
    setError('')
    setLoading(false)
    if (demo || !taskId || !desktop) return
    setLoading(true)
    return watchRuntime({
      kinds: ['changed', 'recordError', 'restored'],
      read: () => dataService.taskLogs(taskId),
      onData: (data) => {
        setLogs(data)
        setError('')
        setLoading(false)
      },
      onError: (e) => {
        setError(errorMessage(e))
        setLoading(false)
      },
    })
  }, [demo, taskId])
  if (demo) {
    return (
      <section className="panel section-space">
        <SectionHeading
          title={t('本地任务日志')}
          subtitle={t('读取实际 task_logs 记录 · 最近 500 条')}
        />
        <p className="inline-note">{t('演示视图中已隐藏真实执行记录。')}</p>
      </section>
    )
  }
  return (
    <section className="panel section-space">
      <SectionHeading
        title={t('本地任务日志')}
        subtitle={t('读取实际 task_logs 记录 · 最近 500 条')}
      />
      <label className="history-picker">
        {t('选择任务')}
        <select
          aria-label={t('选择任务')}
          disabled={!desktop}
          value={taskId}
          onChange={(e) => setTaskId(e.target.value)}
        >
          <option value="">{t('选择一个任务草稿')}</option>
          {tasks.map((t) => (
            <option key={t.id} value={t.id}>
              {t.title}
            </option>
          ))}
        </select>
      </label>
      {error && (
        <p role="alert" className="error-banner">
          {t(error)}
        </p>
      )}
      {loading ? (
        <p role="status">{t('正在读取日志…')}</p>
      ) : logs.length ? (
        <div className="data-records">
          {logs.map((log) => (
            <div className="message-record" key={log.id}>
              <Badge>{log.logLevel}</Badge>
              <small>{formatTime(log.createdAt)}</small>
              <p>{log.content}</p>
            </div>
          ))}
        </div>
      ) : (
        <p className="field-hint">{t('暂无任务生命周期日志。详细输出请在上方执行历史中查看。')}</p>
      )}
    </section>
  )
}
