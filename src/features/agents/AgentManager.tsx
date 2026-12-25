import { useI18n } from '../../i18n'
import { useState } from 'react'
import { Bot, Plus } from 'lucide-react'
import type { Agent, AgentInput } from '../../domain/data'
import { dataService } from '../../services/dataService'
import { desktop } from '../../services/platform'
import { useData } from '../../stores/dataStore'
import { useExecution } from '../../stores/executionStore'
import { Badge, Button, EmptyState, Modal, SectionHeading } from '../../components/ui'
import { DataStatus } from '../../components/DataStatus'

const blank: AgentInput = {
  name: '',
  description: '',
  agentType: 'codex',
  modelId: null,
  status: 'offline',
}
export function AgentManager({ query }: { query: string }) {
  const t = useI18n()

  const configuredAgents = useData((s) => s.overview?.agents)
  const models = useData((s) => s.overview?.models)
  const busy = useData((s) => s.busy)
  const mutate = useData((s) => s.mutate)
  const mutationError = useData((s) => s.mutationError)
  const clearMutationError = useData((s) => s.clearMutationError)
  const activeAgentIds = useExecution((s) => s.overview?.activeAgentIds)
  const [form, setForm] = useState<AgentInput | null>(null)
  const [removing, setRemoving] = useState<Agent | null>(null)
  function addAgent() {
    clearMutationError()
    setForm({ ...blank })
  }
  function removeAgent(agent: Agent) {
    clearMutationError()
    setRemoving(agent)
  }
  const agents =
    configuredAgents?.filter((a) =>
      `${a.name} ${a.description}`.toLowerCase().includes(query.toLowerCase()),
    ) ?? []
  return (
    <section>
      <SectionHeading
        title={t('本地 Agent 配置')}
        subtitle={t('配置持久保存；运行状态来自当前执行记录')}
        action={
          <Button disabled={!desktop} onClick={addAgent}>
            <Plus size={15} />
            {t('添加 Agent 配置')}
          </Button>
        }
      />
      <DataStatus />
      {agents.length ? (
        <div className="agent-grid">
          {agents.map((agent) => (
            <section className="agent-card panel" key={agent.id}>
              <div className="agent-card-top">
                <span className="agent-avatar purple">
                  <Bot size={23} />
                </span>
                <Badge>
                  {activeAgentIds?.includes(agent.id)
                    ? t('running')
                    : agent.status === 'disabled'
                      ? t('已禁用')
                      : t('离线')}
                </Badge>
              </div>
              <h2>
                {agent.name}
                <small>{agent.agentType}</small>
              </h2>
              <p>{agent.description || t('暂无描述')}</p>
              <div className="chip-row">
                <span className="chip">
                  {models?.find((m) => m.id === agent.modelId)?.name ?? t('未关联模型')}
                </span>
              </div>
              <div className="record-actions">
                <Button
                  onClick={() => {
                    clearMutationError()
                    const { id, version, name, description, agentType, modelId, status } = agent
                    setForm({ id, version, name, description, agentType, modelId, status })
                  }}
                >
                  {t('编辑')} {agent.name}
                </Button>
                <Button variant="ghost" disabled={busy} onClick={() => removeAgent(agent)}>
                  {t('删除')} {agent.name}
                </Button>
              </div>
            </section>
          ))}
        </div>
      ) : (
        <section className="panel">
          <EmptyState
            compact
            icon={Bot}
            title={query ? t('没有匹配的本地 Agent') : t('还没有 Agent 配置')}
            description={t('保存角色、计划使用的 CLI 和关联模型，为后续执行做准备。')}
          />
        </section>
      )}
      <Modal
        open={!!form}
        onClose={() => {
          if (!busy) setForm(null)
        }}
        title={form?.id ? t('编辑 Agent 配置') : t('添加 Agent 配置')}
      >
        {form && (
          <form
            className="form-stack"
            onSubmit={async (e) => {
              e.preventDefault()
              if (await mutate(() => dataService.saveAgent(form), t('Agent 配置已保存到 SQLite')))
                setForm(null)
            }}
          >
            <label>
              {t('Agent 名称')}
              <input
                required
                maxLength={80}
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
              />
            </label>
            <label>
              {t('角色描述')}
              <textarea
                maxLength={2000}
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
              />
            </label>
            <label>
              {t('Agent 类型')}
              <select
                value={form.agentType}
                onChange={(e) =>
                  setForm({ ...form, agentType: e.target.value as AgentInput['agentType'] })
                }
              >
                <option value="codex">Codex CLI</option>
                <option value="gemini">Gemini CLI</option>
                <option value="custom">{t('自定义')}</option>
              </select>
            </label>
            <label>
              {t('关联模型')}
              <select
                value={form.modelId ?? ''}
                onChange={(e) => setForm({ ...form, modelId: e.target.value || null })}
              >
                <option value="">{t('暂不关联')}</option>
                {models?.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              {t('配置状态')}
              <select
                value={form.status}
                onChange={(e) =>
                  setForm({ ...form, status: e.target.value as AgentInput['status'] })
                }
              >
                <option value="offline">{t('启用配置 · 离线')}</option>
                <option value="disabled">{t('禁用配置')}</option>
              </select>
            </label>
            {mutationError && (
              <p role="alert" className="error-banner">
                {t(mutationError)}
              </p>
            )}
            <div className="modal-footer">
              <Button type="button" disabled={busy} onClick={() => setForm(null)}>
                {t('取消')}
              </Button>
              <Button variant="primary" type="submit" disabled={busy}>
                {busy ? t('保存中…') : t('保存 Agent')}
              </Button>
            </div>
          </form>
        )}
      </Modal>
      <Modal
        open={!!removing}
        onClose={() => setRemoving(null)}
        title={t('删除 Agent 配置')}
        subtitle={t('确认删除「{0}」？请先解除关联任务和会话。', [removing?.name ?? ''])}
      >
        {mutationError && (
          <div className="modal-body">
            <p role="alert" className="error-banner">
              {t(mutationError)}
            </p>
          </div>
        )}
        <div className="modal-footer">
          <Button onClick={() => setRemoving(null)}>{t('取消')}</Button>
          <Button
            variant="danger"
            disabled={busy}
            onClick={async () => {
              if (
                removing &&
                (await mutate(
                  () => dataService.deleteAgent(removing.id, removing.version),
                  t('Agent 配置已删除'),
                ))
              )
                setRemoving(null)
            }}
          >
            {t('确认删除 Agent')}
          </Button>
        </div>
      </Modal>
    </section>
  )
}
