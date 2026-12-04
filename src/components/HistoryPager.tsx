import { useI18n } from '../i18n'
import { Button } from './ui'
export interface HistoryNavigation {
  available: boolean
  page: number
  loading: boolean
  error: string
  hasNext: boolean
  next(): void
  previous(): void
  latest(): void
  refresh(): void
}
export function HistoryPager({ history }: { history: HistoryNavigation }) {
  const t = useI18n()
  return (
    <div className="history-navigation">
      {history.error && (
        <p role="alert" className="form-error">
          {t(history.error)} <Button onClick={history.refresh}>{t('重试')}</Button>
        </p>
      )}
      <nav className="record-actions" aria-label={t('执行历史分页')}>
        <span role="status">
          {history.loading ? t('正在读取历史…') : t('第 {0} 页 · 每页最多 50 条', [history.page])}
        </span>
        <Button disabled={history.page === 1 || history.loading} onClick={history.previous}>
          {t('上一页')}
        </Button>
        <Button disabled={!history.hasNext || history.loading} onClick={history.next}>
          {t('下一页')}
        </Button>
        <Button disabled={history.loading || !history.available} onClick={history.latest}>
          {t('返回最新')}
        </Button>
      </nav>
    </div>
  )
}
