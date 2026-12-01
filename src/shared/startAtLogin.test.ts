import { checkForUpdatesFromMenu, restoreMenuBarIcon, setStartAtLogin } from './startAtLogin'
import { onUpdateCheckRequested } from './updateRequests'

const fake = vi.hoisted(() => {
  const state = { loginItem: false, tray: null as null | { id: string } }
  return {
    state,
    autostart: {
      isEnabled: vi.fn(async () => state.loginItem),
      enable: vi.fn(async () => void (state.loginItem = true)),
      disable: vi.fn(async () => void (state.loginItem = false)),
    },
    tray: {
      TrayIcon: {
        getById: vi.fn(async () => state.tray),
        removeById: vi.fn(async () => void (state.tray = null)),
        new: vi.fn(async (opts: { id: string }) => (state.tray = { id: opts.id })),
      },
    },
  }
})
vi.mock('@tauri-apps/plugin-autostart', () => fake.autostart)
vi.mock('@tauri-apps/api/tray', () => fake.tray)
const menuItems = vi.hoisted(() => [] as Array<{ id?: string; text?: string; item?: string }>)
vi.mock('@tauri-apps/api/menu', () => ({
  Menu: { new: vi.fn(async (opts: { items: unknown[] }) => void menuItems.push(...(opts.items as typeof menuItems))) },
  MenuItem: { new: vi.fn(async (opts: object) => opts) },
  PredefinedMenuItem: { new: vi.fn(async (opts: object) => opts) },
}))
vi.mock('@tauri-apps/api/image', () => ({ Image: { fromBytes: vi.fn(async () => ({})) } }))
vi.mock('@tauri-apps/api/window', () => ({ getCurrentWindow: () => ({ show: vi.fn(), setFocus: vi.fn() }) }))

describe('start at login + menu-bar icon', () => {
  beforeEach(() => {
    ;(window as unknown as Record<string, unknown>).__TAURI_INTERNALS__ = {}
    vi.stubGlobal('fetch', vi.fn(async () => ({ arrayBuffer: async () => new ArrayBuffer(0) })))
    fake.state.loginItem = false
    fake.state.tray = null
    menuItems.length = 0
  })
  afterEach(() => {
    delete (window as unknown as Record<string, unknown>).__TAURI_INTERNALS__
  })

  it('adds the menu-bar icon when turned on and removes it when turned off', async () => {
    expect(await setStartAtLogin(true)).toBe(true)
    expect(fake.state.tray).toEqual({ id: 'rondel-it' })
    expect(fake.tray.TrayIcon.new).toHaveBeenCalledWith(expect.objectContaining({ iconAsTemplate: true, tooltip: 'Rondel It' }))

    expect(await setStartAtLogin(false)).toBe(false)
    expect(fake.state.tray).toBeNull()
  })

  it('on app start, shows the icon only if starting at login is on', async () => {
    await restoreMenuBarIcon()
    expect(fake.tray.TrayIcon.new).not.toHaveBeenCalled()

    fake.state.loginItem = true
    await restoreMenuBarIcon()
    expect(fake.state.tray).toEqual({ id: 'rondel-it' })
  })

  it('the menu has Open, Check for Updates… and Quit, in that order', async () => {
    await setStartAtLogin(true)
    expect(menuItems.map((i) => i.text ?? i.item)).toEqual(['Open Rondel It', 'Check for Updates…', 'Separator', 'Quit Rondel It'])
  })

  it('Check for Updates… brings the window up, then asks the app to check', async () => {
    const order: string[] = []
    const stop = onUpdateCheckRequested(() => order.push('check requested'))
    try {
      await checkForUpdatesFromMenu(async () => void order.push('window shown'))
    } finally {
      stop()
    }
    expect(order).toEqual(['window shown', 'check requested'])
  })
})
