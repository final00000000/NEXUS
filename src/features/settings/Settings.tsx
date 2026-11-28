import { useState } from 'react'
import {
  Check,
  Database,
  FolderLock,
  Info,
  Monitor,
  Moon,
  Palette,
  Save,
  ShieldCheck,
  Sun,
} from 'lucide-react'
import { useWorkspace } from '../../stores/workspaceStore'
import { useData } from '../../stores/dataStore'
import { BackupPanel } from './BackupPanel'
import { DataStatus } from '../../components/DataStatus'
import { Badge, Button, PageHeader, SectionHeading, Switch } from '../../components/ui'
export default function Settings() {
  const { snapshot, runtime, updatePreferences, renameWorkspace, saving, navigate } = useWorkspace()
  const [name, setName] = useState(snapshot.workspaceName)
  const overview = useData((s) => s.overview)
  return (
    <div>
      <PageHeader
        eyebrow="MAKE IT YOURS"
        title="Settings"
        description="一个符合你工作习惯的控制中心。"
      />
      <div className="settings-layout">
        <div className="settings-main">
          <section className="panel settings-section">
            <SectionHeading
              title="工作区"
              subtitle="属于你的本地数字空间"
              action={<Monitor size={18} className="muted" />}
            />
            <form
              onSubmit={(e) => {
                e.preventDefault()
                void renameWorkspace(name)
              }}
            >
              <label className="settings-label">工作区名称</label>
              <div className="inline-form">
                <input
                  aria-label="工作区名称"
                  maxLength={80}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                />
                <Button
                  type="submit"
                  disabled={saving || !name.trim() || name === snapshot.workspaceName}
                >
                  <Save size={14} />
                  保存
                </Button>
              </div>
              <p className="field-hint">显示在侧栏，随工作区状态保存在本地。</p>
            </form>
          </section>
          <section className="panel settings-section">
            <SectionHeading
              title="外观"
              subtitle="舒适、清晰、专注"
              action={<Palette size={18} className="muted" />}
            />
            <div className="theme-options">
              {[
                { id: 'dark', label: '深色', icon: Moon },
                { id: 'light', label: '浅色', icon: Sun },
              ].map((theme) => (
                <button
                  key={theme.id}
                  className={`theme-option ${snapshot.preferences.theme === theme.id ? 'selected' : ''}`}
                  onClick={() => void updatePreferences({ theme: theme.id as 'dark' | 'light' })}
                >
                  <div className={`theme-preview theme-${theme.id}`}>
                    <i />
                    <div>
                      <b />
                      <span />
                      <span />
                    </div>
                  </div>
                  <span>
                    <theme.icon size={15} />
                    {theme.label}
                    {snapshot.preferences.theme === theme.id && <Check size={15} />}
                  </span>
                </button>
              ))}
            </div>
            <div className="setting-row">
              <div>
                <strong>减少动态效果</strong>
                <p>减少过渡动画，让界面更加安静。</p>
              </div>
              <Switch
                checked={snapshot.preferences.reducedMotion}
                onChange={() =>
                  void updatePreferences({ reducedMotion: !snapshot.preferences.reducedMotion })
                }
                label="减少动态效果"
              />
            </div>
            <div className="setting-row">
              <div>
                <strong>收起侧边栏</strong>
                <p>为内容留出更多空间。</p>
              </div>
              <Switch
                checked={snapshot.preferences.sidebarCollapsed}
                onChange={() =>
                  void updatePreferences({
                    sidebarCollapsed: !snapshot.preferences.sidebarCollapsed,
                  })
                }
                label="收起侧边栏设置"
              />
            </div>
          </section>
          <section className="panel settings-section">
            <SectionHeading
              title="数据与存储"
              subtitle="本地优先，持久保留"
              action={<Database size={18} className="muted" />}
            />
            <div className="detail-list">
              <div>
                <span>当前存储</span>
                <strong>
                  {runtime?.mode === 'desktop'
                    ? 'SQLite · 应用专属持久目录'
                    : '浏览器 localStorage · 预览'}
                </strong>
              </div>
              <div>
                <span>数据版本</span>
                <strong>
                  Schema {overview?.database.schemaVersion ?? snapshot.schemaVersion} / Revision{' '}
                  {snapshot.revision}
                </strong>
              </div>
              <div>
                <span>真实任务草稿</span>
                <strong>{snapshot.tasks.length}</strong>
              </div>
            </div>
            <div className="storage-path">
              <FolderLock size={16} />
              <code>{overview?.database.path ?? runtime?.dataPath}</code>
            </div>
            <p className="field-hint">
              {runtime?.mode === 'desktop'
                ? 'SQLite 事务提交后保存。原 JSON 在首次导入后保留，后续数据统一写入数据库。'
                : '浏览器清理站点数据会删除预览草稿。桌面版本使用独立的应用数据目录。'}
            </p>
            <DataStatus />
            {runtime?.mode === 'desktop' && <BackupPanel />}
          </section>
        </div>
        <aside className="settings-aside">
          <section className="panel">
            <SectionHeading
              title="安全边界"
              action={<ShieldCheck size={19} className="green-text" />}
            />
            <div className="security-check">
              <Check size={15} />
              <span>当前版本不收集 API Key</span>
            </div>
            <div className="security-check">
              <Check size={15} />
              <span>没有开放任意命令执行</span>
            </div>
            <div className="security-check">
              <Check size={15} />
              <span>演示数据与工作区隔离</span>
            </div>
            <Button onClick={() => navigate('models')}>查看模型接入方案</Button>
          </section>
          <section className="panel about-panel">
            <img src="/nexus.svg" alt="NEXUS" />
            <h2>NEXUS</h2>
            <p>Your personal AI control center.</p>
            <Badge>v0.1.0 · Phase 2</Badge>
            <div>
              <Info size={14} />
              <span>Tauri 2 · React · Rust</span>
            </div>
            <small>为想法提供空间，为行动连接智能。</small>
          </section>
        </aside>
      </div>
    </div>
  )
}
