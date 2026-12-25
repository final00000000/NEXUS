import { useI18n } from '../i18n'
import { useEffect, useRef, useState } from 'react'
import { Search, ArrowUpRight, Plus } from 'lucide-react'
import { navigation } from '../app/navigation'
import type { PageId } from '../domain/types'
import { Modal } from './ui'
export function CommandMenu({
  open,
  onClose,
  onNewTask,
  onNavigate,
  allowCreateTask,
}: {
  open: boolean
  onClose(): void
  onNewTask(): void
  onNavigate(destination: PageId): void
  allowCreateTask: boolean
}) {
  const t = useI18n()

  const [search, setSearch] = useState('')
  const searchInput = useRef<HTMLInputElement>(null)
  useEffect(() => {
    if (!open) {
      setSearch('')
      return
    }
    const frame = requestAnimationFrame(() => searchInput.current?.focus())
    return () => cancelAnimationFrame(frame)
  }, [open])
  const items = navigation.filter((item) =>
    `${item.name} ${item.label}`.toLowerCase().includes(search.toLowerCase()),
  )
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={t('跳转与操作')}
      subtitle={t('快速抵达你的工作空间')}
    >
      <div className="command-search">
        <Search size={18} />
        <input
          ref={searchInput}
          autoFocus
          placeholder={t('搜索页面或操作…')}
          aria-label={t('搜索页面')}
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>
      <div className="command-results">
        {!search && allowCreateTask && (
          <button
            onClick={() => {
              onClose()
              onNewTask()
            }}
          >
            <Plus size={18} />
            <span>{t('创建任务草稿')}</span>
          </button>
        )}
        {items.map((item) => (
          <button
            key={item.id}
            onClick={() => {
              onNavigate(item.id)
              onClose()
              setSearch('')
            }}
          >
            <item.icon size={18} />
            <span>{t(item.name)}</span>
            <ArrowUpRight size={15} />
          </button>
        ))}
        {!items.length && <p className="search-empty">{t('没有找到匹配的页面')}</p>}
      </div>
      <div className="command-footer">
        <span>{t('Tab 选择 · Enter 打开')}</span>
        <kbd>{t('ESC 关闭')}</kbd>
      </div>
    </Modal>
  )
}
