import { fireEvent, render, screen } from '@testing-library/react'
import { BackupSettings } from './BackupSettings'
import { exportBackup } from '../../services/backup/exportBackup'

vi.mock('../../services/backup/exportBackup', () => ({ exportBackup: vi.fn() }))

it('shows privacy notes and the import picker, reports failure, and allows retry', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
  vi.mocked(exportBackup).mockRejectedValueOnce(new Error('Disk full')).mockResolvedValueOnce(true)
  render(<BackupSettings onImported={() => {}} />)
  expect(screen.getByText(/not encrypted/)).toBeVisible()
  expect(screen.getByLabelText(/Import a backup/)).toBeVisible()
  fireEvent.click(screen.getByRole('button', { name: 'Export backup' }))
  expect(await screen.findByRole('alert')).toHaveTextContent('try again')
  fireEvent.click(screen.getByRole('button', { name: 'Export backup' }))
  expect(await screen.findByText(/Check that the file was saved/)).toHaveRole('status')
  expect(screen.queryByRole('alert')).not.toBeInTheDocument()
})

it('blocks duplicate exports and does not report a cancelled save as success', async () => {
  let finish!: (value: boolean) => void
  vi.mocked(exportBackup).mockReturnValue(new Promise(resolve => { finish = resolve }))
  render(<BackupSettings onImported={() => {}} />)
  const button = screen.getByRole('button', { name: 'Export backup' })
  fireEvent.click(button)
  fireEvent.click(button)
  // Stays focusable while busy, so keyboard focus isn't lost.
  expect(button).toHaveAttribute('aria-disabled', 'true')
  expect(button).not.toBeDisabled()
  expect(exportBackup).toHaveBeenCalledTimes(1)
  finish(false)
  await screen.findByRole('button', { name: 'Export backup' })
  expect(screen.queryByText(/Backup saved|download requested/)).not.toBeInTheDocument()
})

it('says the backup was saved in the desktop app', async () => {
  (window as unknown as Record<string, unknown>).__TAURI_INTERNALS__ = {}
  try {
    vi.mocked(exportBackup).mockResolvedValueOnce(true)
    render(<BackupSettings onImported={() => {}} />)
    fireEvent.click(screen.getByRole('button', { name: 'Export backup' }))
    expect(await screen.findByText('Backup saved.')).toHaveRole('status')
  } finally {
    delete (window as unknown as Record<string, unknown>).__TAURI_INTERNALS__
  }
})

it('keeps one status region mounted and focus on the export button', async () => {
  vi.mocked(exportBackup).mockResolvedValueOnce(true)
  render(<BackupSettings onImported={() => {}} />)
  const region = screen.getByText(/Download all tasks/).parentElement!.querySelector(':scope > [role="status"]')!
  expect(region).toBeEmptyDOMElement()
  const button = screen.getByRole('button', { name: 'Export backup' })
  button.focus()
  fireEvent.click(button)
  expect(button).toHaveFocus()
  await screen.findByText(/download requested/)
  expect(region).toHaveTextContent(/download requested/)
  expect(button).toHaveFocus()
})
