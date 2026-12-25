import { useI18n } from '../i18n'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { ArrowRight, FilePlus2 } from 'lucide-react'
import { useWorkspace } from '../stores/workspaceStore'
import { useData } from '../stores/dataStore'
import type { Task } from '../domain/types'
import { Button, Modal } from './ui'
export function TaskDialog({
  open,
  onClose,
  task,
}: {
  open: boolean
  onClose(): void
  task?: Task | null
}) {
  const t = useI18n()
  const titleInput = useRef<HTMLInputElement>(null)

  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [target, setTarget] = useState<Task['target']>('unassigned')
  const [priority, setPriority] = useState<NonNullable<Task['priority']>>('normal')
  const [agentId, setAgentId] = useState('')
  const agents = useData((s) => s.overview?.agents)
  const addTask = useWorkspace((s) => s.addTask)
  const updateTask = useWorkspace((s) => s.updateTask)
  const saving = useWorkspace((s) => s.saving)
  const error = useWorkspace((s) => s.error)
  const editing = !!task
  useEffect(() => {
    if (!open) return
    setTitle(task?.title ?? '')
    setDescription(task?.description ?? '')
    setTarget(task?.target ?? 'unassigned')
    setPriority(task?.priority ?? 'normal')
    setAgentId(task?.agentId ?? '')
  }, [open, task])
  async function submit(event: FormEvent) {
    event.preventDefault()
    const input = { title, description, target, priority, agentId: agentId || null }
    const saved = task ? await updateTask(task.id, input) : await addTask(input)
    if (saved) onClose()
  }
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={editing ? t('编辑任务草稿') : t('创建任务草稿')}
      subtitle={
        editing
          ? t('修改后保存会更新本地草稿，不影响已有执行记录。')
          : t('先捕捉想法，准备好后交给你的 Agent。')
      }
      initialFocusRef={titleInput}
    >
      <form onSubmit={submit} className="form-stack">
        <label>
          {t('任务名称')}
          <span className="required">*</span>
          <input
            ref={titleInput}
            required
            maxLength={120}
            placeholder={t('例如：整理本周产品迭代计划')}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
          />
        </label>
        <label>
          {t('任务描述')}
          <textarea
            rows={4}
            maxLength={2000}
            placeholder={t('描述目标、背景和预期结果…')}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
        </label>
        <label>
          {t('计划使用的工具')}
          <select value={target} onChange={(e) => setTarget(e.target.value as Task['target'])}>
            <option value="unassigned">{t('稍后分配')}</option>
            <option value="codex">{t('Codex CLI（待接入）')}</option>
            <option value="gemini">{t('Gemini CLI（待接入）')}</option>
          </select>
        </label>
        <label>
          {t('优先级')}
          <select
            value={priority}
            onChange={(e) => setPriority(e.target.value as NonNullable<Task['priority']>)}
          >
            <option value="low">{t('低')}</option>
            <option value="normal">{t('普通')}</option>
            <option value="high">{t('高')}</option>
          </select>
        </label>
        {!!agents?.length && (
          <label>
            {t('关联 Agent')}
            <select value={agentId} onChange={(e) => setAgentId(e.target.value)}>
              <option value="">{t('稍后分配')}</option>
              {agents?.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </select>
          </label>
        )}
        <div className="inline-note">
          <FilePlus2 size={16} />
          <span>{t('草稿保存在本地，可在终端关联并执行。')}</span>
        </div>
        <div className="modal-footer">
          {error && (
            <p role="alert" className="error-banner">
              {t(error)}
            </p>
          )}
          <Button type="button" onClick={onClose}>
            {t('取消')}
          </Button>
          <Button type="submit" variant="primary" disabled={saving || !title.trim()}>
            {saving ? t('正在保存…') : editing ? t('保存修改') : t('保存草稿')}
            <ArrowRight size={15} />
          </Button>
        </div>
      </form>
    </Modal>
  )
}
