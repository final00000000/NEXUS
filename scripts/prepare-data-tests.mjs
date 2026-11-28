import { spawnSync } from 'node:child_process'
import { homedir } from 'node:os'
import path from 'node:path'
const cargo = path.join(
  homedir(),
  '.cargo',
  'bin',
  process.platform === 'win32' ? 'cargo.exe' : 'cargo',
)
const result = spawnSync(
  cargo,
  [
    'build',
    '--locked',
    '--features',
    'test-harness',
    '--example',
    'data_bridge',
    '--manifest-path',
    'src-tauri/Cargo.toml',
  ],
  { stdio: 'inherit' },
)
if (result.error) throw result.error
process.exitCode = result.status ?? 1
