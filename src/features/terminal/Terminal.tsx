import { useI18n } from '../../i18n'
import { useState } from 'react'
import { ChevronRight, Command, Plus, RotateCcw, Shield, TerminalSquare, X } from 'lucide-react'
import { useWorkspace } from '../../stores/workspaceStore'
import { TaskHistory } from './TaskHistory'
import { Badge, Button, IconButton, PageHeader, PhaseNotice } from '../../components/ui'
interface Session {
  id: string
  name: string
}
export default function Terminal() {
  const t = useI18n()

  const [sessions, setSessions] = useState<Session[]>([{ id: 'initial', name: 'PowerShell 1' }])
  const [active, setActive] = useState('initial')
  const [next, setNext] = useState(2)
  const { notify, runtime } = useWorkspace()
  const add = () => {
    if (sessions.length >= 8) {
      notify(t('最多打开 8 个终端布局标签。'))
      return
    }
    const id = crypto.randomUUID()
    setSessions([...sessions, { id, name: `PowerShell ${next}` }])
    setNext(next + 1)
    setActive(id)
  }
  const close = (id: string) => {
    const remaining = sessions.filter((s) => s.id !== id)
    setSessions(remaining)
    if (active === id) setActive(remaining[0]?.id ?? '')
  }
  return (
    <div>
      <PageHeader
        eyebrow="YOUR TOOLS, ONE WORKSPACE"
        title={t('Terminal')}
        description={t('命令、上下文与输出，在同一个工作流中。')}
        actions={
          <Button onClick={add}>
            <Plus size={16} />
            {t('新建标签')}
          </Button>
        }
      />
      <PhaseNotice phase={4}>
        {t('当前为终端布局预览，不执行命令。真实 PTY、CLI 进程与流式输出将在 Phase 4 接入。')}
      </PhaseNotice>
      <section className="terminal-window">
        <div className="terminal-tabs" role="tablist" aria-label={t('终端会话')}>
          {sessions.map((session) => (
            <div
              className={`terminal-tab ${active === session.id ? 'selected' : ''}`}
              key={session.id}
            >
              <button
                role="tab"
                aria-selected={active === session.id}
                onClick={() => setActive(session.id)}
              >
                <TerminalSquare size={14} />
                {session.name}
              </button>
              <IconButton label={t('关闭 {0}', [session.name])} onClick={() => close(session.id)}>
                <X size={13} />
              </IconButton>
            </div>
          ))}
          <IconButton label={t('添加终端标签')} onClick={add}>
            <Plus size={16} />
          </IconButton>
          <span className="terminal-tab-spacer" />
          <Badge tone="amber">{t('未连接进程')}</Badge>
        </div>
        {active ? (
          <div className="terminal-body">
            <div className="terminal-brand">
              NEXUS <span>{t('终端')}</span>
            </div>
            <p className="terminal-comment">// {t('为你的工具保留一处专注空间。')}</p>
            <div className="terminal-message">
              <span className="terminal-prompt">›</span>
              <div>
                <strong>{t('终端工作台已准备好')}</strong>
                <p>{t('当前标签仅用于预览布局，没有启动 PowerShell 或其他进程。')}</p>
              </div>
            </div>
            <div className="terminal-code">
              <p>
                <span>{t('运行时')}</span>
                <b>{t('未连接')}</b>
              </p>
              <p>
                <span>{t('工作区')}</span>
                <b>{runtime?.mode === 'desktop' ? t('桌面 / 本地') : t('浏览器 / 预览')}</b>
              </p>
              <p>
                <span>{t('下一步')}</span>
                <b>{t('第 4 阶段 · 智能体运行时')}</b>
              </p>
            </div>
            <div className="terminal-input">
              <ChevronRight size={18} />
              <input
                disabled
                aria-label={t('终端命令输入（Phase 4 开放）')}
                placeholder={t('命令执行将在真实终端接入后开放')}
              />
              <span className="terminal-cursor" />
            </div>
          </div>
        ) : (
          <div className="terminal-empty">
            <TerminalSquare size={32} />
            <h3>{t('所有标签已关闭')}</h3>
            <Button onClick={add}>
              <Plus size={15} />
              {t('新建终端标签')}
            </Button>
          </div>
        )}
        <div className="terminal-statusbar">
          <span>
            <span className="status-dot" />
            {t('布局预览')}
          </span>
          <span>UTF-8</span>
          <span>PowerShell</span>
          <span className="terminal-tab-spacer" />
          <span>{t('0 个进程')}</span>
          <button onClick={() => notify(t('当前没有运行中的进程，无需重启。'))}>
            <RotateCcw size={12} />
            {t('进程状态')}
          </button>
        </div>
      </section>
      <TaskHistory />
      <div className="terminal-guides">
        <div>
          <Command size={19} />
          <span>
            <strong>{t('CLI 就在这里')}</strong>
            <small>{t('预留 Codex CLI 与 Gemini CLI 接入')}</small>
          </span>
        </div>
        <div>
          <Shield size={19} />
          <span>
            <strong>{t('明确的执行边界')}</strong>
            <small>{t('进程、权限与工作目录将独立管理')}</small>
          </span>
        </div>
      </div>
    </div>
  )
}
