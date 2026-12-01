import { useCallback, useRef, useState } from 'react'
import {
  checkForUpdate,
  disposeUpdate,
  installUpdate,
  relaunchApp,
  UpdateServiceError,
  type AvailableUpdate,
  type UpdateErrorCode,
} from '../../services/updates/updateService'

export type UpdateFlowState =
  | { step: 'idle' }
  | { step: 'checking' }
  | { step: 'up-to-date' }
  | { step: 'available'; update: AvailableUpdate }
  | { step: 'downloading'; update: AvailableUpdate; fraction: number | null }
  | { step: 'installing'; update: AvailableUpdate }
  | { step: 'failed'; during: 'check' | 'install' | 'restart'; code: UpdateErrorCode; update: AvailableUpdate | null }

/**
 * One check → install → restart flow, shared by Settings and the menu-bar icon.
 * Only one check or install runs at a time; calls made while busy do nothing.
 */
export function useUpdateFlow() {
  const [state, setState] = useState<UpdateFlowState>({ step: 'idle' })
  const busy = useRef(false)
  const held = useRef<AvailableUpdate | null>(null)

  const run = useCallback(async (work: () => Promise<void>) => {
    if (busy.current) return
    busy.current = true
    try {
      await work()
    } finally {
      busy.current = false
    }
  }, [])

  const release = useCallback(async () => {
    const update = held.current
    held.current = null
    if (update) await disposeUpdate(update).catch(() => undefined) // logged by the service
  }, [])

  const check = useCallback(() => run(async () => {
    setState({ step: 'checking' })
    await release()
    try {
      const update = await checkForUpdate()
      held.current = update
      setState(update ? { step: 'available', update } : { step: 'up-to-date' })
    } catch (error) {
      setState({ step: 'failed', during: 'check', code: codeOf(error), update: null })
    }
  }), [run, release])

  const install = useCallback(() => run(async () => {
    const update = held.current
    if (!update) return
    saveOpenEdit()
    setState({ step: 'downloading', update, fraction: null })
    try {
      await installUpdate(update, (fraction) =>
        setState(fraction === 1 ? { step: 'installing', update } : { step: 'downloading', update, fraction }))
    } catch (error) {
      const code = codeOf(error)
      // A bad signature means this download must never be installed: drop it, so Retry checks afresh.
      if (code === 'bad-signature') await release()
      setState({ step: 'failed', during: 'install', code, update: held.current })
      return
    }
    // Installed (Windows has already closed the app by now); restart into the new version.
    setState({ step: 'installing', update })
    try {
      await relaunchApp()
    } catch (error) {
      setState({ step: 'failed', during: 'restart', code: codeOf(error), update })
    }
  }), [run, release])

  const retry = useCallback(() => {
    if (state.step === 'failed' && state.during === 'install' && state.update) return install()
    return check()
  }, [state, install, check])

  return { state, check, install, retry }
}

export type UpdateFlow = ReturnType<typeof useUpdateFlow>

function codeOf(error: unknown): UpdateErrorCode {
  return error instanceof UpdateServiceError ? error.code : 'unknown'
}

/** Text fields save on blur; blur the focused one so its edit is stored before the app closes. */
export function saveOpenEdit() {
  const focused = document.activeElement
  if (focused instanceof HTMLElement) focused.blur()
}
