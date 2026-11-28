import { desktop } from '../services/platform'
import { useData } from '../stores/dataStore'
import { Button } from './ui'

export function DataStatus() {
  const { loading, error, refresh } = useData()
  if (!desktop)
    return (
      <div className="inline-note">
        浏览器布局预览 · 模型、Agent、会话与 SQLite 备份请在桌面版管理。
      </div>
    )
  if (error)
    return (
      <div role="alert" className="error-banner">
        <span>{error}</span>
        <Button onClick={() => void refresh()}>刷新数据</Button>
      </div>
    )
  return loading ? (
    <div role="status" className="inline-note">
      正在读取本地数据…
    </div>
  ) : null
}
