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
  const [sessions, setSessions] = useState<Session[]>([{ id: 'initial', name: 'PowerShell 1' }])
  const [active, setActive] = useState('initial')
  const [next, setNext] = useState(2)
  const { notify, runtime } = useWorkspace()
  const add = () => {
    if (sessions.length >= 8) {
      notify('最多打开 8 个终端布局标签。')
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
        title="Terminal"
        description="命令、上下文与输出，在同一个工作流中。"
        actions={
          <Button onClick={add}>
            <Plus size={16} />
            新建标签
          </Button>
        }
      />
      <PhaseNotice phase={4}>
        当前为终端布局预览，不执行命令。真实 PTY、CLI 进程与流式输出将在 Phase 4 接入。
      </PhaseNotice>
      <section className="terminal-window">
        <div className="terminal-tabs" role="tablist" aria-label="终端会话">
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
              <IconButton label={`关闭 ${session.name}`} onClick={() => close(session.id)}>
                <X size={13} />
              </IconButton>
            </div>
          ))}
          <IconButton label="添加终端标签" onClick={add}>
            <Plus size={16} />
          </IconButton>
          <span className="terminal-tab-spacer" />
          <Badge tone="amber">未连接进程</Badge>
        </div>
        {active ? (
          <div className="terminal-body">
            <div className="terminal-brand">
              NEXUS <span>TERMINAL</span>
            </div>
            <p className="terminal-comment">// A focused space for your tools.</p>
            <div className="terminal-message">
              <span className="terminal-prompt">›</span>
              <div>
                <strong>终端工作台已准备好</strong>
                <p>当前标签仅用于预览布局，没有启动 PowerShell 或其他进程。</p>
              </div>
            </div>
            <div className="terminal-code">
              <p>
                <span>runtime</span>
                <b>not connected</b>
              </p>
              <p>
                <span>workspace</span>
                <b>{runtime?.mode === 'desktop' ? 'desktop / local' : 'browser / preview'}</b>
              </p>
              <p>
                <span>next step</span>
                <b>Phase 4 · Agent Runtime</b>
              </p>
            </div>
            <div className="terminal-input">
              <ChevronRight size={18} />
              <input
                disabled
                aria-label="终端命令输入（Phase 4 开放）"
                placeholder="命令执行将在真实终端接入后开放"
              />
              <span className="terminal-cursor" />
            </div>
          </div>
        ) : (
          <div className="terminal-empty">
            <TerminalSquare size={32} />
            <h3>所有标签已关闭</h3>
            <Button onClick={add}>
              <Plus size={15} />
              新建终端标签
            </Button>
          </div>
        )}
        <div className="terminal-statusbar">
          <span>
            <span className="status-dot" />
            UI PREVIEW
          </span>
          <span>UTF-8</span>
          <span>PowerShell</span>
          <span className="terminal-tab-spacer" />
          <span>0 processes</span>
          <button onClick={() => notify('当前没有运行中的进程，无需重启。')}>
            <RotateCcw size={12} />
            进程状态
          </button>
        </div>
      </section>
      <TaskHistory />
      <div className="terminal-guides">
        <div>
          <Command size={19} />
          <span>
            <strong>CLI 就在这里</strong>
            <small>预留 Codex CLI 与 Gemini CLI 接入</small>
          </span>
        </div>
        <div>
          <Shield size={19} />
          <span>
            <strong>明确的执行边界</strong>
            <small>进程、权限与工作目录将独立管理</small>
          </span>
        </div>
      </div>
    </div>
  )
}
