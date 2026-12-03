import { useI18n } from '../i18n'
import { useEffect, useRef } from 'react'
import * as echarts from 'echarts/core'
import { LineChart } from 'echarts/charts'
import { GridComponent, TooltipComponent } from 'echarts/components'
import { CanvasRenderer } from 'echarts/renderers'
import { useWorkspace } from '../stores/workspaceStore'
echarts.use([LineChart, GridComponent, TooltipComponent, CanvasRenderer])
export default function TrendChart({
  labels,
  values,
  secondary,
  label = '本地活动',
  secondaryLabel = '输出 Token',
}: {
  labels: string[]
  values: number[]
  secondary?: number[]
  label?: string
  secondaryLabel?: string
}) {
  const t = useI18n()

  const ref = useRef<HTMLDivElement>(null)
  const theme = useWorkspace((s) => s.snapshot.preferences.theme)
  const reduced = useWorkspace((s) => s.snapshot.preferences.reducedMotion)
  useEffect(() => {
    if (!ref.current) return
    const chart = echarts.init(ref.current)
    const color = theme === 'dark' ? '#a1a3b1' : '#626174'
    const grid = theme === 'dark' ? '#262730' : '#e7e6ee'
    chart.setOption({
      animation: !reduced && !window.matchMedia('(prefers-reduced-motion: reduce)').matches,
      animationDuration: 450,
      grid: { top: 18, right: 12, bottom: 26, left: 32 },
      tooltip: {
        trigger: 'axis',
        backgroundColor: theme === 'dark' ? '#20212a' : '#fff',
        borderColor: grid,
        textStyle: { color: theme === 'dark' ? '#e4e4ec' : '#222' },
      },
      xAxis: {
        type: 'category',
        data: labels,
        boundaryGap: false,
        axisLine: { show: false },
        axisTick: { show: false },
        axisLabel: { color, fontSize: 12, margin: 13 },
      },
      yAxis: {
        type: 'value',
        minInterval: 1,
        splitNumber: 3,
        axisLabel: { color, fontSize: 12 },
        splitLine: { lineStyle: { color, opacity: 0.12, type: 'dashed' } },
      },
      series: [
        {
          name: t(label),
          type: 'line',
          smooth: 0.35,
          data: values,
          symbol: 'circle',
          showSymbol: false,
          symbolSize: 7,
          lineStyle: { color: '#a293e8', width: 2.5 },
          itemStyle: { color: '#a293e8' },
          areaStyle: {
            color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [
              { offset: 0, color: 'rgba(146,127,224,0.22)' },
              { offset: 1, color: 'rgba(146,127,224,0)' },
            ]),
          },
        },
        ...(secondary
          ? [
              {
                name: t(secondaryLabel),
                type: 'line',
                smooth: 0.35,
                data: secondary,
                showSymbol: false,
                lineStyle: { color: '#65bba6', width: 2, type: 'dashed' },
                itemStyle: { color: '#65bba6' },
              },
            ]
          : []),
      ],
    })
    const observer = new ResizeObserver(() => chart.resize())
    observer.observe(ref.current)
    return () => {
      observer.disconnect()
      chart.dispose()
    }
  }, [labels, values, secondary, label, secondaryLabel, theme, reduced, t])
  return (
    <div
      ref={ref}
      className="trend-chart"
      role="img"
      aria-label={t('{0}趋势图：{1}', [
        label,
        labels.map((day, i) => `${day} ${values[i]}`).join('，'),
      ])}
    />
  )
}
