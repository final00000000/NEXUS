import { useState } from 'react'
import { Bot, Plus } from 'lucide-react'
import type { Agent, AgentInput } from '../../domain/data'
import { dataService } from '../../services/dataService'
import { desktop } from '../../services/platform'
import { useData } from '../../stores/dataStore'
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
  const { overview, busy, mutate, error } = useData()
  const [form, setForm] = useState<AgentInput | null>(null)
  const [removing, setRemoving] = useState<Agent | null>(null)
  const agents =
    overview?.agents.filter((a) =>
      `${a.name} ${a.description}`.toLowerCase().includes(query.toLowerCase()),
    ) ?? []
  return (
    <section>
      <SectionHeading
        title="本地 Agent 配置"
        subtitle="配置可持久保存；运行时尚未启动"
        action={
          <Button disabled={!desktop} onClick={() => setForm({ ...blank })}>
            <Plus size={15} />
            添加 Agent 配置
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
                <Badge>{agent.status === 'disabled' ? '已禁用' : '离线'}</Badge>
              </div>
              <h2>
                {agent.name}
                <small>{agent.agentType}</small>
              </h2>
              <p>{agent.description || '暂无描述'}</p>
              <div className="chip-row">
                <span className="chip">
                  {overview?.models.find((m) => m.id === agent.modelId)?.name ?? '未关联模型'}
                </span>
              </div>
              <div className="record-actions">
                <Button
                  onClick={() => {
                    const { id, version, name, description, agentType, modelId, status } = agent
                    setForm({ id, version, name, description, agentType, modelId, status })
                  }}
                >
                  编辑 {agent.name}
                </Button>
                <Button variant="ghost" disabled={busy} onClick={() => setRemoving(agent)}>
                  删除 {agent.name}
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
            title={query ? '没有匹配的本地 Agent' : '还没有 Agent 配置'}
            description="保存角色、计划使用的 CLI 和关联模型，为后续执行做准备。"
          />
        </section>
      )}
      <Modal
        open={!!form}
        onClose={() => {
          if (!busy) setForm(null)
        }}
        title={form?.id ? '编辑 Agent 配置' : '添加 Agent 配置'}
      >
        {form && (
          <form
            className="form-stack"
            onSubmit={async (e) => {
              e.preventDefault()
              if (await mutate(() => dataService.saveAgent(form), 'Agent 配置已保存到 SQLite'))
                setForm(null)
            }}
          >
            <label>
              Agent 名称
              <input
                required
                maxLength={80}
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
              />
            </label>
            <label>
              角色描述
              <textarea
                maxLength={2000}
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
              />
            </label>
            <label>
              Agent 类型
              <select
                value={form.agentType}
                onChange={(e) =>
                  setForm({ ...form, agentType: e.target.value as AgentInput['agentType'] })
                }
              >
                <option value="codex">Codex CLI</option>
                <option value="gemini">Gemini CLI</option>
                <option value="custom">自定义</option>
              </select>
            </label>
            <label>
              关联模型
              <select
                value={form.modelId ?? ''}
                onChange={(e) => setForm({ ...form, modelId: e.target.value || null })}
              >
                <option value="">暂不关联</option>
                {overview?.models.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              配置状态
              <select
                value={form.status}
                onChange={(e) =>
                  setForm({ ...form, status: e.target.value as AgentInput['status'] })
                }
              >
                <option value="offline">启用配置 · 离线</option>
                <option value="disabled">禁用配置</option>
              </select>
            </label>
            {error && (
              <p role="alert" className="error-banner">
                {error}
              </p>
            )}
            <div className="modal-footer">
              <Button type="button" disabled={busy} onClick={() => setForm(null)}>
                取消
              </Button>
              <Button variant="primary" type="submit" disabled={busy}>
                {busy ? '保存中…' : '保存 Agent'}
              </Button>
            </div>
          </form>
        )}
      </Modal>
      <Modal
        open={!!removing}
        onClose={() => setRemoving(null)}
        title="删除 Agent 配置"
        subtitle={`确认删除「${removing?.name ?? ''}」？请先解除关联任务和会话。`}
      >
        {error && (
          <div className="modal-body">
            <p role="alert" className="error-banner">
              {error}
            </p>
          </div>
        )}
        <div className="modal-footer">
          <Button onClick={() => setRemoving(null)}>取消</Button>
          <Button
            variant="danger"
            disabled={busy}
            onClick={async () => {
              if (
                removing &&
                (await mutate(
                  () => dataService.deleteAgent(removing.id, removing.version),
                  'Agent 配置已删除',
                ))
              )
                setRemoving(null)
            }}
          >
            确认删除 Agent
          </Button>
        </div>
      </Modal>
    </section>
  )
}
