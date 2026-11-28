import { useEffect, useState } from 'react'
import type { BackupInfo } from '../../domain/data'
import { dataService } from '../../services/dataService'
import { useData, errorMessage } from '../../stores/dataStore'
import { useWorkspace } from '../../stores/workspaceStore'
import { Badge, Button, Modal, SectionHeading, formatTime } from '../../components/ui'

export function BackupPanel({ recovery = false }: { recovery?: boolean }) {
  const { overview, refresh } = useData()
  const saving = useWorkspace((s) => s.saving)
  const [items, setItems] = useState<BackupInfo[]>([])
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [selected, setSelected] = useState<BackupInfo | null>(null)
  const [confirmation, setConfirmation] = useState('')
  async function list() {
    setItems(await (recovery ? dataService.recoveryList() : dataService.backups()))
  }
  async function run(operation: () => Promise<unknown>, success: string) {
    if (busy) return
    setBusy(true)
    setError('')
    setMessage('')
    try {
      await operation()
      setMessage(success)
      await list()
      if (!recovery) await refresh()
    } catch (cause) {
      setError(errorMessage(cause))
    } finally {
      setBusy(false)
    }
  }
  useEffect(() => {
    let active = true
    ;(recovery ? dataService.recoveryList() : dataService.backups())
      .then((data) => {
        if (active) setItems(data)
      })
      .catch((cause) => {
        if (active) setError(errorMessage(cause))
      })
    return () => {
      active = false
    }
  }, [recovery])
  return (
    <section className="backup-panel section-space">
      <SectionHeading
        title={recovery ? '从本地备份恢复工作区' : '数据库备份与恢复'}
        subtitle={
          recovery ? '损坏原文件会保存在恢复保护目录中' : '一致性备份 · 恢复前自动保护当前数据库'
        }
      />
      <div className="record-actions">
        {!recovery && (
          <Button
            disabled={busy || saving}
            onClick={() => void run(dataService.createBackup, '完整备份已创建并校验')}
          >
            立即备份
          </Button>
        )}
        <Button disabled={busy} onClick={() => void run(list, '备份列表已刷新')}>
          刷新备份
        </Button>
        {!recovery && (
          <Button
            disabled={busy}
            onClick={() =>
              void run(dataService.integrity, '数据库结构、外键与工作区完整性检查通过')
            }
          >
            检查完整性
          </Button>
        )}
      </div>
      {!recovery && (
        <div className="setting-row">
          <div>
            <strong>每日自动备份</strong>
            <p>启用后，在启动或写入时检查；每个 UTC 日保留一份一致备份。</p>
          </div>
          <Button
            disabled={busy}
            onClick={() =>
              void run(
                () => dataService.autoBackup(!overview?.database.autoBackup),
                '自动备份设置已保存',
              )
            }
          >
            {overview?.database.autoBackup ? '关闭自动备份' : '开启自动备份'}
          </Button>
        </div>
      )}
      {busy && <p role="status">正在处理数据库，请稍候…</p>}
      {message && (
        <p role="status" className="field-hint">
          {message}
        </p>
      )}
      {error && (
        <p role="alert" className="error-banner">
          {error}
        </p>
      )}
      {overview?.database.warning && !recovery && (
        <p className="warning-banner">{overview.database.warning}</p>
      )}
      <div className="backup-list">
        {items.length ? (
          items.map((item) => (
            <div className="backup-row" key={item.id}>
              <div>
                <strong>{item.createdAt ? formatTime(item.createdAt) : '时间不可用'}</strong>
                <small>
                  {item.kind} · {(item.bytes / 1024).toFixed(1)} KB
                </small>
                <code title={item.id}>{item.id}</code>
              </div>
              <Badge tone={item.valid ? 'green' : 'red'}>
                {item.valid ? '校验通过' : '无效文件'}
              </Badge>
              <Button
                disabled={busy || saving || !item.valid}
                aria-label={`恢复 ${item.id}`}
                onClick={() => {
                  setSelected(item)
                  setConfirmation('')
                  setError('')
                }}
              >
                恢复
              </Button>
            </div>
          ))
        ) : (
          <p className="field-hint">尚无备份。备份只存放于应用数据目录的 backups 文件夹。</p>
        )}
      </div>
      <Modal
        open={!!selected}
        onClose={() => {
          if (!busy) setSelected(null)
        }}
        title="确认恢复数据库"
        subtitle="恢复会替换当前所有本地业务数据。确认前请核对备份时间。"
      >
        <form
          className="form-stack"
          onSubmit={async (e) => {
            e.preventDefault()
            if (!selected || busy || saving) return
            setBusy(true)
            setError('')
            try {
              if (recovery) await dataService.recoveryRestore(selected.id, confirmation)
              else await dataService.restore(selected.id, confirmation)
              window.location.reload()
            } catch (cause) {
              setError(errorMessage(cause))
              setBusy(false)
            }
          }}
        >
          <p className="field-hint">{selected?.id}</p>
          <p>当前数据会先被保护；恢复完成后自动重新载入工作区。</p>
          <label>
            输入 RESTORE 确认
            <input
              value={confirmation}
              onChange={(e) => setConfirmation(e.target.value)}
              autoComplete="off"
            />
          </label>
          {error && (
            <p role="alert" className="error-banner">
              {error}
            </p>
          )}
          <div className="modal-footer">
            <Button type="button" disabled={busy} onClick={() => setSelected(null)}>
              取消
            </Button>
            <Button
              type="submit"
              variant="danger"
              disabled={busy || saving || confirmation !== 'RESTORE'}
            >
              {busy ? '正在恢复…' : '确认恢复'}
            </Button>
          </div>
        </form>
      </Modal>
    </section>
  )
}
