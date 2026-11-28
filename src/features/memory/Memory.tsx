import { useState } from 'react'
import { BookOpen, BrainCircuit, FileText, Network, Search, Sparkles } from 'lucide-react'
import { useWorkspace } from '../../stores/workspaceStore'
import { demoMemories } from '../../data/demo'
import { Conversations } from './Conversations'
import { useData } from '../../stores/dataStore'
import { Badge, Button, EmptyState, Modal, PageHeader, PhaseNotice } from '../../components/ui'
export default function Memory() {
  const { demo, toggleDemo } = useWorkspace()
  const conversationCount = useData((s) => s.overview?.conversations.length ?? 0)
  const [category, setCategory] = useState('全部记忆')
  const [query, setQuery] = useState('')
  const [selected, setSelected] = useState<(typeof demoMemories)[number] | null>(null)
  const records = demo
    ? demoMemories.filter(
        (m) =>
          (category === '全部记忆' || m.category === category) &&
          `${m.title} ${m.excerpt} ${m.tags.join(' ')}`.toLowerCase().includes(query.toLowerCase()),
      )
    : []
  return (
    <div>
      <PageHeader
        eyebrow="CONTEXT THAT STAYS WITH YOU"
        title="Memory"
        description="让重要的想法留存，让每次对话更懂你。"
        actions={<Badge>本地知识空间</Badge>}
      />
      <PhaseNotice phase={6}>
        记忆检索、知识关联、编辑与删除将在 Phase 6 实现。当前示例为只读内容。
      </PhaseNotice>
      <div className="memory-layout">
        <aside className="memory-nav">
          <div className="eyebrow">COLLECTIONS</div>
          {[
            { name: '全部记忆', icon: BrainCircuit },
            { name: '知识库', icon: BookOpen },
            { name: '对话记录', icon: FileText },
            { name: '人物与事件', icon: Network },
          ].map((item) => (
            <button
              className={category === item.name ? 'selected' : ''}
              key={item.name}
              onClick={() => setCategory(item.name)}
            >
              <item.icon size={17} />
              <span>{item.name}</span>
              <small>
                {demo
                  ? item.name === '全部记忆'
                    ? 3
                    : 1
                  : ['全部记忆', '对话记录'].includes(item.name)
                    ? conversationCount
                    : 0}
              </small>
            </button>
          ))}
          <div className="memory-aside-note">
            <Sparkles size={18} />
            <p>
              记住值得记住的。
              <br />
              连接尚未连接的。
            </p>
          </div>
        </aside>
        <section className="memory-main">
          <div className="section-toolbar">
            <h2>{category}</h2>
            <div className="search-field">
              <Search size={16} />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="搜索记忆、标签与内容…"
                aria-label="搜索记忆"
              />
            </div>
          </div>
          {!demo && ['全部记忆', '对话记录'].includes(category) ? (
            <Conversations query={query} />
          ) : records.length ? (
            <div className="memory-records">
              {records.map((record) => (
                <button
                  key={record.id}
                  className="memory-record panel"
                  onClick={() => setSelected(record)}
                >
                  <div>
                    <Badge>{record.category}</Badge>
                    <Badge tone="amber">示例</Badge>
                  </div>
                  <h3>{record.title}</h3>
                  <p>{record.excerpt}</p>
                  <div className="chip-row">
                    {record.tags.map((tag) => (
                      <span key={tag}>#{tag}</span>
                    ))}
                  </div>
                </button>
              ))}
            </div>
          ) : (
            <div className="panel">
              <EmptyState
                icon={BrainCircuit}
                title={query ? '没有匹配的记忆' : '为你的知识，留一个位置'}
                description="未来的对话、研究与重要事件，将在这里积累成可检索的上下文。"
                action={!demo && <Button onClick={toggleDemo}>查看记忆示例</Button>}
              />
            </div>
          )}
        </section>
      </div>
      <Modal
        open={!!selected}
        onClose={() => setSelected(null)}
        title={selected?.title ?? '记忆详情'}
        subtitle="只读示例 · 不属于真实知识库"
      >
        {selected && (
          <div className="modal-body">
            <Badge tone="amber">示例</Badge>
            <p>{selected.excerpt}</p>
            <div className="chip-row">
              {selected.tags.map((tag) => (
                <span className="chip" key={tag}>
                  {tag}
                </span>
              ))}
            </div>
          </div>
        )}
      </Modal>
    </div>
  )
}
