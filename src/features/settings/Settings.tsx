import { useI18n } from '../../i18n'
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
  const t = useI18n()

  const workspaceName = useWorkspace((s) => s.snapshot.workspaceName)
  const theme = useWorkspace((s) => s.snapshot.preferences.theme)
  const locale = useWorkspace((s) => s.snapshot.preferences.locale)
  const reducedMotion = useWorkspace((s) => s.snapshot.preferences.reducedMotion)
  const sidebarCollapsed = useWorkspace((s) => s.snapshot.preferences.sidebarCollapsed)
  const demo = useWorkspace((s) => s.demo)
  const schemaVersion = useWorkspace((s) => s.snapshot.schemaVersion)
  const revision = useWorkspace((s) => s.snapshot.revision)
  const taskCount = useWorkspace((s) => s.snapshot.tasks.length)
  const runtime = useWorkspace((s) => s.runtime)
  const updatePreferences = useWorkspace((s) => s.updatePreferences)
  const renameWorkspace = useWorkspace((s) => s.renameWorkspace)
  const saving = useWorkspace((s) => s.saving)
  const navigate = useWorkspace((s) => s.navigate)
  const [name, setName] = useState(workspaceName)
  const databaseSchemaVersion = useData((s) => s.overview?.database.schemaVersion)
  const databasePath = useData((s) => s.overview?.database.path)
  return (
    <div>
      <PageHeader
        eyebrow={t('MAKE IT YOURS')}
        title={t('Settings')}
        description={t('一个符合你工作习惯的控制中心。')}
      />
      <div className="settings-layout">
        <div className="settings-main">
          <section className="panel settings-section">
            <SectionHeading
              title={t('工作区')}
              subtitle={t('属于你的本地数字空间')}
              action={<Monitor size={18} className="muted" />}
            />
            {demo ? (
              <p className="inline-note">{t('演示视图中隐藏工作区名称，退出后可继续编辑。')}</p>
            ) : (
              <form
                onSubmit={(e) => {
                  e.preventDefault()
                  void renameWorkspace(name)
                }}
              >
                <label className="settings-label">{t('工作区名称')}</label>
                <div className="inline-form">
                  <input
                    aria-label={t('工作区名称')}
                    maxLength={80}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                  />
                  <Button type="submit" disabled={saving || !name.trim() || name === workspaceName}>
                    <Save size={14} />
                    {t('保存')}
                  </Button>
                </div>
                <p className="field-hint">{t('显示在侧栏，随工作区状态保存在本地。')}</p>
              </form>
            )}
          </section>
          <section className="panel settings-section">
            <SectionHeading
              title={t('外观')}
              subtitle={t('舒适、清晰、专注')}
              action={<Palette size={18} className="muted" />}
            />
            <div className="theme-options">
              {[
                { id: 'dark', label: t('深色'), icon: Moon },
                { id: 'light', label: t('浅色'), icon: Sun },
              ].map((themeOption) => (
                <button
                  key={themeOption.id}
                  className={`theme-option ${theme === themeOption.id ? 'selected' : ''}`}
                  onClick={() =>
                    void updatePreferences({ theme: themeOption.id as 'dark' | 'light' })
                  }
                >
                  <div className={`theme-preview theme-${themeOption.id}`}>
                    <i />
                    <div>
                      <b />
                      <span />
                      <span />
                    </div>
                  </div>
                  <span>
                    <themeOption.icon size={15} />
                    {themeOption.label}
                    {theme === themeOption.id && <Check size={15} />}
                  </span>
                </button>
              ))}
            </div>
            <div className="setting-row">
              <div>
                <strong>{t('界面语言')}</strong>
                <p>{t('中文或英文，保存后立即生效。')}</p>
              </div>
              <select
                aria-label={t('界面语言')}
                className="locale-select"
                disabled={saving}
                value={locale}
                onChange={(e) =>
                  void updatePreferences({ locale: e.target.value as 'zh-CN' | 'en-US' })
                }
              >
                <option value="zh-CN">{t('简体中文')}</option>
                <option value="en-US">English</option>
              </select>
            </div>
            <div className="setting-row">
              <div>
                <strong>{t('减少动态效果')}</strong>
                <p>{t('减少过渡动画，让界面更加安静。')}</p>
              </div>
              <Switch
                checked={reducedMotion}
                onChange={() => void updatePreferences({ reducedMotion: !reducedMotion })}
                label={t('减少动态效果')}
              />
            </div>
            <div className="setting-row">
              <div>
                <strong>{t('收起侧边栏')}</strong>
                <p>{t('为内容留出更多空间。')}</p>
              </div>
              <Switch
                checked={sidebarCollapsed}
                onChange={() =>
                  void updatePreferences({
                    sidebarCollapsed: !sidebarCollapsed,
                  })
                }
                label={t('收起侧边栏设置')}
              />
            </div>
          </section>
          <section className="panel settings-section">
            <SectionHeading
              title={t('数据与存储')}
              subtitle={t('本地优先，持久保留')}
              action={<Database size={18} className="muted" />}
            />
            {demo ? (
              <p className="inline-note">
                {t('演示视图会隐藏真实存储信息，并停用备份与恢复操作。')}
              </p>
            ) : (
              <>
                <div className="detail-list">
                  <div>
                    <span>{t('当前存储')}</span>
                    <strong>
                      {runtime?.mode === 'desktop'
                        ? t('SQLite · 应用专属持久目录')
                        : t('浏览器 localStorage · 预览')}
                    </strong>
                  </div>
                  <div>
                    <span>{t('数据版本')}</span>
                    <strong>
                      Schema {databaseSchemaVersion ?? schemaVersion} / Revision {revision}
                    </strong>
                  </div>
                  <div>
                    <span>{t('真实任务草稿')}</span>
                    <strong>{taskCount}</strong>
                  </div>
                </div>
                <div className="storage-path">
                  <FolderLock size={16} />
                  <code>{databasePath ?? runtime?.dataPath}</code>
                </div>
                <p className="field-hint">
                  {runtime?.mode === 'desktop'
                    ? t('SQLite 事务提交后保存。原 JSON 在首次导入后保留，后续数据统一写入数据库。')
                    : t('浏览器清理站点数据会删除预览草稿。桌面版本使用独立的应用数据目录。')}
                </p>
                <DataStatus />
                {runtime?.mode === 'desktop' && <BackupPanel />}
              </>
            )}
          </section>
        </div>
        <aside className="settings-aside">
          <section className="panel">
            <SectionHeading
              title={t('安全边界')}
              action={<ShieldCheck size={19} className="green-text" />}
            />
            <div className="security-check">
              <Check size={15} />
              <span>{t('密钥保存在 Windows 凭据管理器')}</span>
            </div>
            <div className="security-check">
              <Check size={15} />
              <span>{t('没有开放任意命令执行')}</span>
            </div>
            <div className="security-check">
              <Check size={15} />
              <span>{t('演示数据与工作区隔离')}</span>
            </div>
            <Button onClick={() => navigate('models')}>{t('打开模型中心')}</Button>
          </section>
          <section className="panel about-panel">
            <img src="/nexus.svg" alt="NEXUS" />
            <h2>NEXUS</h2>
            <p>{t('Your personal AI control center.')}</p>
            <Badge>v0.1.0 · {t('第 3 阶段')}</Badge>
            <div>
              <Info size={14} />
              <span>Tauri 2 · React · Rust</span>
            </div>
            <small>{t('为想法提供空间，为行动连接智能。')}</small>
          </section>
        </aside>
      </div>
    </div>
  )
}
