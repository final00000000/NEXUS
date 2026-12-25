import { useI18n } from '../../i18n'
import { useState } from 'react'
import { Boxes, Plus } from 'lucide-react'
import type { ModelConfig, ModelInput } from '../../domain/data'
import { dataService } from '../../services/dataService'
import { desktop } from '../../services/platform'
import { useData } from '../../stores/dataStore'
import { useWorkspace } from '../../stores/workspaceStore'
import { Badge, Button, EmptyState, Modal, SectionHeading } from '../../components/ui'
import { DataStatus } from '../../components/DataStatus'

const blank: ModelInput = {
  name: '',
  provider: 'openai',
  baseUrl: '',
  modelName: '',
  enabled: true,
}
export function ModelManager() {
  const t = useI18n()

  const models = useData((s) => s.overview?.models)
  const busy = useData((s) => s.busy)
  const mutate = useData((s) => s.mutate)
  const mutationError = useData((s) => s.mutationError)
  const clearMutationError = useData((s) => s.clearMutationError)
  const demo = useWorkspace((s) => s.demo)
  const [form, setForm] = useState<ModelInput | null>(null)
  const [removing, setRemoving] = useState<ModelConfig | null>(null)
  function edit(model: ModelConfig) {
    clearMutationError()
    const { id, version, name, provider, baseUrl, modelName, enabled } = model
    setForm({ id, version, name, provider, baseUrl, modelName, enabled })
  }
  function addModel() {
    clearMutationError()
    setForm({ ...blank })
  }
  function removeModel(model: ModelConfig) {
    clearMutationError()
    setRemoving(model)
  }
  return (
    <section className="panel section-space">
      <SectionHeading
        title={t('已配置模型')}
        subtitle={t('本地配置 · Gemini 与 OpenAI 兼容协议')}
        action={
          <Button disabled={!desktop || demo} onClick={addModel}>
            <Plus size={15} />
            {t('添加模型')}
          </Button>
        }
      />
      <DataStatus />
      {models?.length ? (
        <div className="data-records">
          {models.map((model) => (
            <div className="data-record" key={model.id}>
              <div>
                <strong>{model.name}</strong>
                <small>
                  {model.provider} · {model.modelName}
                </small>
                <code>{model.baseUrl}</code>
              </div>
              <Badge>{model.enabled ? t('已启用') : t('已禁用')}</Badge>
              <div className="record-actions">
                <Button disabled={demo} onClick={() => edit(model)}>
                  {t('编辑')} {model.name}
                </Button>
                <Button disabled={demo || busy} variant="ghost" onClick={() => removeModel(model)}>
                  {t('删除')} {model.name}
                </Button>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <EmptyState
          compact
          icon={Boxes}
          title={t('还没有模型配置')}
          description={t('添加模型名称、协议和端点，再在模型工作台配置凭据。')}
        />
      )}
      <Modal
        open={!!form}
        onClose={() => {
          if (!busy) setForm(null)
        }}
        title={form?.id ? t('编辑模型配置') : t('添加模型配置')}
        subtitle={t('仅保存非敏感配置，请勿在任何字段填写密钥。')}
      >
        {form && (
          <form
            className="form-stack"
            onSubmit={async (e) => {
              e.preventDefault()
              if (await mutate(() => dataService.saveModel(form), t('模型配置已保存到 SQLite')))
                setForm(null)
            }}
          >
            <label>
              {t('配置名称')}
              <input
                required
                maxLength={80}
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
              />
            </label>
            <label>
              {t('服务协议')}
              <select
                value={form.provider}
                onChange={(e) =>
                  setForm({ ...form, provider: e.target.value as ModelInput['provider'] })
                }
              >
                <option value="openai">{t('OpenAI 兼容协议')}</option>
                <option value="gemini">Gemini</option>
                <option value="custom">{t('自定义 · OpenAI 兼容')}</option>
              </select>
            </label>
            <label>
              Base URL
              <input
                required
                type="url"
                maxLength={2048}
                placeholder="https://your-service.example/v1"
                value={form.baseUrl}
                onChange={(e) => setForm({ ...form, baseUrl: e.target.value })}
              />
            </label>
            <label>
              {t('模型标识')}
              <input
                required
                maxLength={120}
                value={form.modelName}
                onChange={(e) => setForm({ ...form, modelName: e.target.value })}
              />
            </label>
            <label className="checkbox-label">
              <input
                type="checkbox"
                checked={form.enabled}
                onChange={(e) => setForm({ ...form, enabled: e.target.checked })}
              />
              {t('启用此配置')}
            </label>
            {mutationError && (
              <p role="alert" className="error-banner">
                {t(mutationError)}
              </p>
            )}
            <div className="modal-footer">
              <Button type="button" disabled={busy} onClick={() => setForm(null)}>
                {t('取消')}
              </Button>
              <Button variant="primary" disabled={busy} type="submit">
                {busy ? t('保存中…') : t('保存模型')}
              </Button>
            </div>
          </form>
        )}
      </Modal>
      <Modal
        open={!!removing}
        onClose={() => setRemoving(null)}
        title={t('删除模型配置')}
        subtitle={t('确认删除「{0}」？被 Agent 或调用历史引用的配置将受到保护。', [
          removing?.name ?? '',
        ])}
      >
        {mutationError && (
          <div className="modal-body">
            <p role="alert" className="error-banner">
              {t(mutationError)}
            </p>
          </div>
        )}
        <div className="modal-footer">
          <Button onClick={() => setRemoving(null)}>{t('取消')}</Button>
          <Button
            variant="danger"
            disabled={busy}
            onClick={async () => {
              if (
                removing &&
                (await mutate(
                  () => dataService.deleteModel(removing.id, removing.version),
                  t('模型配置已删除'),
                ))
              )
                setRemoving(null)
            }}
          >
            {t('确认删除模型')}
          </Button>
        </div>
      </Modal>
    </section>
  )
}
