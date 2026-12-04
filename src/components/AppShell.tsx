import { useI18n } from '../i18n'
import { useState, type ReactNode } from 'react'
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
export function AppShell({ children, onSearch }: { children: ReactNode; onSearch(): void }) {
  const t = useI18n()

  const {
    snapshot,
    runtime,
    page,
    navigate,
    demo,
    toggleDemo,
    updatePreferences,
    notices,
    dismissNotice,
    saving,
    error,
    warning,
  } = useWorkspace()
  const [notifications, setNotifications] = useState(false)
  const agentCount = useData((s) => s.overview?.agents.length ?? 0)
  const collapsed = snapshot.preferences.sidebarCollapsed
  const current = navigation.find((item) => item.id === page)!
  return (
    <div className={`app-shell ${collapsed ? 'sidebar-collapsed' : ''}`}>
      <aside className="sidebar">
        <button
          className="brand"
          aria-label={t('NEXUS 首页')}
          onClick={() => navigate('dashboard')}
        >
          <img src="/nexus.svg" alt="" />
          <span>
            NEXUS<i>{t('CONTROL CENTER')}</i>
          </span>
        </button>
        <button
          className="workspace-selector"
          onClick={() => navigate('settings')}
          title={t('工作区设置')}
        >
          <span className="workspace-avatar">N</span>
          <span className="workspace-name">
            {snapshot.workspaceName}
            <small>{t('本地工作空间')}</small>
          </span>
          <ChevronDown size={14} />
        </button>
        <nav aria-label={t('主导航')}>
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
                    onClick={() => navigate(item.id)}
                    className={`nav-item ${page === item.id ? 'active' : ''}`}
                    aria-label={t(item.name)}
                    aria-current={page === item.id ? 'page' : undefined}
                    title={collapsed ? t(item.name) : undefined}
                  >
                    <item.icon size={18} strokeWidth={1.7} />
                    <span>{t(item.name)}</span>
                    {item.id === 'agents' && <small>{agentCount}</small>}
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
              label={collapsed ? t('展开侧边栏') : t('收起侧边栏')}
              onClick={() => void updatePreferences({ sidebarCollapsed: !collapsed })}
            >
              {collapsed ? <PanelLeftOpen size={17} /> : <PanelLeftClose size={17} />}
            </IconButton>
          </div>
        </div>
      </aside>
      <div className="main-shell">
        <header className="topbar">
          <div className="breadcrumb">
            <span>{t('Workspace')}</span>
            <ChevronRight size={13} />
            <strong>{t(current.name)}</strong>
          </div>
          <div className="topbar-actions">
            <button className="search-trigger" onClick={onSearch}>
              <Search size={15} />
              <span>{t('搜索与快捷操作')}</span>
              <kbd>
                <Command size={10} /> K
              </kbd>
            </button>
            <span className="topbar-divider" />
            <Badge tone="green" dot>
              {runtime?.mode === 'desktop' ? t('Desktop') : t('Browser preview')}
            </Badge>
            <div className="notification-wrapper">
              <IconButton label={t('活动通知')} onClick={() => setNotifications(!notifications)}>
                <Bell size={18} />
                {snapshot.activities.length > 0 && <i className="notification-dot" />}
              </IconButton>
              {notifications && (
                <div className="notification-panel">
                  <div className="section-heading">
                    <h3>{t('工作区活动')}</h3>
                    <IconButton label={t('关闭通知')} onClick={() => setNotifications(false)}>
                      <X size={16} />
                    </IconButton>
                  </div>
                  {snapshot.activities.length ? (
                    snapshot.activities.slice(0, 5).map((a) => (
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
          <span>
            <Monitor size={13} />
            {runtime?.mode === 'desktop'
              ? t('本地桌面工作区')
              : t('浏览器预览 · 数据仅保存在当前浏览器')}
            <i />
            {saving ? t('正在保存…') : error ? t('存储异常') : t('工作区已就绪')}
          </span>
          <button className={demo ? 'demo-active' : ''} onClick={toggleDemo}>
            <FlaskConical size={13} />
            {demo ? t('退出演示视图') : t('探索演示视图')}
            <ChevronRight size={13} />
          </button>
        </div>
        {demo && (
          <div className="demo-banner">
            <FlaskConical size={15} />
            <strong>{t('演示视图')}</strong>
            <span>{t('标记为“示例”的指标和内容来自独立样例，不代表真实运行。')}</span>
            <button onClick={toggleDemo}>
              {t('返回真实工作区')}
              <X size={13} />
            </button>
          </div>
        )}
        {error && (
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
        {warning && (
          <div role="status" className="warning-banner">
            {t(warning)}
          </div>
        )}
        <main id="main-content" className="page-content" key={page}>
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
      <div className="toast-stack" aria-live="polite">
        {notices.map((notice) => (
          <div key={notice.id} className={`toast toast-${notice.tone}`}>
            {notice.tone === 'error' ? <AlertCircle size={18} /> : <CheckCircle2 size={18} />}
            <span>{t(notice.message)}</span>
            <IconButton label={t('关闭提示')} onClick={() => dismissNotice(notice.id)}>
              <X size={15} />
            </IconButton>
          </div>
        ))}
      </div>
    </div>
  )
}
export function StartupError() {
  const t = useI18n()

  const { error, initialize } = useWorkspace()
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
