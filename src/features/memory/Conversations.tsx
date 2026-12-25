import { useI18n } from '../../i18n'
import { useEffect, useState } from 'react'
import { MessageSquare, Plus } from 'lucide-react'
import type { Conversation, ConversationInput, Message } from '../../domain/data'
import { dataService } from '../../services/dataService'
import { desktop } from '../../services/platform'
import { useData, errorMessage } from '../../stores/dataStore'
import { Badge, Button, EmptyState, Modal, SectionHeading, formatTime } from '../../components/ui'
import { DataStatus } from '../../components/DataStatus'

export function Conversations({ query }: { query: string }) {
  const t = useI18n()

  const conversations = useData((s) => s.overview?.conversations)
  const agents = useData((s) => s.overview?.agents)
  const busy = useData((s) => s.busy)
  const mutate = useData((s) => s.mutate)
  const mutationError = useData((s) => s.mutationError)
  const clearMutationError = useData((s) => s.clearMutationError)
  const [form, setForm] = useState<ConversationInput | null>(null)
  const [selected, setSelected] = useState<string | null>(null)
  const [messages, setMessages] = useState<Message[]>([])
  const [loading, setLoading] = useState(false)
  const [loadError, setLoadError] = useState('')
  const [content, setContent] = useState('')
  const [editing, setEditing] = useState<string | null>(null)
  const [removing, setRemoving] = useState<Conversation | null>(null)
  const conversation = conversations?.find((c) => c.id === selected)
  const records =
    conversations?.filter((c) => c.title.toLowerCase().includes(query.toLowerCase())) ?? []
  function addConversation() {
    clearMutationError()
    setForm({ title: '', agentId: null })
  }
  function editConversation(conversation: Conversation) {
    clearMutationError()
    setForm({
      id: conversation.id,
      version: conversation.version,
      title: conversation.title,
      agentId: conversation.agentId,
    })
  }
  function openConversation(id: string) {
    clearMutationError()
    setSelected(id)
  }
  function removeConversation(conversation: Conversation) {
    clearMutationError()
    setRemoving(conversation)
  }
  useEffect(() => {
    setMessages([])
    setContent('')
    setEditing(null)
    setLoadError('')
    if (!selected) return
    let active = true
    setLoading(true)
    dataService
      .messages(selected)
      .then((data) => {
        if (active) setMessages(data)
      })
      .catch((e) => {
        if (active) setLoadError(errorMessage(e))
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [selected])
  async function refreshMessages() {
    if (selected) {
      try {
        setMessages(await dataService.messages(selected))
        setLoadError('')
      } catch (e) {
        setLoadError(errorMessage(e))
      }
    }
  }
  return (
    <>
      <SectionHeading
        title={t('本地会话')}
        subtitle={t('手动记录上下文，不会生成 AI 回复')}
        action={
          <Button disabled={!desktop} onClick={addConversation}>
            <Plus size={15} />
            {t('新建会话')}
          </Button>
        }
      />
      <DataStatus />
      <section className="panel">
        {records.length ? (
          <div className="data-records">
            {records.map((record) => (
              <div className="data-record" key={record.id}>
                <div>
                  <strong>{record.title}</strong>
                  <small>{formatTime(record.updatedAt)}</small>
                </div>
                <div className="record-actions">
                  <Button onClick={() => openConversation(record.id)}>
                    {t('打开')} {record.title}
                  </Button>
                  <Button onClick={() => editConversation(record)}>
                    {t('编辑')} {record.title}
                  </Button>
                  <Button variant="ghost" onClick={() => removeConversation(record)}>
                    {t('删除')} {record.title}
                  </Button>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <EmptyState
            compact
            icon={MessageSquare}
            title={t('暂无本地会话')}
            description={t('保存会话和消息，作为后续模型调用与记忆检索的数据基础。')}
          />
        )}
      </section>
      <Modal
        open={!!form}
        onClose={() => {
          if (!busy) setForm(null)
        }}
        title={form?.id ? t('编辑会话') : t('新建会话')}
      >
        {form && (
          <form
            className="form-stack"
            onSubmit={async (e) => {
              e.preventDefault()
              if (await mutate(() => dataService.saveConversation(form), t('会话已保存')))
                setForm(null)
            }}
          >
            <label>
              {t('会话标题')}
              <input
                required
                maxLength={120}
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
              />
            </label>
            <label>
              {t('关联 Agent')}
              <select
                value={form.agentId ?? ''}
                onChange={(e) => setForm({ ...form, agentId: e.target.value || null })}
              >
                <option value="">{t('暂不关联')}</option>
                {agents?.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </select>
            </label>
            {mutationError && (
              <p role="alert" className="error-banner">
                {t(mutationError)}
              </p>
            )}
            <div className="modal-footer">
              <Button type="button" onClick={() => setForm(null)}>
                {t('取消')}
              </Button>
              <Button type="submit" variant="primary" disabled={busy}>
                {t('保存会话')}
              </Button>
            </div>
          </form>
        )}
      </Modal>
      <Modal
        wide
        open={!!selected}
        onClose={() => {
          if (!busy) setSelected(null)
        }}
        title={conversation?.title ?? t('会话消息')}
        subtitle={t('本地记录 · 最近 500 条消息 · 当前没有 AI 连接')}
      >
        <div className="modal-body message-history">
          {loading ? (
            <p role="status">{t('正在读取消息…')}</p>
          ) : messages.length ? (
            messages.map((message) => (
              <div className="message-record" key={message.id}>
                <Badge>{message.role === 'user' ? t('本地用户记录') : message.role}</Badge>
                <small>{formatTime(message.createdAt)}</small>
                <p>{message.content}</p>
                <div className="record-actions">
                  <Button
                    disabled={busy || message.role !== 'user'}
                    onClick={() => {
                      setEditing(message.id)
                      setContent(message.content)
                    }}
                  >
                    {t('编辑消息')}
                  </Button>
                  <Button
                    disabled={busy}
                    variant="ghost"
                    onClick={async () => {
                      if (
                        window.confirm(t('确认删除这条本地消息？')) &&
                        (await mutate(() => dataService.deleteMessage(message.id), t('消息已删除')))
                      ) {
                        if (editing === message.id) {
                          setEditing(null)
                          setContent('')
                        }
                        await refreshMessages()
                      }
                    }}
                  >
                    {t('删除消息')}
                  </Button>
                </div>
              </div>
            ))
          ) : (
            <p className="field-hint">{t('暂无消息，可在下方保存第一条上下文。')}</p>
          )}
        </div>
        <form
          className="form-stack"
          onSubmit={async (e) => {
            e.preventDefault()
            if (!selected) return
            if (
              await mutate(
                () =>
                  editing
                    ? dataService.updateMessage(editing, content)
                    : dataService.addMessage(selected, content),
                t('消息已保存'),
              )
            ) {
              setContent('')
              setEditing(null)
              await refreshMessages()
            }
          }}
        >
          <label>
            {editing ? t('编辑本地消息') : t('本地消息')}
            <textarea
              required
              maxLength={16000}
              rows={3}
              value={content}
              onChange={(e) => setContent(e.target.value)}
            />
          </label>
          {(loadError || mutationError) && (
            <p role="alert" className="error-banner">
              {t(loadError || mutationError || '')}
            </p>
          )}
          <div className="modal-footer">
            {editing && (
              <Button
                type="button"
                onClick={() => {
                  setEditing(null)
                  setContent('')
                }}
              >
                {t('取消编辑')}
              </Button>
            )}
            <Button type="submit" variant="primary" disabled={busy || !content.trim()}>
              {t('保存消息')}
            </Button>
          </div>
        </form>
      </Modal>
      <Modal
        open={!!removing}
        onClose={() => setRemoving(null)}
        title={t('删除会话及消息')}
        subtitle={t('确认删除「{0}」及其所有本地消息？', [removing?.title ?? ''])}
      >
        <div className="modal-body">{mutationError && <p role="alert">{t(mutationError)}</p>}</div>
        <div className="modal-footer">
          <Button onClick={() => setRemoving(null)}>{t('取消')}</Button>
          <Button
            variant="danger"
            disabled={busy}
            onClick={async () => {
              if (
                removing &&
                (await mutate(
                  () => dataService.deleteConversation(removing.id, removing.version),
                  t('会话及消息已删除'),
                ))
              )
                setRemoving(null)
            }}
          >
            {t('确认删除会话')}
          </Button>
        </div>
      </Modal>
    </>
  )
}
