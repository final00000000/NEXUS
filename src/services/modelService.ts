import { modelRepository as repository } from '../repositories/modelRepository'
import type { ModelOptions } from '../domain/models'
export const modelService = {
  overview: () => repository.request('overview', undefined),
  select: (modelId: string) => repository.request('select', { modelId }),
  options: (modelId: string, version: number, options: ModelOptions) =>
    repository.request('saveOptions', { modelId, version, options }),
  credential: (modelId: string, version: number, secret: string) =>
    repository.request('setCredential', { modelId, version, secret }),
  removeCredential: (modelId: string, version: number) =>
    repository.request('deleteCredential', { modelId, version }),
  call: repository.call,
  cancel: repository.cancel,
}
const errors: Record<string, string> = {
  MODEL_BUSY: '模型操作正在进行，请等待结束或取消当前调用。',
  MODEL_DISABLED: '此模型已禁用，请先启用配置。',
  MODEL_NOT_FOUND: '模型不存在，请刷新配置。',
  MODEL_CONFLICT: '配置已变更，请关闭面板后重新打开。',
  MODEL_URL: '端点必须使用 HTTPS；仅本机回环地址允许 HTTP。请勿填写账号、查询参数或片段。',
  MODEL_NAME: 'Gemini 模型标识只能包含字母、数字、点、短横线和下划线。',
  MODEL_INPUT: '请输入 1–16000 个字符的提示词。',
  MODEL_OPTIONS: '输出上限需为 1–32768，系统提示词最多 8000 字符。',
  MODEL_TIMEOUT: '请求超时，未自动重试。服务端可能已产生用量。',
  MODEL_NETWORK: '网络连接失败，请检查端点、网络和系统证书。',
  MODEL_CANCELLED: '请求已取消。服务端可能继续处理并产生用量。',
  MODEL_INTERRUPTED: '应用退出时调用尚未结束，未自动重发。',
  MODEL_IDLE: '当前没有可取消的请求。',
  MODEL_EMPTY: '服务未返回文本，可能触发了内容限制或仅返回推理结果。',
  MODEL_RESPONSE: '服务响应不是受支持的 JSON 格式。',
  MODEL_RESPONSE_LIMIT: '服务响应超过 2 MB 限制。',
  CREDENTIAL_MISSING: '凭据不存在，请在此设备重新保存 API Key。',
  CREDENTIAL_INVALID: 'API Key 格式无效；仅接受不含空格的 ASCII 字符。',
  CREDENTIAL_REFERENCE: '凭据引用与模型端点不匹配，请重新配置。',
  CREDENTIAL_READ: '无法读取 Windows 凭据管理器。',
  CREDENTIAL_WRITE: '无法保存到 Windows 凭据管理器。',
  CREDENTIAL_DELETE: '无法删除 Windows 凭据。',
  CREDENTIAL_PLATFORM: '当前凭据服务仅支持 Windows。',
  MODEL_WORKER: '模型后台任务异常退出，请检查调用记录后重试。',
}
export function modelError(error: unknown): string {
  const code = error instanceof Error ? error.message : String(error)
  if (errors[code]) return errors[code]
  if (/^HTTP_\d{3}$/.test(code))
    return `模型服务返回 HTTP ${code.slice(5)}。请检查权限、模型标识和服务配额。`
  return code
}
