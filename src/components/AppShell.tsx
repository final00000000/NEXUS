import { useI18n } from '../i18n'
import {
  useEffect,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactNode,
} from 'react'
import {
  Bell,
  ChevronDown,
  ChevronRight,
  Command,
  FlaskConical,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  ShieldCheck,
  Sparkles,
  X,
  CheckCircle2,
  AlertCircle,
  Monitor,
} from 'lucide-react'
import { navigation } from '../app/navigation'
import { useWorkspace } from '../stores/workspaceStore'
import { useData } from '../stores/dataStore'
import { BackupPanel } from '../features/settings/BackupPanel'
import { desktop } from '../services/platform'
import { Badge, Button, IconButton, formatTime } from './ui'
import { CommandMenu } from './CommandMenu'
import type { PageId } from '../domain/types'
export function AppShell({
  children,
  onSearch,
  onToggleSearch,
  commandOpen,
  onCloseCommand,
  onNewTask,
}: {
  children: ReactNode
  onSearch(): void
  onToggleSearch(): void
  commandOpen: boolean
  onCloseCommand(): void
  onNewTask(): void
}) {
  const t = useI18n()
  const workspaceName = useWorkspace((s) => s.snapshot.workspaceName)
  const activities = useWorkspace((s) => s.snapshot.activities)
  const collapsed = useWorkspace((s) => s.snapshot.preferences.sidebarCollapsed)
  const runtime = useWorkspace((s) => s.runtime)
  const page = useWorkspace((s) => s.page)
  const previousPage = useRef(page)
  const navigate = useWorkspace((s) => s.navigate)
  const demo = useWorkspace((s) => s.demo)
  const displayWorkspaceName = demo ? t('演示工作区') : workspaceName
  const toggleDemo = useWorkspace((s) => s.toggleDemo)
  const updatePreferences = useWorkspace((s) => s.updatePreferences)
  const notices = useWorkspace((s) => s.notices)
  const dismissNotice = useWorkspace((s) => s.dismissNotice)
  const saving = useWorkspace((s) => s.saving)
  const error = useWorkspace((s) => s.error)
  const warning = useWorkspace((s) => s.warning)
  const [notifications, setNotifications] = useState(false)
  const [mobileNavOpen, setMobileNavOpen] = useState(false)
  const [mobileViewport, setMobileViewport] = useState(
    () => typeof window !== 'undefined' && window.matchMedia('(max-width: 520px)').matches,
  )
  const sidebarCollapsed = mobileViewport ? !mobileNavOpen : collapsed
  useEffect(() => {
    const media = window.matchMedia('(max-width: 520px)')
    const updateViewport = () => {
      setMobileViewport(media.matches)
      if (!media.matches) setMobileNavOpen(false)
    }
    media.addEventListener('change', updateViewport)
    return () => media.removeEventListener('change', updateViewport)
  }, [])
  useEffect(() => {
    if (mobileViewport && mobileNavOpen) {
      requestAnimationFrame(() =>
        document.querySelector<HTMLButtonElement>('.sidebar .brand')?.focus(),
      )
    }
  }, [mobileNavOpen, mobileViewport])
  useEffect(() => {
    if (previousPage.current === page) return
    previousPage.current = page
    const frame = requestAnimationFrame(() => document.getElementById('main-content')?.focus())
    return () => cancelAnimationFrame(frame)
  }, [page])
  useEffect(() => {
    if (!notifications && !(mobileViewport && mobileNavOpen)) return
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || document.querySelector('dialog[open]')) return
      if (notifications) {
        const panel = document.getElementById('workspace-activity-panel')
        const toggle = document.getElementById('activity-notification-toggle')
        const focusWasInside =
          document.activeElement === toggle ||
          (document.activeElement instanceof Node && !!panel?.contains(document.activeElement))
        setNotifications(false)
        if (focusWasInside) toggle?.focus()
        return
      }
      if (mobileViewport && mobileNavOpen) {
        setMobileNavOpen(false)
        document.getElementById('sidebar-toggle')?.focus()
      }
    }
    window.addEventListener('keydown', closeOnEscape)
    return () => window.removeEventListener('keydown', closeOnEscape)
  }, [notifications, mobileNavOpen, mobileViewport])
  useEffect(() => {
    const toggleWithShortcut = (event: KeyboardEvent) => {
      if (!(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== 'k') return
      const target = event.target
      if (
        !commandOpen &&
        target instanceof HTMLElement &&
        (target.isContentEditable || target.closest('input, textarea, select, [role="combobox"]'))
      )
        return
      if (mobileViewport && mobileNavOpen) {
        event.preventDefault()
        return
      }
      if (document.querySelector('dialog[open]') && !commandOpen) return
      event.preventDefault()
      onToggleSearch()
    }
    window.addEventListener('keydown', toggleWithShortcut)
    return () => window.removeEventListener('keydown', toggleWithShortcut)
  }, [commandOpen, mobileNavOpen, mobileViewport, onToggleSearch])
  const closeNotifications = () => {
    setNotifications(false)
    requestAnimationFrame(() => document.getElementById('activity-notification-toggle')?.focus())
  }
  const toggleSidebar = () => {
    if (mobileViewport) {
      setNotifications(false)
      setMobileNavOpen((open) => !open)
    } else void updatePreferences({ sidebarCollapsed: !collapsed })
  }
  const navigateTo = (destination: PageId, focusContent = false) => {
    navigate(destination)
    const closeMobileNav = mobileViewport && mobileNavOpen
    if (closeMobileNav) setMobileNavOpen(false)
    if (destination === page && (closeMobileNav || focusContent)) {
      requestAnimationFrame(() => document.getElementById('main-content')?.focus())
    }
  }
  const trapMobileNavFocus = (event: ReactKeyboardEvent<HTMLElement>) => {
    if (!mobileViewport || !mobileNavOpen || event.key !== 'Tab') return
    const focusable = Array.from(
      document.querySelectorAll<HTMLElement>(
        '.sidebar button:not([disabled]), .sidebar a[href], .sidebar [tabindex]:not([tabindex="-1"])',
      ),
    ).filter((element) => element.getClientRects().length > 0)
    const first = focusable[0]
    const last = focusable[focusable.length - 1]
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault()
      last?.focus()
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault()
      first?.focus()
    }
  }
  const closeMobileNav = () => {
    setMobileNavOpen(false)
    requestAnimationFrame(() => document.getElementById('sidebar-toggle')?.focus())
  }
  const exitDemo = () => {
    toggleDemo()
    requestAnimationFrame(() => document.getElementById('demo-toggle')?.focus())
  }
  const agentCount = useData((s) => (s.error ? '—' : (s.overview?.agents.length ?? 0)))
  const current = navigation.find((item) => item.id === page)!
  const statusTone = demo ? 'demo' : error ? 'error' : saving ? 'saving' : 'ready'
  const visibleNotices = demo ? notices.filter((notice) => notice.tone !== 'error') : notices
  return (
    <div className={`app-shell ${sidebarCollapsed ? 'sidebar-collapsed' : ''}`}>
      <a className="skip-link" href="#main-content" inert={mobileViewport && mobileNavOpen}>
        {t('跳到主要内容')}
      </a>
      <aside
        className="sidebar"
        role={mobileViewport && mobileNavOpen ? 'dialog' : undefined}
        aria-modal={mobileViewport && mobileNavOpen ? true : undefined}
        aria-label={mobileViewport && mobileNavOpen ? t('主导航') : undefined}
        onKeyDown={trapMobileNavFocus}
      >
        <button
          className="brand"
          aria-label={t('NEXUS 首页')}
          onClick={() => navigateTo('dashboard')}
        >
          <img src="/nexus.svg" alt="" />
          <span>
            NEXUS<i>{t('CONTROL CENTER')}</i>
          </span>
        </button>
        <button
          className="workspace-selector"
          onClick={() => navigateTo('settings')}
          aria-label={`${displayWorkspaceName} · ${t('工作区设置')}`}
          title={t('工作区设置')}
        >
          <span className="workspace-avatar">N</span>
          <span className="workspace-name">
            {displayWorkspaceName}
            <small>{t('本地工作空间')}</small>
          </span>
          <ChevronDown size={14} />
        </button>
        <nav id="primary-navigation" aria-label={t('主导航')}>
          {['workspace', 'intelligence', 'system'].map((group) => (
            <div className={`nav-group group-${group}`} key={group}>
              <p className="nav-label">
                {group === 'workspace'
                  ? t('WORKSPACE')
                  : group === 'intelligence'
                    ? t('INTELLIGENCE')
                    : t('SYSTEM')}
              </p>
              {navigation
                .filter((item) => item.group === group)
                .map((item) => (
                  <button
                    key={item.id}
                    onClick={() => navigateTo(item.id)}
                    className={`nav-item ${page === item.id ? 'active' : ''}`}
                    aria-label={t(item.name)}
                    aria-describedby={item.id === 'agents' && !demo ? 'agent-nav-count' : undefined}
                    aria-current={page === item.id ? 'page' : undefined}
                    title={sidebarCollapsed ? t(item.name) : undefined}
                  >
                    <item.icon size={18} strokeWidth={1.7} />
                    <span>{t(item.name)}</span>
                    {item.id === 'agents' && !demo && (
                      <>
                        <small aria-hidden="true">{agentCount}</small>
                        <span className="sr-only" id="agent-nav-count">
                          {t('Agent 数量：{0}', [agentCount])}
                        </span>
                      </>
                    )}
                    {page === item.id && <span className="nav-active-mark" />}
                  </button>
                ))}
            </div>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="local-status">
            <ShieldCheck size={17} />
            <span>
              {t('Local first')}
              <small>{t('你的数据，留在你的设备')}</small>
            </span>
            <span className="status-dot" />
          </div>
          <div className="sidebar-footer">
            <span className="version">
              NEXUS <b>v0.1.0</b>
            </span>
            <IconButton
              id="sidebar-toggle"
              label={sidebarCollapsed ? t('展开侧边栏') : t('收起侧边栏')}
              aria-expanded={!sidebarCollapsed}
              aria-controls="primary-navigation"
              onClick={toggleSidebar}
            >
              {sidebarCollapsed ? <PanelLeftOpen size={17} /> : <PanelLeftClose size={17} />}
            </IconButton>
          </div>
        </div>
      </aside>
      {mobileViewport && mobileNavOpen && (
        <button
          className="sidebar-backdrop"
          aria-label={t('关闭导航')}
          tabIndex={-1}
          onClick={closeMobileNav}
        />
      )}
      <div className="main-shell" inert={mobileViewport && mobileNavOpen}>
        <div className="main-header">
          <header className="topbar">
            <div className="breadcrumb">
              <span>{t('Workspace')}</span>
              <ChevronRight size={13} />
              <strong>{t(current.name)}</strong>
            </div>
            <div className="topbar-actions">
              <button
                className="search-trigger"
                aria-label={t('搜索与快捷操作')}
                onClick={onSearch}
              >
                <Search size={15} />
                <span>{t('搜索与快捷操作')}</span>
                <kbd>
                  <Command size={10} /> K
                </kbd>
              </button>
              <span className="topbar-divider" />
              <Badge tone={runtime?.mode === 'desktop' ? 'green' : 'neutral'} dot>
                {runtime?.mode === 'desktop' ? t('Desktop') : t('Browser preview')}
              </Badge>
              <div className="notification-wrapper">
                <IconButton
                  id="activity-notification-toggle"
                  label={t('活动通知')}
                  aria-expanded={notifications}
                  aria-controls="workspace-activity-panel"
                  onClick={() => setNotifications(!notifications)}
                >
                  <Bell size={18} />
                  {!demo && activities.length > 0 && <i className="notification-dot" />}
                </IconButton>
                {notifications && (
                  <div
                    className="notification-panel"
                    id="workspace-activity-panel"
                    role="region"
                    aria-label={t('工作区活动')}
                  >
                    <div className="section-heading">
                      <h3>{t('工作区活动')}</h3>
                      <IconButton label={t('关闭通知')} onClick={closeNotifications}>
                        <X size={16} />
                      </IconButton>
                    </div>
                    {demo ? (
                      <p className="muted">{t('演示期间真实活动已隐藏。')}</p>
                    ) : activities.length ? (
                      activities.slice(0, 5).map((a) => (
                        <div className="notification-item" key={a.id}>
                          <span>{a.summary}</span>
                          <small>{formatTime(a.createdAt)}</small>
                        </div>
                      ))
                    ) : (
                      <p className="muted">{t('还没有本地活动。')}</p>
                    )}
                  </div>
                )}
              </div>
              <button
                className="user-avatar"
                aria-label={t('打开个人工作区设置')}
                onClick={() => navigate('settings')}
              >
                N
              </button>
            </div>
          </header>
          <div className="mode-strip">
            <span className="mode-status">
              <Monitor size={13} />
              <span className="mode-label">
                {runtime?.mode === 'desktop'
                  ? t('本地桌面工作区')
                  : t('浏览器预览 · 数据仅保存在当前浏览器')}
              </span>
              <i className="mode-separator" aria-hidden="true" />
              <span
                className={`mode-state mode-state-${statusTone}`}
                role="status"
                aria-live="polite"
              >
                <span className="mode-state-dot" aria-hidden="true" />
                {demo
                  ? t('演示视图')
                  : saving && error
                    ? t('正在重试保存…')
                    : error
                      ? t('存储异常')
                      : saving
                        ? t('正在保存…')
                        : t('工作区已就绪')}
              </span>
            </span>
            <button id="demo-toggle" className={demo ? 'demo-active' : ''} onClick={toggleDemo}>
              <FlaskConical size={13} />
              {demo ? t('退出演示视图') : t('探索演示视图')}
              <ChevronRight size={13} />
            </button>
          </div>
        </div>
        {demo && (
          <div className="demo-banner">
            <FlaskConical size={15} />
            <strong>{t('演示视图')}</strong>
            <span>{t('标记为“示例”的指标和内容来自独立样例，不代表真实运行。')}</span>
            <button onClick={exitDemo}>
              {t('返回真实工作区')}
              <X size={13} />
            </button>
          </div>
        )}
        {!demo && error && (
          <div role="alert" className="error-banner">
            <AlertCircle size={16} />
            <span>{t(error)}</span>
            <Button
              onClick={() => {
                if (
                  !useWorkspace.getState().workflowDirty ||
                  window.confirm(t('画布修改尚未保存，确定重新载入吗？'))
                )
                  window.location.reload()
              }}
            >
              {t('重新载入工作区')}
            </Button>
          </div>
        )}
        {!demo && warning && (
          <div role="status" className="warning-banner">
            {t(warning)}
          </div>
        )}
        <main id="main-content" className="page-content" key={page} tabIndex={-1}>
          {children}
          <footer className="content-footer">
            <span>
              <Sparkles size={12} /> {t('Built for your next idea.')}
            </span>
            <span>
              {t('本地工作区')}
              <i /> {t('第 {0} 阶段', [6])}
            </span>
          </footer>
        </main>
      </div>
      {!mobileViewport || !mobileNavOpen ? (
        <div className="toast-stack" aria-live="polite">
          {visibleNotices.map((notice) => (
            <div key={notice.id} className={`toast toast-${notice.tone}`}>
              {notice.tone === 'error' ? <AlertCircle size={18} /> : <CheckCircle2 size={18} />}
              <span>{t(notice.message)}</span>
              <IconButton label={t('关闭提示')} onClick={() => dismissNotice(notice.id)}>
                <X size={15} />
              </IconButton>
            </div>
          ))}
        </div>
      ) : null}
      <CommandMenu
        open={commandOpen}
        onClose={onCloseCommand}
        onNewTask={onNewTask}
        onNavigate={(destination) => navigateTo(destination, true)}
        allowCreateTask={!demo}
      />
    </div>
  )
}
export function StartupError() {
  const t = useI18n()
  const error = useWorkspace((s) => s.error)
  const initialize = useWorkspace((s) => s.initialize)
  return (
    <div className="startup">
      <img src="/nexus.svg" alt="NEXUS" />
      <h1>{t('工作区暂时无法载入')}</h1>
      <p>{t(error ?? '')}</p>
      <Button onClick={() => void initialize()}>{t('重试载入')}</Button>
      <small>{t('为保护已有数据，没有自动重置工作区。')}</small>
      {desktop && <BackupPanel recovery />}
    </div>
  )
}
