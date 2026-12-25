import { useCallback, useEffect, useState } from 'react'
import { Background, ReactFlow } from '@xyflow/react'
import '@xyflow/react/dist/style.css'
import { Play, Plus, Trash2 } from 'lucide-react'
import type { Plan, PlanInput, PlanOverview, PlanRun, PlanStep, StepSpec } from '../../domain/plans'
import { useI18n } from '../../i18n'
import { planService } from '../../services/planService'
import { modelService, modelError } from '../../services/modelService'
import { memoryService } from '../../services/memoryService'
import { watchRuntime } from '../../services/runtimeService'
import { desktop } from '../../services/platform'
import { useWorkspace } from '../../stores/workspaceStore'
import { useData } from '../../stores/dataStore'
import { Badge, Button, Modal, SectionHeading } from '../../components/ui'
import { HistoryPager } from '../../components/HistoryPager'
import { useHistory } from '../../hooks/useHistory'
import type { HistoryCursor } from '../../domain/history'

const historyEvents = ['plan', 'plansChanged', 'restored'] as const

function newStep(index: number): StepSpec {
  return {
    id: crypto.randomUUID(),
    title: `步骤 ${index}`,
    kind: 'agent',
    agentId: null,
    modelId: null,
    prompt: '',
    cwd: '',
    dependsOn: [],
    tool: 'text',
  }
}
export function PlanPanel({
  kind = 'collaboration',
  initial,
}: {
  kind?: 'collaboration' | 'workflow'
  initial?: PlanInput
}) {
  const t = useI18n()
  const demo = useWorkspace((s) => s.demo)
  const readHistory = useCallback(
    (cursor: HistoryCursor | null) => planService.history(kind, cursor),
    [kind],
  )
  const history = useHistory(readHistory, historyEvents, !demo)
  const notify = useWorkspace((s) => s.notify)
  const theme = useWorkspace((s) => s.snapshot.preferences.theme)
  const models = useData((s) => s.overview?.models)
  const agents = useData((s) => s.overview?.agents)
  const [overview, setOverview] = useState<PlanOverview>({ plans: [], runs: [] })
  const [form, setForm] = useState<PlanInput | null>(null)
  const [selected, setSelected] = useState<Plan | null>(null)
  const [run, setRun] = useState<PlanRun | null>(null)
  const [steps, setSteps] = useState<PlanStep[]>([])
  const [removing, setRemoving] = useState<Plan | null>(null)
  const [error, setError] = useState('')
  const [readError, setReadError] = useState('')
  const [stepError, setStepError] = useState('')
  const [busy, setBusy] = useState(false)
  const [plannerModel, setPlannerModel] = useState('')
  const [objective, setObjective] = useState('')
  const runId = run?.id
  useEffect(() => {
    setSteps([])
    setStepError('')
    if (!runId) return
    return watchRuntime({
      kinds: ['plan', 'restored'],
      id: runId,
      read: () => planService.steps(runId),
      onData: (value) => {
        setSteps(value)
        setStepError('')
      },
      onError: (e) => setStepError(modelError(e)),
    })
  }, [runId])
  const refresh = useCallback(async () => {
    if (desktop) setOverview(await planService.overview())
  }, [])
  useEffect(() => {
    return watchRuntime({
      kinds: ['plan', 'plansChanged', 'restored'],
      read: () => planService.overview(),
      onData: (next) => {
        setOverview(next)
        setReadError('')
      },
      onError: (e) => setReadError(modelError(e)),
    })
  }, [])
  const action = async (fn: () => Promise<unknown>) => {
    setBusy(true)
    setError('')
    try {
      await fn()
      await refresh()
    } catch (e) {
      setError(modelError(e))
    } finally {
      setBusy(false)
    }
  }
  const plans = overview.plans.filter((p) => p.kind === kind)
  const graph = plans.find((p) => p.id === selected?.id) ?? plans[0]
  function update(index: number, patch: Partial<StepSpec>) {
    setForm((f) =>
      f ? { ...f, nodes: f.nodes.map((n, i) => (i === index ? { ...n, ...patch } : n)) } : f,
    )
  }
  async function suggest() {
    if (!form) return
    await action(async () => {
      const result = await modelService.call(
        plannerModel,
        'generate',
        `将目标拆解为最多 8 个步骤。只返回 JSON 数组，每项含 title、prompt、dependsOn（依赖步骤从 0 开始的整数索引）。不要执行任务。目标：${objective}`,
      )
      const text = result.text
        .trim()
        .replace(/^```(?:json)?\s*/, '')
        .replace(/\s*```$/, '')
      const value: unknown = JSON.parse(text)
      if (!Array.isArray(value) || !value.length || value.length > 8)
        throw new Error('PLAN_SUGGESTION')
      const nodes = value.map((item: unknown, i) => {
        if (
          !item ||
          typeof item !== 'object' ||
          !('title' in item) ||
          typeof item.title !== 'string' ||
          !('prompt' in item) ||
          typeof item.prompt !== 'string'
        )
          throw new Error('PLAN_SUGGESTION')
        return {
          ...newStep(i + 1),
          title: item.title.slice(0, 120),
          prompt: item.prompt.slice(0, 8000),
        }
      })
      value.forEach((item: { dependsOn?: unknown }, i) => {
        if (
          !Array.isArray(item.dependsOn) ||
          item.dependsOn.some(
            (n: unknown) => !Number.isInteger(n) || Number(n) < 0 || Number(n) >= i,
          )
        )
          throw new Error('PLAN_SUGGESTION')
        nodes[i].dependsOn = item.dependsOn.map((n: number) => nodes[n].id)
      })
      setForm({ ...form, nodes })
    })
  }
  return (
    <section className="plan-panel">
      <SectionHeading
        title={kind === 'workflow' ? t('可执行工作流') : t('协作计划')}
        subtitle={t('按依赖顺序调度，真实结果传递给下游；失败阻断依赖步骤。')}
        action={
          <Button
            disabled={!desktop || demo}
            onClick={() => {
              setError('')
              setForm(initial ? structuredClone(initial) : { name: '', kind, nodes: [newStep(1)] })
            }}
          >
            <Plus size={15} />
            {kind === 'workflow' && initial ? t('从画布配置执行计划') : t('新建执行计划')}
          </Button>
        }
      />
      {(error || readError || stepError) && (
        <p role="alert" className="error-banner">
          {t(error || readError || stepError)}
        </p>
      )}
      {plans.length ? (
        <div className="plan-layout">
          <div className="plan-list">
            {plans.map((p) => (
              <div className="data-record" key={p.id}>
                <button className="text-link" onClick={() => setSelected(p)}>
                  {p.name}
                </button>
                <div className="record-actions">
                  <Button
                    disabled={busy || demo}
                    onClick={() => void action(() => planService.start(p.id, p.version))}
                  >
                    <Play size={13} />
                    {t('执行计划')}
                  </Button>
                  <Button onClick={() => setForm(structuredClone(p))}>{t('编辑')}</Button>
                  <Button variant="ghost" onClick={() => setRemoving(p)}>
                    {t('删除')}
                  </Button>
                </div>
              </div>
            ))}
          </div>
          <div className="plan-graph">
            {graph && (
              <ReactFlow
                key={`${graph.id}-${graph.version}`}
                nodes={graph.nodes.map((n, i) => ({
                  id: n.id,
                  position: { x: (i % 3) * 220, y: Math.floor(i / 3) * 120 },
                  data: { label: n.title },
                  draggable: false,
                }))}
                edges={graph.nodes.flatMap((n) =>
                  n.dependsOn.map((id) => ({ id: `${id}-${n.id}`, source: id, target: n.id })),
                )}
                fitView
                nodesConnectable={false}
                colorMode={theme}
              >
                <Background />
              </ReactFlow>
            )}
          </div>
        </div>
      ) : (
        <p className="runtime-hint">{t('还没有执行计划。先拆解步骤，再分配 Agent 或模型。')}</p>
      )}
      {overview.runs
        .filter((r) => r.kind === kind && r.status === 'running')
        .map((r) => (
          <div className="record-actions" key={r.id}>
            <span>
              {r.name} · {t('running')}
            </span>
            <Button
              disabled={busy}
              variant="danger"
              onClick={() => void action(planService.cancel)}
            >
              {t('取消执行')}
            </Button>
          </div>
        ))}
      <div className="runtime-table">
        <table>
          <thead>
            <tr>
              <th>{t('执行历史')}</th>
              <th>{t('状态')}</th>
              <th>{t('操作')}</th>
            </tr>
          </thead>
          <tbody>
            {history.items.map((r) => (
              <tr key={r.id}>
                <td>{r.name}</td>
                <td>{t(r.status)}</td>
                <td>
                  <Button
                    onClick={() =>
                      void action(async () => {
                        setSteps(await planService.steps(r.id))
                        setRun(r)
                      })
                    }
                  >
                    {t('查看结果')}
                  </Button>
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
      <Modal
        open={!!form}
        onClose={() => {
          if (!busy) setForm(null)
        }}
        title={t('编辑执行计划')}
        wide
      >
        {form && (
          <form
            onSubmit={(e) => {
              e.preventDefault()
              void action(async () => {
                await planService.save(form)
                setForm(null)
              })
            }}
          >
            <fieldset className="modal-body form-stack plan-form-fields" disabled={busy}>
              <label>
                {t('计划名称')}
                <input
                  required
                  maxLength={120}
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                />
              </label>
              <details>
                <summary>{t('由模型建议拆解（可能计费）')}</summary>
                <label>
                  {t('任务目标')}
                  <textarea
                    value={objective}
                    onChange={(e) => setObjective(e.target.value)}
                    maxLength={4000}
                  />
                </label>
                <select
                  aria-label={t('规划模型')}
                  value={plannerModel}
                  onChange={(e) => setPlannerModel(e.target.value)}
                >
                  <option value="">{t('选择模型')}</option>
                  {models
                    ?.filter((m) => m.enabled)
                    .map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name}
                      </option>
                    ))}
                </select>
                <Button
                  type="button"
                  disabled={busy || !plannerModel || !objective}
                  onClick={() => void suggest()}
                >
                  {t('生成可编辑步骤')}
                </Button>
              </details>
              <p className="runtime-hint">
                {t('模型只建议拆解，不自动分配或执行；保存前请检查每一步。')}
              </p>
              {form.nodes.map((n, i) => (
                <fieldset className="plan-step-editor" key={n.id}>
                  <legend>{t('步骤 {0}', [i + 1])}</legend>
                  <div className="form-grid">
                    <label>
                      {t('步骤名称')}
                      <input
                        required
                        value={n.title}
                        maxLength={120}
                        onChange={(e) => update(i, { title: e.target.value })}
                      />
                    </label>
                    <label>
                      {t('类型')}
                      <select
                        value={n.kind}
                        onChange={(e) => update(i, { kind: e.target.value as StepSpec['kind'] })}
                      >
                        <option value="agent">{t('Agent 节点')}</option>
                        <option value="model">{t('模型节点')}</option>
                        <option value="condition">{t('条件节点')}</option>
                        <option value="tool">{t('工具节点')}</option>
                      </select>
                    </label>
                    {n.kind === 'agent' && (
                      <>
                        <label>
                          {t('分配 Agent')}
                          <select
                            required
                            value={n.agentId ?? ''}
                            onChange={(e) => update(i, { agentId: e.target.value || null })}
                          >
                            <option value="">{t('选择 Agent')}</option>
                            {agents
                              ?.filter((a) => a.status !== 'disabled')
                              .map((a) => (
                                <option key={a.id} value={a.id}>
                                  {a.name}
                                </option>
                              ))}
                          </select>
                        </label>
                        <label>
                          {t('工作目录')}
                          <input
                            value={n.cwd}
                            onChange={(e) => update(i, { cwd: e.target.value })}
                          />
                        </label>
                      </>
                    )}
                    {n.kind === 'model' && (
                      <label>
                        {t('关联模型')}
                        <select
                          required
                          value={n.modelId ?? ''}
                          onChange={(e) => update(i, { modelId: e.target.value || null })}
                        >
                          <option value="">{t('选择模型')}</option>
                          {models
                            ?.filter((m) => m.enabled)
                            .map((m) => (
                              <option key={m.id} value={m.id}>
                                {m.name}
                              </option>
                            ))}
                        </select>
                      </label>
                    )}
                    {n.kind === 'tool' && (
                      <label>
                        {t('工具')}
                        <select
                          value={n.tool}
                          onChange={(e) => update(i, { tool: e.target.value })}
                        >
                          <option value="text">{t('文本处理')}</option>
                          <option value="memory.search">{t('检索长期记忆')}</option>
                          <option value="memory.save">{t('保存长期记忆')}</option>
                        </select>
                      </label>
                    )}
                    <label className="form-full">
                      {n.kind === 'condition' ? t('上游结果包含的文本') : t('步骤输入')}
                      <textarea
                        aria-label={
                          n.kind === 'condition' ? t('上游结果包含的文本') : t('步骤输入')
                        }
                        maxLength={8000}
                        rows={3}
                        value={n.prompt}
                        onChange={(e) => update(i, { prompt: e.target.value })}
                      />
                    </label>
                    <div className="form-full">
                      <span>{t('依赖步骤')}</span>
                      <div className="dependency-options">
                        {form.nodes
                          .filter((d) => d.id !== n.id)
                          .map((d) => (
                            <label key={d.id}>
                              <input
                                type="checkbox"
                                checked={n.dependsOn.includes(d.id)}
                                onChange={(e) =>
                                  update(i, {
                                    dependsOn: e.target.checked
                                      ? [...n.dependsOn, d.id]
                                      : n.dependsOn.filter((id) => id !== d.id),
                                  })
                                }
                              />
                              {d.title}
                            </label>
                          ))}
                      </div>
                    </div>
                  </div>
                  <Button
                    type="button"
                    variant="ghost"
                    disabled={form.nodes.length === 1}
                    onClick={() =>
                      setForm({
                        ...form,
                        nodes: form.nodes
                          .filter((item) => item.id !== n.id)
                          .map((item) => ({
                            ...item,
                            dependsOn: item.dependsOn.filter((id) => id !== n.id),
                          })),
                      })
                    }
                  >
                    <Trash2 size={13} />
                    {t('移除步骤')}
                  </Button>
                </fieldset>
              ))}
              <Button
                type="button"
                disabled={form.nodes.length >= 50}
                onClick={() =>
                  setForm({ ...form, nodes: [...form.nodes, newStep(form.nodes.length + 1)] })
                }
              >
                {t('添加步骤')}
              </Button>
              {error && (
                <p role="alert" className="error-banner">
                  {t(error)}
                </p>
              )}
            </fieldset>
            <div className="modal-footer">
              <Button type="button" onClick={() => setForm(null)} disabled={busy}>
                {t('取消')}
              </Button>
              <Button variant="primary" disabled={busy || demo}>
                {t('保存计划')}
              </Button>
            </div>
          </form>
        )}
      </Modal>
      <Modal open={!!run} onClose={() => setRun(null)} title={t('执行结果')} wide>
        <div className="modal-body">
          {(error || stepError) && (
            <p role="alert" className="error-banner">
              {t(error || stepError)}
            </p>
          )}
          {steps.map((s) => (
            <details key={s.nodeId} open>
              <summary>
                {s.title} <Badge>{t(s.status)}</Badge>
              </summary>
              {s.error && <p className="form-error">{t(modelError(s.error))}</p>}
              <pre className="plan-output">{s.output || '—'}</pre>
              {s.status === 'success' && s.output && (
                <Button
                  disabled={busy || demo}
                  onClick={() =>
                    void action(async () => {
                      if (run) {
                        await memoryService.saveResult(run.id, s.nodeId, s.title)
                        notify(t('记忆已保存'))
                      }
                    })
                  }
                >
                  {t('保存到长期记忆')}
                </Button>
              )}
            </details>
          ))}
        </div>
      </Modal>
      <Modal
        open={!!removing}
        onClose={() => setRemoving(null)}
        title={t('删除执行计划')}
        subtitle={t('执行历史保留，计划删除后无法再次启动。')}
      >
        {error && (
          <p role="alert" className="error-banner">
            {t(error)}
          </p>
        )}
        <div className="modal-footer">
          <Button onClick={() => setRemoving(null)}>{t('取消')}</Button>
          <Button
            variant="danger"
            disabled={busy}
            onClick={() =>
              void action(async () => {
                if (removing) await planService.remove(removing.id, removing.version)
                setRemoving(null)
                setSelected(null)
              })
            }
          >
            {t('确认删除')}
          </Button>
        </div>
      </Modal>
    </section>
  )
}
