import { readFile, stat, mkdir, writeFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import path from 'node:path'

const root = fileURLToPath(new URL('..', import.meta.url))
const strict = process.argv.includes('--require-signature')
const failures = []
const warnings = []
function git(args) {
  const result = spawnSync('git', args, { cwd: root, encoding: 'utf8', windowsHide: true })
  if (result.status !== 0) throw new Error('无法读取 Git 状态。')
  return result.stdout.trim()
}
function signature(file) {
  const script = `
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [System.Text.UTF8Encoding]::new($false)
$nexusSignature = Get-AuthenticodeSignature -LiteralPath $env:NEXUS_RELEASE_FILE
$nexusVersion = (Get-Item -LiteralPath $env:NEXUS_RELEASE_FILE).VersionInfo
@{ status = $nexusSignature.Status.ToString(); signer = $nexusSignature.SignerCertificate.Subject; timestamped = ($null -ne $nexusSignature.TimeStamperCertificate); productVersion = $nexusVersion.ProductVersion } | ConvertTo-Json -Compress
`
  const result = spawnSync(
    'powershell.exe',
    [
      '-NoProfile',
      '-NonInteractive',
      '-EncodedCommand',
      Buffer.from(script, 'utf16le').toString('base64'),
    ],
    {
      cwd: root,
      windowsHide: true,
      encoding: 'utf8',
      timeout: 60000,
      // PowerShell 7 may pass incompatible module paths into Windows PowerShell 5.1.
      // Use only the built-in modules in this read-only child process.
      env: {
        ...process.env,
        NEXUS_RELEASE_FILE: file,
        PSModulePath: path.join(
          process.env.SystemRoot || 'C:\\Windows',
          'System32/WindowsPowerShell/v1.0/Modules',
        ),
      },
    },
  )
  if (result.status !== 0) throw new Error('无法检查 Authenticode 签名。')
  return JSON.parse(result.stdout.replace(/^\uFEFF/, ''))
}
async function main() {
  if (process.platform !== 'win32') throw new Error('此检查需要 Windows 本机。')
  if (process.argv.slice(2).some((arg) => arg !== '--require-signature'))
    throw new Error('仅支持 --require-signature 参数。')
  const pkg = JSON.parse(await readFile(path.join(root, 'package.json'), 'utf8'))
  const config = JSON.parse(await readFile(path.join(root, 'src-tauri/tauri.conf.json'), 'utf8'))
  const cargo = await readFile(path.join(root, 'src-tauri/Cargo.toml'), 'utf8')
  const version = cargo.split('[features]')[0].match(/^version\s*=\s*"([^"]+)"/m)?.[1]
  if (pkg.version !== config.version || pkg.version !== version)
    failures.push('npm、Cargo 与 Tauri 版本不一致。')
  const status = git(['status', '--porcelain'])
  if (status)
    (strict ? failures : warnings).push(
      '工作区存在未提交修改；清单记录当前 Git 状态，不能仅凭提交号复现此产物。',
    )
  const files = git(['ls-files', '-z', '--cached', '--others', '--exclude-standard'])
    .split('\0')
    .filter((file) =>
      /^(src\/|src-tauri\/(src\/|migrations\/|icons\/|capabilities\/|Cargo\.|build\.rs|tauri\.conf)|package(-lock)?\.json$|vite\.config|tsconfig|index\.html$|rust-toolchain\.toml$|scripts\/desktop\.mjs$)/.test(
        file,
      ),
    )
  const inputTimes = await Promise.all(
    [...new Set(files)].map(async (file) => {
      try {
        return (await stat(path.join(root, file))).mtimeMs
      } catch {
        return 0
      }
    }),
  )
  const latestInput = Math.max(0, ...inputTimes)
  const outputs = [
    'src-tauri/target/release/nexus-desktop.exe',
    `src-tauri/target/release/bundle/nsis/NEXUS_${config.version}_x64-setup.exe`,
  ]
  const artifacts = []
  for (const relative of outputs) {
    try {
      const file = path.join(root, relative)
      const before = await stat(file)
      if (!before.isFile() || before.size === 0) throw new Error('产物不是有效的非空文件。')
      if (before.mtimeMs < latestInput) failures.push(`${relative} 早于源码修改，请重新构建。`)
      const sha256 = createHash('sha256')
        .update(await readFile(file))
        .digest('hex')
        .toUpperCase()
      const signed = signature(file)
      const after = await stat(file)
      if (before.size !== after.size || before.mtimeMs !== after.mtimeMs)
        failures.push(`${relative} 在检查中发生变更。`)
      if (!['Valid', 'NotSigned'].includes(signed.status))
        failures.push(`${relative} 签名异常：${signed.status}`)
      if (signed.status === 'NotSigned') (strict ? failures : warnings).push(`${relative} 未签名。`)
      if (strict && signed.status === 'Valid' && !signed.timestamped)
        failures.push(`${relative} 缺少签名时间戳。`)
      if (relative.endsWith('/nexus-desktop.exe') && signed.productVersion !== pkg.version)
        failures.push('EXE 产品版本与项目版本不符。')
      artifacts.push({
        path: relative,
        bytes: before.size,
        sha256,
        modifiedAt: before.mtime.toISOString(),
        ...signed,
      })
    } catch (error) {
      failures.push(`${relative}：${error.message}`)
    }
  }
  const report = {
    checkedAt: new Date().toISOString(),
    mode: strict ? 'signed-distribution' : 'local-build',
    version: pkg.version,
    commit: git(['rev-parse', 'HEAD']),
    dirty: !!status,
    checksPassed: failures.length === 0,
    artifacts,
    failures,
    warnings,
    pendingAcceptance: ['隔离 Windows 账户的安装、覆盖升级与卸载验收', '可信签名与发行通道配置'],
  }
  await mkdir(path.join(root, 'artifacts'), { recursive: true })
  const output = path.join(
    root,
    'artifacts',
    strict ? 'release-check-signed.json' : 'release-check.json',
  )
  await writeFile(output, JSON.stringify(report, null, 2) + '\n', 'utf8')
  for (const artifact of artifacts)
    console.log(`${artifact.path}\nSHA256 ${artifact.sha256}\n签名 ${artifact.status}`)
  for (const warning of warnings) console.warn(`提示：${warning}`)
  for (const failure of failures) console.error(`失败：${failure}`)
  console.log(`清单已写入 ${output}；安装、升级和卸载需另行验收。`)
  if (failures.length) process.exitCode = 1
}
main().catch((error) => {
  console.error(error.message)
  process.exitCode = 1
})
