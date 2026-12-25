import { useI18n } from '../../i18n'
import { useEffect, useRef, useState } from 'react'
import { KeyRound, Play, RefreshCw, ShieldCheck, Square, Settings2 } from 'lucide-react'
import {
  Badge,
  Button,
  EmptyState,
  Modal,
  PageHeader,
  SectionHeading,
  formatTime,
} from '../../components/ui'
import { useModels } from '../../stores/modelStore'
import { useData } from '../../stores/dataStore'
import { useWorkspace } from '../../stores/workspaceStore'
import { modelService, modelError } from '../../services/modelService'
import { desktop } from '../../services/platform'
import type { ModelConfig } from '../../domain/data'
import type { ModelOptions } from '../../domain/models'
import { ModelManager } from './ModelManager'

export default function Models() {
  const t = useI18n()

  const { overview, busy, calling, error, result, refresh, mutate, call, cancel } = useModels()
  const models = useData((s) => s.overview?.models)
  const demo = useWorkspace((s) => s.demo)
  const [prompt, setPrompt] = useState('')
  const [selected, setSelected] = useState<ModelConfig | null>(null)
  const [options, setOptions] = useState<ModelOptions>({
    maxOutputTokens: 1024,
    systemPrompt: '',
    supportsSystem: true,
  })
  const keyRef = useRef<HTMLInputElement>(null)
  useEffect(() => {
    if (demo) return
    void refresh()
  }, [demo, refresh, models])
  useEffect(() => {
    if (demo && calling) void cancel()
  }, [cancel, calling, demo])
  if (demo)
    return (
      <div>
        <PageHeader
          eyebrow={t('模型与连接')}
          title={t('模型中心')}
          description={t('演示视图中已隐藏真实模型信息。')}
        />
        <section className="panel section-space">
          <div className="inline-note">
            <ShieldCheck size={18} />
            <span>
              {t('真实模型名称、服务端点和调用记录在演示视图中隐藏。退出演示视图后可查看。')}
            </span>
          </div>
        </section>
      </div>
    )
  const active = models?.find((m) => m.id === overview?.activeModelId)
  const selectedRuntime = overview?.models.find((m) => m.modelId === selected?.id)
  const current = models?.find((m) => m.id === selected?.id)
  const disabled = !desktop || demo || busy
  function close() {
    if (!busy) {
      if (keyRef.current) keyRef.current.value = ''
      setSelected(null)
    }
  }
  return (
    <div>
      <PageHeader
        eyebrow={t('模型与连接')}
        title={t('模型中心')}
        description={t('安全连接模型，测试能力，查看每一次真实调用。')}
        actions={
          <Button disabled={!desktop || busy} onClick={() => void refresh()}>
            <RefreshCw size={15} />
            {t('刷新状态')}
          </Button>
        }
      />
      <div className="inline-note">
        <ShieldCheck size={18} />
        <span>{t('密钥保存在 Windows 凭据管理器。连接测试会发送简短请求，可能产生费用。')}</span>
      </div>
      <ModelManager />
      <section className="panel section-space">
        <SectionHeading
          title={t('模型工作台')}
          subtitle={t('选择当前模型，配置凭据与文本生成能力')}
        />
        {models?.length ? (
          <div className="data-records">
            {models.map((m) => {
              const runtime = overview?.models.find((r) => r.modelId === m.id)
              return (
                <div className="data-record" key={m.id}>
                  <div>
                    <strong>{m.name}</strong>
                    <small>
                      {m.modelName} · {m.provider}
                    </small>
                    {runtime?.credentialError && (
                      <small className="error-text">{t(modelError(runtime.credentialError))}</small>
                    )}
                  </div>
                  <Badge tone={runtime?.configured ? 'green' : 'neutral'}>
                    {runtime?.configured
                      ? t('凭据已配置')
                      : m.provider === 'custom'
                        ? t('未配置凭据 · 可匿名调用')
                        : t('需要配置凭据')}
                  </Badge>
                  <div className="record-actions">
                    <Button
                      disabled={disabled || !m.enabled || overview?.activeModelId === m.id}
                      onClick={() => void mutate(() => modelService.select(m.id))}
                    >
                      {overview?.activeModelId === m.id ? t('当前模型') : t('设为当前')}
                    </Button>
                    <Button
                      disabled={disabled}
                      onClick={() => {
                        setSelected(m)
                        setOptions(
                          runtime?.options ?? {
                            maxOutputTokens: 1024,
                            systemPrompt: '',
                            supportsSystem: true,
                          },
                        )
                      }}
                    >
                      <Settings2 size={14} />
                      {t('凭据与能力')}
                    </Button>
                  </div>
                </div>
              )
            })}
          </div>
        ) : (
          <EmptyState
            compact
            icon={KeyRound}
            title={t('先添加一个模型')}
            description={t('保存模型配置后，即可设置密钥并开始调用。')}
          />
        )}
        <form
          className="form-stack model-playground"
          onSubmit={(e) => {
            e.preventDefault()
            if (active) void call(active.id, 'generate', prompt)
          }}
        >
          <label>
            {t('提示词')}
            <textarea
              maxLength={16000}
              rows={4}
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              aria-label={t('提示词')}
              placeholder={t('输入要发送给当前模型的内容…')}
              disabled={disabled}
            />
          </label>
          <div className="model-toolbar">
            <span className="muted">{active ? active.name : t('尚未选择当前模型')}</span>
            <div className="record-actions">
              <Button
                type="button"
                disabled={disabled || !active?.enabled}
                onClick={() => active && void call(active.id, 'test', '')}
              >
                {t('测试连接')}
              </Button>
              <Button
                type="submit"
                variant="primary"
                disabled={disabled || !active?.enabled || !prompt.trim()}
              >
                <Play size={14} />
                {calling ? t('正在请求…') : t('发送请求')}
              </Button>
              {calling && (
                <Button type="button" onClick={() => void cancel()}>
                  <Square size={13} />
                  {t('取消请求')}
                </Button>
              )}
            </div>
          </div>
          {error && (
            <p role="alert" className="error-banner">
              {t(modelError(error))}
            </p>
          )}
          {result && (
            <div className="model-result" aria-live="polite">
              <pre>{result.text}</pre>
              <small>
                {result.durationMs} ms · {result.inputTokens ?? t('未知')} /{' '}
                {result.outputTokens ?? t('未知')} Token
              </small>
            </div>
          )}
          <p className="field-hint">
            {t(
              '仅发送当前提示词和已配置的系统提示词。响应只保留在本次界面；调用记录不保存提示词或响应正文。',
            )}
          </p>
        </form>
      </section>
      <section className="panel section-space">
        <SectionHeading
          title={t('最近调用')}
          subtitle={t('最近 100 条真实记录 · 未报告用量时显示未知')}
        />
        {overview?.calls.length ? (
          <div className="data-records call-records">
            {overview.calls.map((c) => (
              <div className="data-record" key={c.id}>
                <div>
                  <strong>{models?.find((m) => m.id === c.modelId)?.name ?? c.modelId}</strong>
                  <small>
                    {formatTime(c.createdAt)} · {c.kind === 'test' ? t('连接测试') : t('文本生成')}
                  </small>
                  {c.errorCode && <small>{t(modelError(c.errorCode))}</small>}
                </div>
                <Badge
                  tone={
                    c.status === 'success' ? 'green' : c.status === 'running' ? 'purple' : 'amber'
                  }
                >
                  {
                    {
                      success: t('成功'),
                      failed: t('失败'),
                      cancelled: t('已取消'),
                      interrupted: t('已中断'),
                      running: t('请求中'),
                    }[c.status]
                  }
                </Badge>
                <span className="mono">
                  {c.inputTokens ?? t('未知')} / {c.outputTokens ?? t('未知')} Token ·{' '}
                  {c.durationMs ?? '—'} ms
                </span>
              </div>
            ))}
          </div>
        ) : (
          <EmptyState
            compact
            icon={Play}
            title={t('还没有调用记录')}
            description={t('测试连接或发送请求后，这里会展示真实状态和服务报告的用量。')}
          />
        )}
      </section>
      <Modal open={!!selected} onClose={close} title={t('凭据与能力')} subtitle={selected?.name}>
        {current && (
          <div className="form-stack">
            <p className="field-hint">{current.baseUrl}</p>
            <form
              onSubmit={async (e) => {
                e.preventDefault()
                const key = keyRef.current
                if (!key) return
                const secret = key.value
                key.value = ''
                await mutate(() => modelService.credential(current.id, current.version, secret))
              }}
            >
              <label>
                API Key
                <input
                  ref={keyRef}
                  type="password"
                  required
                  maxLength={2560}
                  autoComplete="off"
                  spellCheck={false}
                  disabled={busy}
                  placeholder={t('仅写入系统凭据管理器')}
                />
              </label>
              <div className="record-actions section-space">
                <Button type="submit" disabled={busy}>
                  {t('保存密钥')}
                </Button>
                <Button
                  type="button"
                  disabled={busy || !current.credentialRef}
                  onClick={() =>
                    void mutate(() => modelService.removeCredential(current.id, current.version))
                  }
                >
                  {t('移除当前密钥')}
                </Button>
                <Badge>{selectedRuntime?.configured ? t('凭据已配置') : t('未配置凭据')}</Badge>
              </div>
            </form>
            <p className="field-hint">
              {t(
                '凭据不随数据库备份导出。更换端点后需重新设置；移除只删除当前引用，旧版本由 Windows 凭据管理器管理。',
              )}
            </p>
            <form
              className="form-stack"
              onSubmit={async (e) => {
                e.preventDefault()
                await mutate(() => modelService.options(current.id, current.version, options))
              }}
            >
              <label>
                {t('最大输出 Token')}
                <input
                  type="number"
                  min={1}
                  max={32768}
                  required
                  value={options.maxOutputTokens}
                  onChange={(e) =>
                    setOptions({ ...options, maxOutputTokens: Number(e.target.value) })
                  }
                />
              </label>
              <label className="checkbox-label">
                <input
                  type="checkbox"
                  checked={options.supportsSystem}
                  onChange={(e) => setOptions({ ...options, supportsSystem: e.target.checked })}
                />
                {t('支持系统提示词')}
              </label>
              <label>
                {t('系统提示词')}
                <textarea
                  maxLength={8000}
                  aria-label={t('系统提示词')}
                  disabled={!options.supportsSystem}
                  value={options.systemPrompt}
                  onChange={(e) => setOptions({ ...options, systemPrompt: e.target.value })}
                />
              </label>
              <p className="field-hint">
                {t('当前支持文本输入输出。能力由你根据服务设置；不支持的参数会显示服务错误。')}
              </p>
              {error && (
                <p role="alert" className="error-banner">
                  {t(modelError(error))}
                </p>
              )}
              <div className="modal-footer">
                <Button disabled={busy} type="button" onClick={close}>
                  {t('关闭')}
                </Button>
                <Button variant="primary" disabled={busy} type="submit">
                  {t('保存能力设置')}
                </Button>
              </div>
            </form>
          </div>
        )}
      </Modal>
    </div>
  )
}
