import { useMemo, useState } from 'react'
import { Activity, BarChart3, CheckCircle2, Clock3, Zap } from 'lucide-react'
import { useWorkspace } from '../../stores/workspaceStore'
import { activitySeries } from '../../domain/workspace'
import { demoUsage } from '../../data/demo'
import TrendChart from '../../components/TrendChart'
import { Badge, EmptyState, PageHeader, SectionHeading } from '../../components/ui'
export default function Analytics() {
  const { snapshot, demo } = useWorkspace()
  const [days, setDays] = useState(7)
  const series = useMemo(() => activitySeries(snapshot, days), [snapshot, days])
  const labels = useMemo(() => series.map((d) => d.label), [series])
  const values = useMemo(
    () =>
      demo
        ? Array.from({ length: days }, (_, i) => demoUsage[i % demoUsage.length])
        : series.map((d) => d.value),
    [demo, days, series],
  )
  const secondary = useMemo(
    () => (demo ? values.map((v) => Math.round(v * 0.42)) : undefined),
    [demo, values],
  )
  const inputValues = useMemo(
    () => (demo ? values.map((value, index) => value - (secondary?.[index] ?? 0)) : values),
    [demo, values, secondary],
  )
  const stats = [
    {
      label: 'TOKEN 使用',
      value: demo ? `${values.reduce((sum, value) => sum + value, 0).toFixed(1)}k` : '0',
      caption: demo ? '示例 · 累计输入与输出' : '尚无模型调用',
      icon: Zap,
    },
    {
      label: 'API 成功率',
      value: demo ? '99.2%' : '—',
      caption: demo ? '示例 · 124 次请求' : '无请求，无法计算',
      icon: CheckCircle2,
    },
    {
      label: '平均执行耗时',
      value: demo ? '4.8s' : '—',
      caption: demo ? '示例 · 已完成任务' : '尚无执行记录',
      icon: Clock3,
    },
    {
      label: '本地活动',
      value: String(series.reduce((sum, item) => sum + item.value, 0)),
      caption: `真实 · 近 ${days} 天`,
      icon: Activity,
    },
  ]
  return (
    <div>
      <PageHeader
        eyebrow="UNDERSTAND YOUR AI WORKSPACE"
        title="Analytics"
        description="看见每次调用的价值，理解你的工作节奏。"
        actions={
          <div className="segmented">
            {[7, 30].map((value) => (
              <button
                key={value}
                className={days === value ? 'selected' : ''}
                onClick={() => setDays(value)}
              >
                近 {value} 天
              </button>
            ))}
          </div>
        }
      />
      <div className="analytics-metrics">
        {stats.map((stat, i) => (
          <div className="panel analytics-metric" key={stat.label}>
            <div>
              <span>{stat.label}</span>
              <stat.icon size={17} />
            </div>
            <strong>{stat.value}</strong>
            <small>{stat.caption}</small>
            {demo && i < 3 && <Badge tone="amber">示例</Badge>}
          </div>
        ))}
      </div>
      <section className="panel analytics-chart">
        <SectionHeading
          title={demo ? 'Token 用量趋势 · 示例' : '本地活动趋势'}
          subtitle={demo ? '演示曲线，不计入真实统计' : '根据真实工作区操作记录生成'}
          action={<Badge>{days} 天</Badge>}
        />
        <TrendChart
          labels={labels}
          values={inputValues}
          secondary={secondary}
          label={demo ? '示例 · 输入 Token (k)' : '本地活动'}
        />
      </section>
      <div className="two-columns section-space">
        <section className="panel">
          <SectionHeading
            title="模型使用排行"
            subtitle={demo ? '独立演示数据' : '依据真实调用聚合'}
          />
          {demo ? (
            <div className="ranking">
              {[
                { name: 'Gemini · 示例', value: 58, color: 'blue' },
                { name: 'OpenAI compatible · 示例', value: 32, color: 'purple' },
                { name: 'Custom · 示例', value: 10, color: 'green' },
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
          ) : (
            <EmptyState
              compact
              icon={BarChart3}
              title="还没有模型用量"
              description="真实模型接入后，这里会展示调用分布。"
            />
          )}
        </section>
        <section className="panel">
          <SectionHeading title="数据来源" subtitle="每个指标都有明确的来源" />
          <div className="data-source-row">
            <span>工作区活动</span>
            <Badge tone="green">真实本地数据</Badge>
          </div>
          <div className="data-source-row">
            <span>模型调用与 Token</span>
            <Badge tone={demo ? 'amber' : 'neutral'}>{demo ? '示例数据' : '尚未接入'}</Badge>
          </div>
          <div className="data-source-row">
            <span>Agent 执行耗时</span>
            <Badge tone={demo ? 'amber' : 'neutral'}>{demo ? '示例数据' : '尚未接入'}</Badge>
          </div>
          <p className="data-source-note">
            未发生的调用不会填充虚构统计。无请求时，成功率和平均耗时显示为“—”。
          </p>
        </section>
      </div>
    </div>
  )
}
