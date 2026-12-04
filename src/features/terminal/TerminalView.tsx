import { useEffect, useRef, useState } from 'react'
import { Terminal as XTerminal } from '@xterm/xterm'
import { FitAddon } from '@xterm/addon-fit'
import '@xterm/xterm/css/xterm.css'
import { executionService } from '../../services/executionService'
import { watchRuntime } from '../../services/runtimeService'
import { errorMessage } from '../../stores/dataStore'
import { useI18n } from '../../i18n'
export function TerminalView({ id, interactive }: { id: string; interactive: boolean }) {
  const t = useI18n()
  const host = useRef<HTMLDivElement>(null)
  const [error, setError] = useState('')
  const [readError, setReadError] = useState('')
  const enabled = useRef(interactive)
  enabled.current = interactive
  useEffect(() => {
    if (!host.current) return
    let disposed = false
    let cursor = 0
    const terminal = new XTerminal({
      fontFamily: 'Consolas, "Microsoft YaHei UI", monospace',
      fontSize: 14,
      lineHeight: 1.25,
      scrollback: 2000,
      cursorBlink: false,
      theme: { background: '#101115', foreground: '#e4e5eb' },
      allowProposedApi: false,
    })
    const fit = new FitAddon()
    terminal.loadAddon(fit)
    terminal.open(host.current)
    setError('')
    setReadError('')
    const fitScreen = () => {
      if (disposed || !host.current?.clientWidth) return
      fit.fit()
      if (enabled.current)
        void executionService
          .resize(id, Math.max(20, terminal.cols), Math.max(5, terminal.rows))
          .catch((e: unknown) => {
            if (!disposed && !errorMessage(e).includes('EXEC_FINISHED')) setError(errorMessage(e))
          })
    }
    const observer = new ResizeObserver(fitScreen)
    observer.observe(host.current)
    fitScreen()
    const input = terminal.onData((text) => {
      if (enabled.current)
        void executionService.write(id, text).catch((e: unknown) => {
          if (!disposed) setError(errorMessage(e))
        })
    })
    const stop = watchRuntime({
      kinds: ['output', 'changed', 'recordError', 'restored'],
      id,
      read: () => executionService.logs(id, cursor),
      onData: (lines) => {
        setReadError('')
        for (const line of lines) {
          terminal.write(line.content)
          cursor = line.seq
        }
      },
      hasMore: (lines) => lines.length > 0,
      onError: (e) => setReadError(errorMessage(e)),
    })
    return () => {
      disposed = true
      stop()
      observer.disconnect()
      input.dispose()
      terminal.dispose()
    }
  }, [id])
  return (
    <>
      {(error || readError) && (
        <p role="alert" className="form-error">
          {t(error || readError)}
        </p>
      )}
      <div ref={host} className="live-terminal" aria-label={t('实时终端输出')} />
    </>
  )
}
