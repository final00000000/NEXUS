import { useI18n } from '../../i18n'
import { useEffect, useMemo, useState } from 'react'
import { Activity, BarChart3, CheckCircle2, Clock3, Zap } from 'lucide-react'
import { useWorkspace } from '../../stores/workspaceStore'
import { useData } from '../../stores/dataStore'
import { executionService } from '../../services/executionService'
import { watchRuntime } from '../../services/runtimeService'
import { errorMessage } from '../../stores/dataStore'
import { desktop } from '../../services/platform'
import type { ExecutionContract } from '../../domain/execution'
import { DataStatus } from '../../components/DataStatus'
import { activitySeries } from '../../domain/workspace'
import { demoUsage } from '../../data/demo'
import TrendChart from '../../components/TrendChart'
import { Badge, EmptyState, PageHeader, SectionHeading } from '../../components/ui'
export default function Analytics() {
  const t = useI18n()

  const { snapshot, demo } = useWorkspace()
  const [days, setDays] = useState<7 | 30>(7)
  const { overview, refresh } = useData()
  const usage = overview?.analytics
  useEffect(() => {
    void refresh(days)
  }, [days, refresh])
  const series = useMemo(() => activitySeries(snapshot, days), [snapshot, days])
  const labels = useMemo(
    () => (demo ? series.map((d) => d.label) : (usage?.trend.map((d) => d.date.slice(5)) ?? [])),
    [demo, series, usage],
  )
  const values = useMemo(
    () =>
      demo
        ? Array.from({ length: days }, (_, i) => demoUsage[i % demoUsage.length])
        : (usage?.trend.map((d) => d.inputTokens) ?? []),
    [demo, days, usage],
  )
  const secondary = useMemo(
    () =>
      demo ? values.map((v) => Math.round(v * 0.42)) : usage?.trend.map((d) => d.outputTokens),
    [demo, values, usage],
  )
  const inputValues = useMemo(
    () => (demo ? values.map((value, index) => value - (secondary?.[index] ?? 0)) : values),
    [demo, values, secondary],
  )
  const stats = [
    {
      label: t('TOKEN 使用'),
      value: demo
        ? `${values.reduce((sum, value) => sum + value, 0).toFixed(1)}k`
        : String((usage?.inputTokens ?? 0) + (usage?.outputTokens ?? 0)),
      caption: demo
        ? t('示例 · 累计输入与输出')
        : t('{0} 次真实调用 · UTC 日期', [usage?.calls ?? 0]),
      icon: Zap,
    },
    {
      label: t('API 成功率'),
      value: demo ? '99.2%' : usage?.successRate == null ? '—' : `${usage.successRate.toFixed(1)}%`,
      caption: demo
        ? t('示例 · 124 次请求')
        : usage?.calls
          ? t('基于实际调用记录')
          : t('无请求，无法计算'),
      icon: CheckCircle2,
    },
    {
      label: t('平均调用耗时'),
      value: demo
        ? '4.8s'
        : usage?.averageDurationMs == null
          ? '—'
          : `${(usage.averageDurationMs / 1000).toFixed(2)}s`,
      caption: demo ? t('示例 · 调用时长') : t('依据模型调用记录'),
      icon: Clock3,
    },
    {
      label: t('本地活动'),
      value: String(series.reduce((sum, item) => sum + item.value, 0)),
      caption: t('真实 · 近 {0} 天', [days]),
      icon: Activity,
    },
  ]
  return (
    <div>
      <PageHeader
        eyebrow={t('UNDERSTAND YOUR AI WORKSPACE')}
        title={t('Analytics')}
        description={t('看见每次调用的价值，理解你的工作节奏。')}
        actions={
          <div className="segmented">
            {([7, 30] as const).map((value) => (
              <button
                key={value}
                className={days === value ? 'selected' : ''}
                onClick={() => setDays(value)}
              >
                {t('近')}
                {value} {t('天')}
              </button>
            ))}
          </div>
        }
      />
      <DataStatus />
      {!!usage?.unreportedCalls && !demo && (
        <p className="inline-note">
          {t('有 {0} 次调用未报告完整用量；Token 合计仅包含已报告数量。', [usage.unreportedCalls])}
        </p>
      )}
      <div className="analytics-metrics">
        {stats.map((stat, i) => (
          <div className="panel analytics-metric" key={stat.label}>
            <div>
              <span>{stat.label}</span>
              <stat.icon size={17} />
            </div>
            <strong>{stat.value}</strong>
            <small>{stat.caption}</small>
            {demo && i < 3 && <Badge tone="amber">{t('示例')}</Badge>}
          </div>
        ))}
      </div>
      <section className="panel analytics-chart">
        <SectionHeading
          title={demo ? t('Token 用量趋势 · 示例') : t('Token 用量趋势')}
          subtitle={
            demo ? t('演示曲线，不计入真实统计') : t('SQLite token_usage · 按 UTC 日期聚合')
          }
          action={
            <Badge>
              {days} {t('天')}
            </Badge>
          }
        />
        <TrendChart
          labels={labels}
          values={inputValues}
          secondary={secondary}
          secondaryLabel={demo ? t('示例 · 输出 Token (k)') : t('输出 Token')}
          label={demo ? t('示例 · 输入 Token (k)') : t('输入 Token')}
        />
      </section>
      <div className="two-columns section-space">
        <section className="panel">
          <SectionHeading
            title={t('模型使用排行')}
            subtitle={demo ? t('独立演示数据') : t('依据真实调用聚合')}
          />
          {demo ? (
            <div className="ranking">
              {[
                { name: t('Gemini · 示例'), value: 58, color: 'blue' },
                { name: t('OpenAI compatible · 示例'), value: 32, color: 'purple' },
                { name: t('Custom · 示例'), value: 10, color: 'green' },
              ].map((item, i) => (
                <div className="ranking-row" key={item.name}>
                  <span className="rank-number">0{i + 1}</span>
                  <div>
                    <span>
                      {item.name}
                      <strong>{item.value}%</strong>
                    </span>
                    <div className="rank-track">
                      <i className={item.color} style={{ width: `${item.value}%` }} />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          ) : usage?.ranking.length ? (
            <div className="data-records">
              {usage.ranking.map((model, index) => (
                <div className="data-record" key={model.id}>
                  <span className="rank-number">{index + 1}</span>
                  <div>
                    <strong>{model.name}</strong>
                    <small>
                      {model.calls} {t('次调用')}
                    </small>
                  </div>
                  <Badge>{model.tokens} tokens</Badge>
                </div>
              ))}
            </div>
          ) : (
            <EmptyState
              compact
              icon={BarChart3}
              title={t('还没有模型用量')}
              description={t('真实模型接入后，这里会展示调用分布。')}
            />
          )}
        </section>
        <section className="panel">
          <SectionHeading title={t('数据来源')} subtitle={t('每个指标都有明确的来源')} />
          <div className="data-source-row">
            <span>{t('工作区活动')}</span>
            <Badge tone="green">{t('真实本地数据')}</Badge>
          </div>
          <div className="data-source-row">
            <span>{t('模型调用与 Token')}</span>
            <Badge tone={demo ? 'amber' : 'neutral'}>
              {demo ? t('示例数据') : t('SQLite 真实聚合')}
            </Badge>
          </div>
          <div className="data-source-row">
            <span>{t('Agent 执行耗时')}</span>
            <Badge tone={demo ? 'amber' : 'neutral'}>
              {demo ? t('示例数据') : t('SQLite 真实聚合')}
            </Badge>
          </div>
          <p className="data-source-note">
            {t('未发生的调用不会填充虚构统计。无请求时，成功率和平均耗时显示为“—”。')}
          </p>
        </section>
      </div>
      {!demo && <ExecutionStatistics days={days} />}
    </div>
  )
}

function ExecutionStatistics({ days }: { days: 7 | 30 }) {
  const t = useI18n()
  const [data, setData] = useState<ExecutionContract['statistics'][1] | null>(null)
  const [error, setError] = useState('')
  useEffect(() => {
    if (!desktop) return
    setData(null)
    return watchRuntime({
      kinds: ['changed', 'recordError', 'restored'],
      read: () => executionService.statistics(days),
      onData: (value) => {
        setData(value)
        setError('')
      },
      onError: (e) => setError(errorMessage(e)),
    })
  }, [days])
  return (
    <section className="panel section-space runtime-history">
      <SectionHeading
        title={t('进程执行统计')}
        subtitle={t('实际终端和 CLI 执行记录 · 近 {0} 个 UTC 日期', [days])}
      />
      {error ? (
        <p role="alert" className="error-banner">
          {t(error)}
        </p>
      ) : (
        <div className="runtime-toolbar">
          <span>{t('已结束 {0} 次', [data?.completed ?? 0])}</span>
          <span>{t('成功 {0} 次', [data?.succeeded ?? 0])}</span>
          <span>
            {t('平均耗时')}：
            {data?.averageDurationMs == null
              ? '—'
              : `${(data.averageDurationMs / 1000).toFixed(2)} s`}
          </span>
        </div>
      )}
    </section>
  )
}
