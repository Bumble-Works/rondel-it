import { renderHook } from '@testing-library/react'
import { requestUpdateCheck } from '../../shared/updateRequests'
import { useMenuUpdateCheck } from './useMenuUpdateCheck'

describe('useMenuUpdateCheck', () => {
  it('opens Settings and starts the check when the menu-bar item is chosen', () => {
    const check = vi.fn(async () => undefined)
    const openSettings = vi.fn()
    const { unmount } = renderHook(() => useMenuUpdateCheck(check, openSettings))

    requestUpdateCheck()
    expect(openSettings).toHaveBeenCalledOnce()
    expect(check).toHaveBeenCalledOnce()

    unmount()
    requestUpdateCheck()
    expect(check).toHaveBeenCalledOnce()
  })

  it('saves a field still being edited before leaving the board', () => {
    const field = document.body.appendChild(document.createElement('input'))
    const saved = vi.fn()
    field.addEventListener('blur', saved)
    field.focus()
    renderHook(() => useMenuUpdateCheck(vi.fn(async () => undefined), vi.fn()))

    requestUpdateCheck()
    expect(saved).toHaveBeenCalledOnce()
    field.remove()
  })
})
