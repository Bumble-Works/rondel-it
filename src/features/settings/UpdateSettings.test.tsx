import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { UpdateServiceError, type AvailableUpdate } from '../../services/updates/updateService'
import { useUpdateFlow } from '../updates/useUpdateFlow'
import { UpdateSettings } from './UpdateSettings'

const service = vi.hoisted(() => ({
  checkForUpdate: vi.fn(),
  installUpdate: vi.fn(),
  disposeUpdate: vi.fn(async () => undefined),
  relaunchApp: vi.fn(async () => undefined),
  getRunningVersion: vi.fn(async () => '1.1.1'),
}))
vi.mock('../../services/updates/updateService', async (original) => ({
  ...(await original<typeof import('../../services/updates/updateService')>()),
  ...service,
}))

const update: AvailableUpdate = {
  version: '1.2.0',
  currentVersion: '1.1.1',
  notes: 'Faster sync',
  date: null,
  handle: { downloadAndInstall: vi.fn(), close: vi.fn() },
}

function Harness() {
  return <UpdateSettings flow={useUpdateFlow()} />
}

const click = (name: string) => fireEvent.click(screen.getByRole('button', { name }))
const clickInstall = async () => {
  const button = await screen.findByRole('button', { name: 'Install update and restart' })
  await act(async () => void fireEvent.click(button))
}

