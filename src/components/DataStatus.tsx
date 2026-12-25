import { useI18n } from '../i18n'
import { desktop } from '../services/platform'
import { useData } from '../stores/dataStore'
import { useExecution } from '../stores/executionStore'
import { Button } from './ui'

export function DataStatus() {
  const t = useI18n()
  const loading = useData((s) => s.loading)
  const error = useData((s) => s.error)
  const hasOverview = useData((s) => s.overview !== null)
  const overviewDays = useData((s) => s.overviewDays)
  const days = useData((s) => s.days)
  const refresh = useData((s) => s.refresh)
  const executionError = useExecution((s) => s.refreshError)
  const executionLoading = useExecution((s) => s.refreshing)
  const refreshExecution = useExecution((s) => s.refresh)
  if (!desktop)
    return (
      <div className="inline-note">
        {t('浏览器布局预览 · 模型、Agent、会话与 SQLite 备份请在桌面版管理。')}
      </div>
    )
  return (
    <>
      {error && !loading && (
        <div role="alert" className="error-banner">
          <span>{t(error)}</span>
          <Button onClick={() => void refresh()}>{t('刷新数据')}</Button>
        </div>
      )}
      {executionLoading && (
        <div role="status" className="inline-note" aria-live="polite">
          {t('正在刷新运行状态…')}
        </div>
      )}
      {!executionLoading && executionError && (
        <div role="alert" className="error-banner">
          <span>{t(executionError)}</span>
          <Button disabled={executionLoading} onClick={() => void refreshExecution()}>
            {t('刷新运行状态')}
          </Button>
        </div>
      )}
      {!executionLoading && !executionError && loading && (
        <div role="status" className="inline-note" aria-live="polite">
          {t(hasOverview && overviewDays === days ? '正在更新本地数据…' : '正在读取本地数据…')}
        </div>
      )}
    </>
  )
}
