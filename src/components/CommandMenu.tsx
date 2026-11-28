import { useState } from 'react'
import { Search, ArrowUpRight, Plus } from 'lucide-react'
import { navigation } from '../app/navigation'
import { useWorkspace } from '../stores/workspaceStore'
import { Modal } from './ui'
export function CommandMenu({
  open,
  onClose,
  onNewTask,
}: {
  open: boolean
  onClose(): void
  onNewTask(): void
}) {
  const [search, setSearch] = useState('')
  const navigate = useWorkspace((s) => s.navigate)
  const items = navigation.filter((item) =>
    `${item.name} ${item.label}`.toLowerCase().includes(search.toLowerCase()),
  )
  return (
    <Modal open={open} onClose={onClose} title="跳转与操作" subtitle="快速抵达你的工作空间">
      <div className="command-search">
        <Search size={18} />
        <input
          autoFocus
          placeholder="搜索页面或操作…"
          aria-label="搜索页面"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>
      <div className="command-results">
        {!search && (
          <button
            onClick={() => {
              onClose()
              onNewTask()
            }}
          >
            <Plus size={18} />
            <span>创建任务草稿</span>
          </button>
        )}
        {items.map((item) => (
          <button
            key={item.id}
            onClick={() => {
              navigate(item.id)
              onClose()
              setSearch('')
            }}
          >
            <item.icon size={18} />
            <span>
              {item.name}
              <small>{item.label}</small>
            </span>
            <ArrowUpRight size={15} />
          </button>
        ))}
        {!items.length && <p className="search-empty">没有找到匹配的页面</p>}
      </div>
      <div className="command-footer">
        <span>Tab 选择 · Enter 打开</span>
        <kbd>ESC 关闭</kbd>
      </div>
    </Modal>
  )
}