describe('UpdateSettings', () => {
  beforeEach(() => {
    ;(window as unknown as Record<string, unknown>).__TAURI_INTERNALS__ = {}
    vi.clearAllMocks()
  })
  afterEach(() => {
    delete (window as unknown as Record<string, unknown>).__TAURI_INTERNALS__
  })

  it('is hidden in the browser and makes no updater call', () => {
    delete (window as unknown as Record<string, unknown>).__TAURI_INTERNALS__
    const { container } = render(<Harness />)
    expect(container).toBeEmptyDOMElement()
    expect(service.getRunningVersion).not.toHaveBeenCalled()
    expect(service.checkForUpdate).not.toHaveBeenCalled()
  })

  it('shows the installed version and says when it is up to date', async () => {
    service.checkForUpdate.mockResolvedValueOnce(null)
    render(<Harness />)
    expect(await screen.findByText('Rondel It 1.1.1 is installed.')).toBeVisible()
    click('Check for updates')
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('You have the latest version.'))
  })

  it('shows an available update and installs only after Install is clicked', async () => {
    service.checkForUpdate.mockResolvedValueOnce(update)
    service.installUpdate.mockImplementationOnce(async (_u, onProgress: (f: number | null) => void) => onProgress(1))
    render(<Harness />)
    click('Check for updates')
    expect(await screen.findByText('Version 1.2.0 is available.')).toBeVisible()
    expect(screen.getByText('Faster sync')).toBeVisible()
    expect(screen.getByText(/will close and reopen/)).toBeVisible()
    expect(service.installUpdate).not.toHaveBeenCalled()

    click('Install update and restart')
    await waitFor(() => expect(service.relaunchApp).toHaveBeenCalledOnce())
    expect(service.installUpdate).toHaveBeenCalledWith(update, expect.any(Function))
    expect(await screen.findByText(/Installing version 1.2.0/)).toBeVisible()
  })

  it('shows indeterminate progress when the download size is unknown', async () => {
    service.checkForUpdate.mockResolvedValueOnce(update)
    service.installUpdate.mockImplementationOnce((_u, onProgress: (f: number | null) => void) => {
      onProgress(null)
      return new Promise(() => {})
    })
    render(<Harness />)
    click('Check for updates')
    await clickInstall()
    const bar = await screen.findByRole('progressbar', { name: 'Download progress' })
    expect(bar).not.toHaveAttribute('value')
  })

  it('ignores repeated clicks while a check is running', async () => {
    let finish!: (value: null) => void
    service.checkForUpdate.mockReturnValueOnce(new Promise((resolve) => { finish = resolve }))
    render(<Harness />)
    const button = screen.getByRole('button', { name: 'Check for updates' })
    button.focus()
    fireEvent.click(button)
    fireEvent.click(button)
    // Stays focusable while busy, so keyboard focus isn't lost.
    expect(button).toHaveAttribute('aria-disabled', 'true')
    expect(button).not.toBeDisabled()
    expect(button).toHaveFocus()
    await waitFor(() => expect(service.checkForUpdate).toHaveBeenCalled())
    fireEvent.click(button)
    expect(service.checkForUpdate).toHaveBeenCalledOnce()
    finish(null)
    expect(await screen.findByText('You have the latest version.')).toBeVisible()
  })

  it('ignores a second Install click while installing', async () => {
    service.checkForUpdate.mockResolvedValueOnce(update)
    service.installUpdate.mockReturnValueOnce(new Promise(() => {}))
    render(<Harness />)
    click('Check for updates')
    const install = await screen.findByRole('button', { name: 'Install update and restart' })
    fireEvent.click(install)
    fireEvent.click(install)
    expect(service.installUpdate).toHaveBeenCalledOnce()
  })

  it('explains an offline check and checks again on Retry', async () => {
    service.checkForUpdate.mockRejectedValueOnce(new UpdateServiceError('offline')).mockResolvedValueOnce(null)
    render(<Harness />)
    click('Check for updates')
    expect(await screen.findByRole('alert')).toHaveTextContent('Check your internet connection')
    click('Retry')
    expect(await screen.findByText('You have the latest version.')).toBeVisible()
    expect(service.checkForUpdate).toHaveBeenCalledTimes(2)
  })

  it('retries the same update after a download failure', async () => {
    service.checkForUpdate.mockResolvedValueOnce(update)
    service.installUpdate.mockRejectedValueOnce(new UpdateServiceError('offline')).mockResolvedValueOnce(undefined)
    render(<Harness />)
    click('Check for updates')
    await clickInstall()
    expect(await screen.findByRole('alert')).toHaveTextContent('Check your internet connection')
    await act(async () => click('Retry'))
    await waitFor(() => expect(service.relaunchApp).toHaveBeenCalledOnce())
    expect(service.installUpdate).toHaveBeenCalledTimes(2)
    expect(service.checkForUpdate).toHaveBeenCalledOnce()
    expect(await screen.findByText(/Installing version 1.2.0/)).toBeVisible()
  })

  it('drops an update that fails the signature check and never installs it again', async () => {
    service.checkForUpdate.mockResolvedValueOnce(update).mockResolvedValueOnce(null)
    service.installUpdate.mockRejectedValueOnce(new UpdateServiceError('bad-signature'))
    render(<Harness />)
    click('Check for updates')
    await clickInstall()
    expect(await screen.findByRole('alert')).toHaveTextContent('wasn’t installed')
    expect(service.disposeUpdate).toHaveBeenCalledWith(update)
    expect(service.relaunchApp).not.toHaveBeenCalled()

    click('Retry')
    expect(await screen.findByText('You have the latest version.')).toBeVisible()
    expect(service.installUpdate).toHaveBeenCalledOnce()
  })

  it('gives recovery steps when the restart fails after installing', async () => {
    service.checkForUpdate.mockResolvedValueOnce(update)
    service.installUpdate.mockResolvedValueOnce(undefined)
    service.relaunchApp.mockRejectedValueOnce(new UpdateServiceError('install-failed'))
    render(<Harness />)
    click('Check for updates')
    await clickInstall()
    expect(await screen.findByRole('alert')).toHaveTextContent('Quit Rondel It and open it again')
  })

  it('keeps one status region mounted through every step', async () => {
    service.checkForUpdate.mockResolvedValueOnce(update)
    service.installUpdate.mockImplementationOnce(async (_u, onProgress: (f: number | null) => void) => {
      onProgress(0.5)
      await new Promise(() => {})
    })
    render(<Harness />)
    const region = screen.getByRole('status')
    expect(region).toBeEmptyDOMElement()
    click('Check for updates')
    expect(region).toHaveTextContent('Checking for updates…')
    await screen.findByText('Version 1.2.0 is available.')
    expect(screen.getByRole('status')).toBe(region)
    expect(region).toHaveTextContent('Version 1.2.0 is available.')
    await clickInstall()
    expect(screen.getByRole('status')).toBe(region)
    expect(region).toHaveTextContent('Downloading version 1.2.0…')
  })

  it('keeps the failure alert outside the status region', async () => {
    service.checkForUpdate.mockRejectedValueOnce(new UpdateServiceError('offline'))
    render(<Harness />)
    const region = screen.getByRole('status')
    click('Check for updates')
    expect(await screen.findByRole('alert')).toHaveTextContent('Check your internet connection')
    expect(screen.getByRole('status')).toBe(region)
    expect(region).toBeEmptyDOMElement()
  })

  it('keeps focus on the button when it becomes Install', async () => {
    service.checkForUpdate.mockResolvedValueOnce(update)
    render(<Harness />)
    screen.getByRole('button', { name: 'Check for updates' }).focus()
    click('Check for updates')
    expect(await screen.findByRole('button', { name: 'Install update and restart' })).toHaveFocus()
  })

  it('keeps focus on the button when it becomes Retry', async () => {
    service.checkForUpdate.mockRejectedValueOnce(new UpdateServiceError('offline'))
    render(<Harness />)
    screen.getByRole('button', { name: 'Check for updates' }).focus()
    click('Check for updates')
    expect(await screen.findByRole('button', { name: 'Retry' })).toHaveFocus()
  })

  it('does not take focus when the check was started elsewhere', async () => {
    service.checkForUpdate.mockResolvedValueOnce(update)
    function MenuHarness() {
      const flow = useUpdateFlow()
      return <><button onClick={() => void flow.check()}>Menu check</button><UpdateSettings flow={flow} /></>
    }
    render(<MenuHarness />)
    const menu = screen.getByRole('button', { name: 'Menu check' })
    menu.focus()
    fireEvent.click(menu)
    await screen.findByRole('button', { name: 'Install update and restart' })
    expect(menu).toHaveFocus()
  })

  it('does not install from clicks or Enter presses made while the check was running', async () => {
    const user = userEvent.setup()
    let finish!: (value: AvailableUpdate) => void
    service.checkForUpdate.mockReturnValueOnce(new Promise((resolve) => { finish = resolve }))
    render(<Harness />)
    const button = screen.getByRole('button', { name: 'Check for updates' })
    button.focus()
    await user.click(button)
    await user.click(button)
    await user.keyboard('{Enter}')
    expect(service.checkForUpdate).toHaveBeenCalledOnce()
    await act(async () => finish(update))
    // Same element, now labelled Install, still focused; nothing installed without a fresh click.
    expect(screen.getByRole('button', { name: 'Install update and restart' })).toBe(button)
    expect(button).toHaveFocus()
    expect(button).not.toHaveAttribute('aria-disabled', 'true')
    expect(service.installUpdate).not.toHaveBeenCalled()
  })

  it('does not install when Enter is held through the check', async () => {
    // Each repeat comes 20 ms apart; the check returns after 50 ms, while Enter is still held.
    const user = userEvent.setup({ delay: 20 })
    service.checkForUpdate.mockReturnValueOnce(new Promise((resolve) => setTimeout(() => resolve(update), 50)))
    render(<Harness />)
    const button = screen.getByRole('button', { name: 'Check for updates' })
    button.focus()
    await user.keyboard('{Enter>10/}')
    expect(service.checkForUpdate).toHaveBeenCalledOnce()
    expect(service.installUpdate).not.toHaveBeenCalled()
    expect(button).toHaveAccessibleName('Install update and restart')
    await user.keyboard('{Enter}') // a fresh press does install
    expect(service.installUpdate).toHaveBeenCalledOnce()
  })
})
