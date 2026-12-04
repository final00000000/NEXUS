import { useCallback, useEffect, useState } from 'react'
import type { Schedule, ScheduleInput, ScheduleOverview } from '../../domain/automation'
import type { Plan } from '../../domain/plans'
import { scheduleService } from '../../services/scheduleService'
import { planService } from '../../services/planService'
import { watchRuntime } from '../../services/runtimeService'
import { errorMessage } from '../../stores/dataStore'
import { desktop } from '../../services/platform'
import { useWorkspace } from '../../stores/workspaceStore'
import { useI18n } from '../../i18n'
import { Badge, Button, Modal, SectionHeading, formatTime } from '../../components/ui'
import { HistoryPager } from '../../components/HistoryPager'
import { useHistory } from '../../hooks/useHistory'
const historyEvents = ['schedule', 'plan', 'restored'] as const
export function SchedulePanel() {
  const t = useI18n()
  const demo = useWorkspace((s) => s.demo)
  const history = useHistory(scheduleService.history, historyEvents, !demo)
  const [data, setData] = useState<ScheduleOverview>({ schedules: [], runs: [] })
  const [plans, setPlans] = useState<Plan[]>([])
  const [form, setForm] = useState<ScheduleInput | null>(null)
  const [removing, setRemoving] = useState<Schedule | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [readError, setReadError] = useState('')
  const refresh = useCallback(async () => {
    if (!desktop || demo) return
    const [next, definitions] = await Promise.all([
      scheduleService.overview(),
      planService.overview(),
    ])
    setData(next)
    setPlans(definitions.plans)
  }, [demo])
  useEffect(() => {
    if (demo) return
    return watchRuntime({
      kinds: ['schedule', 'plan', 'plansChanged', 'restored'],
      read: () => Promise.all([scheduleService.overview(), planService.overview()]),
      onData: ([next, definitions]) => {
        setData(next)
        setPlans(definitions.plans)
        setReadError('')
      },
      onError: (e) => setReadError(errorMessage(e)),
    })
  }, [demo])
  const act = async (fn: () => Promise<unknown>) => {
    setBusy(true)
    setError('')
    try {
      await fn()
      await refresh()
    } catch (e) {
      setError(errorMessage(e))
    } finally {
      setBusy(false)
    }
  }
  return (
    <section className="plan-panel schedule-panel">
      <SectionHeading
        title={t('定时自动化')}
        subtitle={t('仅在应用运行时调度；关闭后不在后台执行。')}
        action={
          <Button
            disabled={!desktop || demo}
            onClick={() => {
              setError('')
              setForm({
                name: '',
                planId: '',
                enabled: false,
                intervalSeconds: 3600,
                missedPolicy: 'skip',
              })
            }}
          >
            {t('新建定时任务')}
          </Button>
        }
      />
      <p className="runtime-hint">
        {t('计划修改或数据库恢复后，相关定时项会暂停，请检查后重新启用。')}
      </p>
      {(error || readError || data.error) && (
        <p role="alert" className="error-banner">
          {t(error || readError || data.error || '')}
        </p>
      )}
      {data.schedules.length ? (
        <div className="runtime-table">
          <table>
            <thead>
              <tr>
                <th>{t('任务名称')}</th>
                <th>{t('状态')}</th>
                <th>{t('下次执行')}</th>
                <th>{t('操作')}</th>
              </tr>
            </thead>
            <tbody>
              {data.schedules.map((s) => (
                <tr key={s.id}>
                  <td>
                    {s.name}
                    <small className="record-secondary">
                      {plans.find((p) => p.id === s.planId)?.name ?? t('执行计划')} ·{' '}
                      {t('每 {0} 分钟', [s.intervalSeconds / 60])}
                    </small>
                  </td>
                  <td>
                    <Badge tone={s.enabled ? 'green' : 'neutral'}>
                      {s.enabled ? t('已启用') : t('已暂停')}
                    </Badge>
                  </td>
                  <td>{s.enabled ? formatTime(s.nextRunAt) : '—'}</td>
                  <td>
                    <Button disabled={busy} onClick={() => setForm({ ...s })}>
                      {t('编辑')}
                    </Button>
                    {s.enabled && (
                      <Button
                        disabled={busy}
                        onClick={() =>
                          void act(() => scheduleService.save({ ...s, enabled: false }))
                        }
                      >
                        {t('暂停')}
                      </Button>
                    )}
                    <Button variant="ghost" onClick={() => setRemoving(s)}>
                      {t('删除')}
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="runtime-hint">{t('尚无定时任务，先保存一个执行计划。')}</p>
      )}
      <details className="schedule-history">
        <summary>{t('自动化执行记录')}</summary>
        <div className="runtime-table">
          <table>
            <thead>
              <tr>
                <th>{t('任务名称')}</th>
                <th>{t('计划时间')}</th>
                <th>{t('状态')}</th>
              </tr>
            </thead>
            <tbody>
              {history.items.map((r) => (
                <tr key={r.id}>
                  <td>{r.name}</td>
                  <td>{formatTime(r.scheduledAt)}</td>
                  <td>
                    {t(r.status)}
                    {r.error && <small className="form-error">{t(r.error)}</small>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {!history.loading && !history.error && !history.items.length && (
          <p className="runtime-hint">{t('尚无执行记录')}</p>
        )}
        <HistoryPager history={history} />
      </details>
      <Modal
        open={!!form}
        onClose={() => {
          if (!busy) setForm(null)
        }}
        title={t('编辑定时任务')}
      >
        {form && (
          <form
            onSubmit={(e) => {
              e.preventDefault()
              void act(async () => {
                await scheduleService.save(form)
                setForm(null)
              })
            }}
          >
            <div className="modal-body form-stack">
              <label>
                {t('任务名称')}
                <input
                  required
                  maxLength={120}
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                />
              </label>
              <label>
                {t('关联执行计划')}
                <select
                  required
                  value={form.planId}
                  onChange={(e) => setForm({ ...form, planId: e.target.value })}
                >
                  <option value="">{t('选择执行计划')}</option>
                  {plans.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                {t('间隔（分钟）')}
                <input
                  type="number"
                  min={1}
                  max={44640}
                  step={1}
                  required
                  value={form.intervalSeconds / 60}
                  onChange={(e) =>
                    setForm({ ...form, intervalSeconds: Number(e.target.value) * 60 })
                  }
                />
              </label>
              <label>
                {t('错过执行时')}
                <select
                  value={form.missedPolicy}
                  onChange={(e) =>
                    setForm({ ...form, missedPolicy: e.target.value as 'skip' | 'once' })
                  }
                >
                  <option value="skip">{t('跳过错过的周期')}</option>
                  <option value="once">{t('合并补执行一次')}</option>
                </select>
              </label>
              <p className="runtime-hint">
                {t(
                  '保存后从当前时间重新计时。超过一个完整周期视为错过；运行忙时延后，不并发重复执行。',
                )}
              </p>
              <label className="schedule-consent">
                <input
                  type="checkbox"
                  checked={form.enabled}
                  onChange={(e) => setForm({ ...form, enabled: e.target.checked })}
                />
                {t('启用自动执行（模型或 CLI 可能计费）')}
              </label>
              {error && (
                <p role="alert" className="error-banner">
                  {t(error)}
                </p>
              )}
            </div>
            <div className="modal-footer">
              <Button type="button" disabled={busy} onClick={() => setForm(null)}>
                {t('取消')}
              </Button>
              <Button variant="primary" disabled={busy || demo}>
                {t('保存定时任务')}
              </Button>
            </div>
          </form>
        )}
      </Modal>
      <Modal
        open={!!removing}
        onClose={() => setRemoving(null)}
        title={t('删除定时任务')}
        subtitle={t('删除不会终止已启动的执行；可在执行历史中取消。')}
      >
        <div className="modal-footer">
          <Button onClick={() => setRemoving(null)}>{t('取消')}</Button>
          <Button
            variant="danger"
            disabled={busy}
            onClick={() =>
              void act(async () => {
                if (removing) await scheduleService.remove(removing.id, removing.version)
                setRemoving(null)
              })
            }
          >
            {t('确认删除')}
          </Button>
        </div>
        {error && (
          <p role="alert" className="error-banner">
            {t(error)}
          </p>
        )}
      </Modal>
    </section>
  )
}
