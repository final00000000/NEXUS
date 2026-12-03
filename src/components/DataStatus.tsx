import { useI18n } from '../i18n'
import { desktop } from '../services/platform'
import { useData } from '../stores/dataStore'
import { Button } from './ui'

export function DataStatus() {
  const t = useI18n()

  const { loading, error, refresh } = useData()
  if (!desktop)
    return (
      <div className="inline-note">
        {t('浏览器布局预览 · 模型、Agent、会话与 SQLite 备份请在桌面版管理。')}
      </div>
    )
  if (error)
    return (
      <div role="alert" className="error-banner">
        <span>{t(error)}</span>
        <Button onClick={() => void refresh()}>{t('刷新数据')}</Button>
      </div>
    )
  return loading ? (
    <div role="status" className="inline-note">
      {t('正在读取本地数据…')}
    </div>
  ) : null
}
