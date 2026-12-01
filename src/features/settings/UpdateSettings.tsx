import { useEffect, useState } from 'react'
import { isDesktopApp } from '../../services/sync/folder'
import { getRunningVersion, type UpdateErrorCode } from '../../services/updates/updateService'
import type { UpdateFlow, UpdateFlowState } from '../updates/useUpdateFlow'
import { Button } from '../../shared/ui/Button'
import './UpdateSettings.css'

export const UPDATES_SECTION_ID = 'settings-updates'

const FAILURE: Record<UpdateErrorCode, string> = {
  offline: 'Couldn’t reach the update server. Check your internet connection and try again.',
  'bad-signature': 'The download didn’t pass the security check, so it wasn’t installed. Try again later.',
  'install-failed': 'The update couldn’t be installed. Try again, or download the latest version from the website.',
  unknown: 'Something went wrong with the update. Try again.',
}

interface UpdateSettingsProps {
  flow: UpdateFlow
}

/** Settings → Updates: the installed version and Check for updates (desktop app only). */
export function UpdateSettings({ flow }: UpdateSettingsProps) {
  const [version, setVersion] = useState('')

  useEffect(() => {
    if (!isDesktopApp()) return
    getRunningVersion().then(setVersion).catch(() => undefined) // logged by the service
  }, [])

  if (!isDesktopApp()) return null

  const { state } = flow
  const busy = state.step === 'checking' || state.step === 'downloading' || state.step === 'installing'
  const action = state.step === 'available'
    ? { label: 'Install update and restart', variant: 'primary' as const, run: flow.install }
    : state.step === 'failed'
      ? state.during === 'restart' ? null : { label: 'Retry', variant: 'secondary' as const, run: flow.retry }
      : { label: 'Check for updates', variant: 'secondary' as const, run: flow.check }
  return (
    <section id={UPDATES_SECTION_ID} className="settings-card update-settings">
      <h2>Updates</h2>
      <p className="settings-hint">{version ? `Rondel It ${version} is installed.` : 'Rondel It is installed.'}</p>
      {/* One status region, always mounted, so screen readers announce each step in it. */}
      <div role="status" className="update-settings-status"><UpdateStatus state={state} /></div>
      {state.step === 'failed' && <p role="alert">{failureMessage(state)}</p>}
      {state.step === 'available' && (
        <p className="settings-hint">Rondel It will close and reopen to finish. Your tasks and settings are kept.</p>
      )}
      {/* One button element whose label changes, so a focused button keeps focus from step to step.
          aria-disabled, not disabled: a disabled button drops keyboard focus to the page.
          A held key auto-repeats; ignore repeats so Enter held through a check can't press Install. */}
      {action && (
        <Button
          variant={action.variant}
          aria-disabled={busy}
          onKeyDown={(event) => { if (event.repeat) event.preventDefault() }}
          onClick={() => { if (!busy) void action.run() }}
        >
          {action.label}
        </Button>
      )}
    </section>
  )
}

function failureMessage(state: Extract<UpdateFlowState, { step: 'failed' }>): string {
  return state.during === 'restart'
    ? 'The update is installed, but Rondel It couldn’t restart. Quit Rondel It and open it again to finish.'
    : FAILURE[state.code]
}

/** The contents of the status region for the current step. */
function UpdateStatus({ state }: { state: UpdateFlowState }) {
  switch (state.step) {
    case 'checking':
      return <p>Checking for updates…</p>
    case 'up-to-date':
      return <p>You have the latest version.</p>
    case 'available':
      return (
        <div className="update-settings-available">
          <p><strong>Version {state.update.version} is available.</strong></p>
          {state.update.notes && <p className="update-settings-notes">{state.update.notes}</p>}
        </div>
      )
    case 'downloading':
      return (
        <>
          <p>Downloading version {state.update.version}…</p>
          <progress aria-label="Download progress" max={1} value={state.fraction ?? undefined} />
        </>
      )
    case 'installing':
      return <p>Installing version {state.update.version}. Rondel It will restart…</p>
    default:
      return null
  }
}
