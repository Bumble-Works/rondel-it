import { act, fireEvent, render, screen } from '@testing-library/react'
import type { Snapshot } from '../../domain/sync'
import { EMPTY_META } from '../../domain/sync'
import { storageSnapshot } from '../../test/storageSnapshot'
import { importBackupData } from '../../services/backup/importBackup'
import { readBackupFile } from '../../services/backup/previewBackup'
import { formatTime } from '../../shared/formatTime'
import { BackupImport } from './BackupImport'

vi.mock('../../services/backup/previewBackup', () => ({ readBackupFile: vi.fn() }))
vi.mock('../../services/backup/importBackup', () => ({ importBackupData: vi.fn() }))

const data: Snapshot = { tasks: [], tags: [], rules: [], settings: null, meta: EMPTY_META }
const parsed = { preview: { exportedAt: '2026-11-19T00:00:00Z', tasks: 3, tags: 2, rules: 1, deletions: 4 }, data }
let before: Record<string, string | null>
beforeEach(() => { localStorage.setItem('tasks', 'preserve'); before = storageSnapshot() })
const choose = () => fireEvent.change(screen.getByLabelText(/Import a backup/), { target: { files: [new File(['{}'], 'backup.json')] } })

it('shows counts and export date without changing data; cancel clears it', async () => {
  vi.mocked(readBackupFile).mockResolvedValue(parsed)
  const onImported = vi.fn()
  render(<BackupImport onImported={onImported} />)
  choose()
  const checked = await screen.findByText(/Backup checked/)
  expect(checked).toHaveTextContent(formatTime(parsed.preview.exportedAt))
  expect(checked.querySelector('time')).toHaveAttribute('dateTime', parsed.preview.exportedAt)
  expect(screen.getByText('Tasks').nextElementSibling).toHaveTextContent('3')
  expect(screen.getByText('Deletion markers').nextElementSibling).toHaveTextContent('4')
  fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
  expect(screen.getByRole('status')).toBeEmptyDOMElement()
  expect(screen.getByLabelText(/Import a backup/)).toHaveFocus()
  expect(importBackupData).not.toHaveBeenCalled()
  expect(onImported).not.toHaveBeenCalled()
  expect(storageSnapshot()).toEqual(before)
})

it('adds the backup to current data and reports what changed', async () => {
  vi.mocked(readBackupFile).mockResolvedValue(parsed)
  vi.mocked(importBackupData).mockReturnValue({ added: 2, updated: 1, removed: 1, settingsChanged: true })
  const onImported = vi.fn()
  render(<BackupImport onImported={onImported} />)
  // The same live region is reused for every step, so each change is announced.
  const statusRegion = screen.getByRole('status')
  expect(statusRegion).toBeEmptyDOMElement()
  choose()
  expect(statusRegion).toHaveTextContent('Checking backup…')
  await screen.findByText(/Backup checked/)
  expect(screen.getByRole('status')).toBe(statusRegion)
  fireEvent.click(screen.getByRole('button', { name: 'Add to my data' }))
  expect(importBackupData).toHaveBeenCalledWith(data)
  expect(onImported).toHaveBeenCalledOnce()
  const message = screen.getByText('Backup added to your data: 2 items added, 1 updated, 1 removed by newer deletions in the backup. Settings updated.')
  expect(message.closest('[role="status"]')).toBe(statusRegion)
  expect(message).toHaveFocus()
  expect(screen.queryByRole('button', { name: 'Add to my data' })).not.toBeInTheDocument()
})

it('shows a failed import and does not report success', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
  vi.mocked(readBackupFile).mockResolvedValue(parsed)
  vi.mocked(importBackupData).mockImplementation(() => { throw new Error('QuotaExceededError') })
  const onImported = vi.fn()
  render(<BackupImport onImported={onImported} />)
  choose()
  fireEvent.click(await screen.findByRole('button', { name: 'Add to my data' }))
  expect(screen.getByRole('alert')).toHaveTextContent('Could not add the backup')
  expect(onImported).not.toHaveBeenCalled()
})

it('shows a bad file as an error, offers no import, and permits a new selection', async () => {
  vi.mocked(readBackupFile).mockRejectedValueOnce(new Error('Unsupported version')).mockResolvedValueOnce(parsed)
  render(<BackupImport onImported={() => {}} />)
  choose()
  expect(await screen.findByRole('alert')).toHaveTextContent('Unsupported version')
  expect(screen.queryByRole('button', { name: 'Add to my data' })).not.toBeInTheDocument()
  expect(storageSnapshot()).toEqual(before)
  choose()
  await screen.findByText(/Backup checked/)
  expect(screen.queryByRole('alert')).not.toBeInTheDocument()
})

it('ignores a late file read after cancellation', async () => {
  let finish!: (value: typeof parsed) => void
  vi.mocked(readBackupFile).mockReturnValue(new Promise(resolve => { finish = resolve }))
  render(<BackupImport onImported={() => {}} />)
  choose()
  fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
  await act(async () => finish(parsed))
  expect(screen.getByRole('status')).toBeEmptyDOMElement()
  expect(screen.queryByRole('button', { name: 'Add to my data' })).not.toBeInTheDocument()
})
