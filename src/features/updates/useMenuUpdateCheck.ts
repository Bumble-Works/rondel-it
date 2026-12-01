import { useEffect } from 'react'
import { onUpdateCheckRequested } from '../../shared/updateRequests'
import { UPDATES_SECTION_ID } from '../settings/UpdateSettings'
import { saveOpenEdit, type UpdateFlow } from './useUpdateFlow'

/** Menu-bar "Check for Updates…": open Settings → Updates and start the shared check. */
export function useMenuUpdateCheck(check: UpdateFlow['check'], openSettings: () => void) {
  useEffect(() => onUpdateCheckRequested(() => {
    saveOpenEdit() // leaving the board unmounts any field still being edited
    openSettings()
    void check()
    requestAnimationFrame(() => document.getElementById(UPDATES_SECTION_ID)?.scrollIntoView?.({ block: 'start' }))
  }), [check, openSettings])
}
