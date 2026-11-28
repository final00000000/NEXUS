import { useState, type FormEvent } from 'react'
import { ArrowRight, FilePlus2 } from 'lucide-react'
import { useWorkspace } from '../stores/workspaceStore'
import { useData } from '../stores/dataStore'
import type { Task } from '../domain/types'
import { Button, Modal } from './ui'
export function TaskDialog({ open, onClose }: { open: boolean; onClose(): void }) {
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [target, setTarget] = useState<Task['target']>('unassigned')
  const [priority, setPriority] = useState<NonNullable<Task['priority']>>('normal')
  const [agentId, setAgentId] = useState('')
  const overview = useData((s) => s.overview)
  const agents = overview?.agents ?? []
  const addTask = useWorkspace((s) => s.addTask)
  const saving = useWorkspace((s) => s.saving)
  const error = useWorkspace((s) => s.error)
  async function submit(event: FormEvent) {
    event.preventDefault()
    if (await addTask({ title, description, target, priority, agentId: agentId || null })) {
      setTitle('')
      setDescription('')
      setTarget('unassigned')
      setPriority('normal')
      setAgentId('')
      onClose()
    }
  }
  return (
    <Modal
      open={open}
      onClose={onClose}
      title="创建任务草稿"
      subtitle="先捕捉想法，准备好后交给你的 Agent。"
    >
      <form onSubmit={submit} className="form-stack">
        <label>
          任务名称 <span className="required">*</span>
          <input
            autoFocus
            required
            maxLength={120}
            placeholder="例如：整理本周产品迭代计划"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
          />
        </label>
        <label>
          任务描述
          <textarea
            rows={4}
            maxLength={2000}
            placeholder="描述目标、背景和预期结果…"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
        </label>
        <label>
          计划使用的工具
          <select value={target} onChange={(e) => setTarget(e.target.value as Task['target'])}>
            <option value="unassigned">稍后分配</option>
            <option value="codex">Codex CLI（待接入）</option>
            <option value="gemini">Gemini CLI（待接入）</option>
          </select>
        </label>
        <label>
          优先级
          <select
            value={priority}
            onChange={(e) => setPriority(e.target.value as NonNullable<Task['priority']>)}
          >
            <option value="low">低</option>
            <option value="normal">普通</option>
            <option value="high">高</option>
          </select>
        </label>
        {!!agents.length && (
          <label>
            关联 Agent
            <select value={agentId} onChange={(e) => setAgentId(e.target.value)}>
              <option value="">稍后分配</option>
              {agents.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </select>
          </label>
        )}
        <div className="inline-note">
          <FilePlus2 size={16} />
          <span>草稿只保存在本地。真实执行将在 Phase 4 开启。</span>
        </div>
        <div className="modal-footer">
          {error && (
            <p role="alert" className="error-banner">
              {error}
            </p>
          )}
          <Button type="button" onClick={onClose}>
            取消
          </Button>
          <Button type="submit" variant="primary" disabled={saving || !title.trim()}>
            {saving ? '正在保存…' : '保存草稿'}
            <ArrowRight size={15} />
          </Button>
        </div>
      </form>
    </Modal>
  )
}
