import { useCallback, useEffect, useState } from 'react'
import { BrainCircuit, Plus } from 'lucide-react'
import type { MemoryInput, MemoryKind, MemoryPage, MemoryRecord } from '../../domain/knowledge'
import { memoryService } from '../../services/memoryService'
import { desktop } from '../../services/platform'
import { useI18n } from '../../i18n'
import { Badge, Button, EmptyState, Modal, formatTime } from '../../components/ui'
import { useWorkspace } from '../../stores/workspaceStore'
const kinds: Record<MemoryKind, string> = {
  memory: '长期记忆',
  knowledge: '知识库',
  person: '人物',
  event: '事件',
}
export function MemoryLibrary({ query, category }: { query: string; category: string }) {
  const t = useI18n()
  const notify = useWorkspace((s) => s.notify)
  const [page, setPage] = useState<MemoryPage>({ items: [], total: 0 })
  const [offset, setOffset] = useState(0)
  const [form, setForm] = useState<MemoryInput | null>(null)
  const [selected, setSelected] = useState<MemoryRecord | null>(null)
  const [removing, setRemoving] = useState<MemoryRecord | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [loading, setLoading] = useState(false)
  const [tagText, setTagText] = useState('')
  const [linkQuery, setLinkQuery] = useState('')
  const [targets, setTargets] = useState<MemoryRecord[]>([])
  const [kindFilter, setKindFilter] = useState<MemoryKind>('person')
  const kind = category === '知识库' ? 'knowledge' : category === '人物与事件' ? kindFilter : null
  const refresh = useCallback(async () => {
    if (desktop) setPage(await memoryService.search(query, kind, offset))
  }, [query, kind, offset])
  useEffect(() => {
    setOffset(0)
  }, [query, kind])
  useEffect(() => {
    let disposed = false
    setLoading(true)
    if (!desktop) {
      setLoading(false)
      return
    }
    void memoryService
      .search(query, kind, offset)
      .then((v) => {
        if (!disposed) {
          setPage(v)
          setError('')
        }
      })
      .catch((e) => {
        if (!disposed) setError(String(e))
      })
      .finally(() => {
        if (!disposed) setLoading(false)
      })
    return () => {
      disposed = true
    }
  }, [query, kind, offset])
  useEffect(() => {
    if (!form || !desktop) return
    let disposed = false
    void memoryService
      .search(linkQuery)
      .then((v) => {
        if (!disposed) setTargets(v.items)
      })
      .catch((e) => {
        if (!disposed) setError(String(e))
      })
    return () => {
      disposed = true
    }
  }, [!!form, linkQuery])
  const act = async (fn: () => Promise<unknown>) => {
    setBusy(true)
    setError('')
    try {
      await fn()
      await refresh()
    } catch (e) {
      setError(String(e))
    } finally {
      setBusy(false)
    }
  }
  function edit(record?: MemoryRecord) {
    setError('')
    setLinkQuery('')
    setTagText(record?.tags.join(', ') ?? '')
    setForm(
      record
        ? {
            ...record,
            links: record.links
              .filter((l) => !l.incoming)
              .map(({ targetId, label }) => ({ targetId, label })),
          }
        : { title: '', kind: kind ?? 'memory', content: '', tags: [], links: [] },
    )
    setSelected(null)
  }
  return (
    <section className="memory-library">
      <div className="section-toolbar">
        <span>{t('共 {0} 条记忆', [page.total])}</span>
        <div className="record-actions">
          {category === '人物与事件' && (
            <select
              aria-label={t('关联分类')}
              value={kindFilter}
              onChange={(e) => setKindFilter(e.target.value as MemoryKind)}
            >
              <option value="person">{t('人物')}</option>
              <option value="event">{t('事件')}</option>
            </select>
          )}
          <Button disabled={!desktop} onClick={() => edit()}>
            <Plus size={15} />
            {t('新增记忆')}
          </Button>
        </div>
      </div>
      {error && (
        <p role="alert" className="error-banner">
          {t(error)} <Button onClick={() => void act(refresh)}>{t('重试')}</Button>
        </p>
      )}
      {!desktop ? (
        <p className="runtime-hint">{t('MEMORY_DESKTOP')}</p>
      ) : loading ? (
        <p role="status">{t('加载中…')}</p>
      ) : !page.items.length ? (
        <EmptyState
          icon={BrainCircuit}
          title={t('没有匹配的记忆')}
          description={t('保存重要信息、知识、人物和事件，并建立可检索的关联。')}
        />
      ) : (
        <div className="memory-records">
          {page.items.map((record) => (
            <button
              className="memory-record panel"
              key={record.id}
              onClick={() => setSelected(record)}
            >
              <div>
                <Badge>{t(kinds[record.kind])}</Badge>
                <small>{formatTime(record.updatedAt)}</small>
              </div>
              <h3>{record.title}</h3>
              <p>{record.content.slice(0, 180)}</p>
              <div className="chip-row">
                {record.tags.map((tag) => (
                  <span key={tag}>#{tag}</span>
                ))}
              </div>
            </button>
          ))}
        </div>
      )}
      {page.total > 50 && (
        <div className="record-actions">
          <Button disabled={offset === 0} onClick={() => setOffset(Math.max(0, offset - 50))}>
            {t('上一页')}
          </Button>
          <span>
            {Math.floor(offset / 50) + 1} / {Math.ceil(page.total / 50)}
          </span>
          <Button disabled={offset + 50 >= page.total} onClick={() => setOffset(offset + 50)}>
            {t('下一页')}
          </Button>
        </div>
      )}
      <Modal
        open={!!selected}
        onClose={() => setSelected(null)}
        title={selected?.title ?? t('记忆详情')}
        wide
      >
        {selected && (
          <div className="modal-body">
            <Badge>{t(kinds[selected.kind])}</Badge>
            <pre className="plan-output">{selected.content}</pre>
            <div className="chip-row">
              {selected.tags.map((tag) => (
                <span key={tag}>#{tag}</span>
              ))}
            </div>
            <h3>{t('知识关联')}</h3>
            {selected.links.length ? (
              selected.links.map((l, i) => (
                <p key={i}>
                  {l.incoming ? '←' : '→'} {l.label} · {l.title}
                </p>
              ))
            ) : (
              <p>{t('暂无关联')}</p>
            )}
            {selected.sourceRef && <p className="runtime-hint">{t('来源：执行结果')}</p>}
            <div className="record-actions">
              <Button onClick={() => edit(selected)}>{t('编辑')}</Button>
              <Button
                variant="danger"
                onClick={() => {
                  setRemoving(selected)
                  setSelected(null)
                }}
              >
                {t('删除')}
              </Button>
            </div>
          </div>
        )}
      </Modal>
      <Modal
        open={!!form}
        onClose={() => {
          if (!busy) setForm(null)
        }}
        title={t('编辑记忆')}
        wide
      >
        {form && (
          <form
            onSubmit={(e) => {
              e.preventDefault()
              void act(async () => {
                await memoryService.save({
                  ...form,
                  tags: [
                    ...new Set(
                      tagText
                        .split(/[,，]/)
                        .map((s) => s.trim())
                        .filter(Boolean),
                    ),
                  ],
                })
                setForm(null)
                notify(t('记忆已保存'))
              })
            }}
          >
            <div className="modal-body form-stack">
              <label>
                {t('记忆标题')}
                <input
                  required
                  maxLength={120}
                  value={form.title}
                  onChange={(e) => setForm({ ...form, title: e.target.value })}
                />
              </label>
              <label>
                {t('记忆分类')}
                <select
                  value={form.kind}
                  onChange={(e) => setForm({ ...form, kind: e.target.value as MemoryKind })}
                >
                  {Object.entries(kinds).map(([value, label]) => (
                    <option key={value} value={value}>
                      {t(label)}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                {t('记忆内容')}
                <textarea
                  aria-label={t('记忆内容')}
                  required
                  rows={7}
                  maxLength={32000}
                  value={form.content}
                  onChange={(e) => setForm({ ...form, content: e.target.value })}
                />
              </label>
              <label>
                {t('标签（逗号分隔）')}
                <input
                  value={tagText}
                  maxLength={820}
                  onChange={(e) => setTagText(e.target.value)}
                />
              </label>
              <fieldset className="plan-step-editor">
                <legend>{t('知识关联')}</legend>
                <label>
                  {t('搜索关联目标')}
                  <input
                    maxLength={200}
                    value={linkQuery}
                    onChange={(e) => setLinkQuery(e.target.value)}
                  />
                </label>
                <select
                  aria-label={t('添加关联目标')}
                  value=""
                  disabled={form.links.length >= 20}
                  onChange={(e) => {
                    if (e.target.value)
                      setForm({
                        ...form,
                        links: [...form.links, { targetId: e.target.value, label: t('相关') }],
                      })
                  }}
                >
                  <option value="">{t('选择记忆条目')}</option>
                  {targets
                    .filter((v) => v.id !== form.id && !form.links.some((l) => l.targetId === v.id))
                    .map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.title}
                      </option>
                    ))}
                </select>
                {form.links.map((l, i) => (
                  <div className="memory-link-editor" key={l.targetId}>
                    <span>
                      {targets.find((v) => v.id === l.targetId)?.title ??
                        page.items.find((v) => v.id === l.targetId)?.title ??
                        t('已关联条目')}
                    </span>
                    <input
                      aria-label={t('关系名称 {0}', [i + 1])}
                      value={l.label}
                      required
                      maxLength={80}
                      onChange={(e) =>
                        setForm({
                          ...form,
                          links: form.links.map((v, index) =>
                            index === i ? { ...v, label: e.target.value } : v,
                          ),
                        })
                      }
                    />
                    <Button
                      type="button"
                      variant="ghost"
                      onClick={() =>
                        setForm({
                          ...form,
                          links: form.links.filter((v) => v.targetId !== l.targetId),
                        })
                      }
                    >
                      {t('移除')}
                    </Button>
                  </div>
                ))}
              </fieldset>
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
              <Button variant="primary" disabled={busy}>
                {t('保存记忆')}
              </Button>
            </div>
          </form>
        )}
      </Modal>
      <Modal
        open={!!removing}
        onClose={() => setRemoving(null)}
        title={t('删除记忆')}
        subtitle={t('条目及其关联将删除，已保存的会话不受影响。')}
      >
        <div className="modal-footer">
          <Button onClick={() => setRemoving(null)}>{t('取消')}</Button>
          <Button
            variant="danger"
            disabled={busy}
            onClick={() =>
              void act(async () => {
                if (removing) await memoryService.remove(removing.id, removing.version)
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
