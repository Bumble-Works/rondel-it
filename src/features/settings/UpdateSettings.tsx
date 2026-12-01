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
  return (
    <section id={UPDATES_SECTION_ID} className="settings-card update-settings">
      <h2>Updates</h2>
      <p className="settings-hint">{version ? `Rondel It ${version} is installed.` : 'Rondel It is installed.'}</p>
      <UpdateStatus state={state} />
      {state.step === 'available' ? (
        <>
          <p className="settings-hint">Rondel It will close and reopen to finish. Your tasks and settings are kept.</p>
          <Button variant="primary" onClick={() => void flow.install()}>Install update and restart</Button>
        </>
      ) : state.step === 'failed' && state.during !== 'restart' ? (
        <Button onClick={() => void flow.retry()}>Retry</Button>
      ) : state.step !== 'failed' && (
        <Button disabled={busy} onClick={() => void flow.check()}>Check for updates</Button>
      )}
    </section>
  )
}

function UpdateStatus({ state }: { state: UpdateFlowState }) {
  switch (state.step) {
    case 'checking':
      return <p role="status">Checking for updates…</p>
    case 'up-to-date':
      return <p role="status">You have the latest version.</p>
    case 'available':
      return (
        <div role="status" className="update-settings-available">
          <p><strong>Version {state.update.version} is available.</strong></p>
          {state.update.notes && <p className="update-settings-notes">{state.update.notes}</p>}
        </div>
      )
    case 'downloading':
      return (
        <div role="status">
          <p>Downloading version {state.update.version}…</p>
          <progress aria-label="Download progress" max={1} value={state.fraction ?? undefined} />
        </div>
      )
    case 'installing':
      return <p role="status">Installing version {state.update.version}. Rondel It will restart…</p>
    case 'failed':
      return (
        <p role="alert">
          {state.during === 'restart'
            ? 'The update is installed, but Rondel It couldn’t restart. Quit Rondel It and open it again to finish.'
            : FAILURE[state.code]}
        </p>
      )
    default:
      return null
  }
}
