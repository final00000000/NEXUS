import { useI18n } from '../i18n'
import { LanguageContext } from '../i18n'
import {
  Component,
  Suspense,
  lazy,
  useEffect,
  useState,
  type ErrorInfo,
  type ReactNode,
} from 'react'
import { MotionConfig } from 'framer-motion'
import { useWorkspace } from '../stores/workspaceStore'
import { AppShell, StartupError } from '../components/AppShell'
import { CommandMenu } from '../components/CommandMenu'
import { TaskDialog } from '../components/TaskDialog'
import { Dashboard } from '../features/dashboard/Dashboard'
import { Button, Modal } from '../components/ui'
import { useData } from '../stores/dataStore'
import { useExecution } from '../stores/executionStore'
import { watchRuntime } from '../services/runtimeService'
const Agents = lazy(() => import('../features/agents/Agents'))
const Models = lazy(() => import('../features/models/Models'))
const Terminal = lazy(() => import('../features/terminal/Terminal'))
const WorkflowPage = lazy(() => import('../features/workflow/WorkflowPage'))
const Memory = lazy(() => import('../features/memory/Memory'))
const Analytics = lazy(() => import('../features/analytics/Analytics'))
const Settings = lazy(() => import('../features/settings/Settings'))
function RenderFailure() {
  const t = useI18n()
  return (
    <div className="startup">
      <h1>{t('界面遇到了一点问题')}</h1>
      <p>{t('已保存的数据不受影响。请重新载入界面。')}</p>
      <Button onClick={() => window.location.reload()}>{t('重新载入')}</Button>
    </div>
  )
}
class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('NEXUS render failure', error.name, info.componentStack)
  }
  render() {
    return this.state.failed ? <RenderFailure /> : this.props.children
  }
}
function WorkspaceApp() {
  const t = useI18n()

  const { initialize, ready, error, page, snapshot, pendingPage, resolveNavigation } =
    useWorkspace()
  const [commandOpen, setCommandOpen] = useState(false)
  const [taskOpen, setTaskOpen] = useState(false)
  useEffect(() => {
    void initialize()
  }, [initialize])
  useEffect(() => {
    if (!ready) return
    return watchRuntime({
      kinds: ['model', 'restored'],
      read: () => useData.getState().refresh(),
      onData: () => {},
      onError: () => {}, // The data store reports query failures.
    })
  }, [ready])
  useEffect(() => {
    if (!ready) return
    return useExecution.getState().watch()
  }, [ready])
  useEffect(() => {
    document.documentElement.dataset.theme = snapshot.preferences.theme
    document.documentElement.lang = snapshot.preferences.locale
    document.documentElement.dataset.motion = snapshot.preferences.reducedMotion
      ? 'reduced'
      : 'auto'
  }, [snapshot.preferences])
  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        setCommandOpen((open) => !open)
      }
    }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [])
  if (!ready)
    return error ? (
      <StartupError />
    ) : (
      <div className="startup">
        <img src="/nexus.svg" alt="" />
        <p>{t('正在打开你的工作空间…')}</p>
        <div className="loading-line" />
      </div>
    )
  const pages = {
    dashboard: <Dashboard onNewTask={() => setTaskOpen(true)} />,
    agents: <Agents />,
    models: <Models />,
    terminal: <Terminal />,
    workflow: <WorkflowPage />,
    memory: <Memory />,
    analytics: <Analytics />,
    settings: <Settings />,
  }
  return (
    <MotionConfig reducedMotion={snapshot.preferences.reducedMotion ? 'always' : 'user'}>
      <AppShell onSearch={() => setCommandOpen(true)}>
        <Suspense fallback={<div className="page-loading">{t('正在载入模块…')}</div>}>
          {pages[page]}
        </Suspense>
      </AppShell>
      <CommandMenu
        open={commandOpen}
        onClose={() => setCommandOpen(false)}
        onNewTask={() => setTaskOpen(true)}
      />
      <TaskDialog open={taskOpen} onClose={() => setTaskOpen(false)} />
      <Modal
        open={!!pendingPage}
        onClose={() => resolveNavigation(false)}
        title={t('画布还有未保存的修改')}
        subtitle={t('离开会丢弃本次修改。可以返回画布保存后再继续。')}
      >
        <div className="modal-footer">
          <Button variant="primary" onClick={() => resolveNavigation(false)}>
            {t('返回编辑')}
          </Button>
          <Button variant="danger" onClick={() => resolveNavigation(true)}>
            {t('丢弃修改并离开')}
          </Button>
        </div>
      </Modal>
    </MotionConfig>
  )
}
export function App() {
  const locale = useWorkspace((s) => s.snapshot.preferences.locale ?? 'zh-CN')
  return (
    <LanguageContext value={locale}>
      <ErrorBoundary>
        <WorkspaceApp />
      </ErrorBoundary>
    </LanguageContext>
  )
}
