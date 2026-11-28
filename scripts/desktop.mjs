import { spawn } from 'node:child_process'
import { homedir } from 'node:os'
import path from 'node:path'
import { createRequire } from 'node:module'

// Newly installed Rust may not be in the already-running desktop app's PATH.
const require = createRequire(import.meta.url)
const cli = require.resolve('@tauri-apps/cli/tauri.js')
const env = { ...process.env }
const pathKey = Object.keys(env).find((key) => key.toLowerCase() === 'path') || 'PATH'
env[pathKey] = `${path.join(homedir(), '.cargo', 'bin')}${path.delimiter}${env[pathKey] || ''}`
const child = spawn(process.execPath, [cli, ...process.argv.slice(2)], { stdio: 'inherit', env })
child.on('error', (error) => {
  console.error(error.message)
  process.exitCode = 1
})
child.on('exit', (code) => {
  process.exitCode = code ?? 1
})
