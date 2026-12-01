import type { Snapshot } from '../../domain/sync'
import { reportFixtureTask } from '../../test/reportFixtures'
import { storageSnapshot } from '../../test/storageSnapshot'
import { exportSnapshot, writeCollection, writeSettings } from '../storage/localStore'
import { serializeBackup } from './exportBackup'
import { importBackupData } from './importBackup'
import { readBackup } from './previewBackup'

const settings = { weekStartDay: 1, dayStartTime: '08:00', endOfDayTime: '18:00', timezone: 'Asia/Jerusalem' }
const backupData = (): Snapshot => readBackup(serializeBackup()).data
/** Newer than anything written in the test, but well within sync's 24 h clock limit. */
const soon = () => new Date(Date.now() + 5 * 60 * 1000).toISOString()

function seed() {
  writeCollection('tasks', [reportFixtureTask({ id: 'a', title: 'A' }), reportFixtureTask({ id: 'b', title: 'B' })])
  writeCollection('tags', [{ id: 'work', name: 'Work', color: '#123456' }, { id: 'old', name: 'Old', color: '#000000' }])
  writeCollection('tags', [{ id: 'work', name: 'Work', color: '#123456' }])
  writeCollection('rules', [{ id: 'r', title: 'Daily', kind: 'repeat', repeat: { unit: 'day', every: 1, startDate: '2026-10-01', endDate: null }, tagIds: ['work'], note: '', flagged: false, reminderTime: null, weekday: null, dayOfMonth: null, createdAt: '2026-10-01T00:00:00Z', lastRunDate: null }])
  writeSettings(settings)
}

it('round trip: export, clear, import gives identical tasks, tags, rules, settings and metadata', () => {
  seed()
  const exported = exportSnapshot()
  const data = backupData()
  localStorage.clear()
  const result = importBackupData(data)
  expect(exportSnapshot()).toEqual(exported)
  expect(result).toEqual({ added: 4, updated: 0, removed: 0, settingsChanged: true })
})

it('adds missing items and keeps the newer version of each item on either side', async () => {
  seed()
  const data = backupData()
  // Later edits here: A changes, C is new. Backup has an older A and no C.
  await new Promise((resolve) => setTimeout(resolve, 2))
  writeCollection('tasks', [reportFixtureTask({ id: 'a', title: 'A newer here' }), reportFixtureTask({ id: 'c', title: 'C' })])
  // B was deleted here after the backup: deletion is newer than the backup's B.
  // Backup also brings D, edited later than anything here.
  const future = soon()
  data.tasks.push(reportFixtureTask({ id: 'd', title: 'D from backup' }))
  data.meta.updated.tasks.d = future
  data.tags[0] = { ...data.tags[0], name: 'Work (renamed in backup)' }
  data.meta.updated.tags.work = future

  const result = importBackupData(data)
  const after = exportSnapshot()
  expect(after.tasks.map((t) => [t.id, t.title]).sort()).toEqual([['a', 'A newer here'], ['c', 'C'], ['d', 'D from backup']])
  expect(after.tags.find((t) => t.id === 'work')?.name).toBe('Work (renamed in backup)')
  expect(after.meta.deleted.tasks.b).toBeTruthy()
  expect(result).toEqual({ added: 1, updated: 1, removed: 0, settingsChanged: false })
})

it('a newer deletion in the backup removes the item; an older one does not', async () => {
  seed()
  const data = backupData()
  await new Promise((resolve) => setTimeout(resolve, 2))
  writeCollection('tasks', [reportFixtureTask({ id: 'a', title: 'A edited after the deletion' }), reportFixtureTask({ id: 'b', title: 'B' })])
  const deletedLater = soon()
  data.tasks = []
  data.meta.updated.tasks = {}
  data.meta.deleted.tasks = { a: '2000-01-01T00:00:00.000Z', b: deletedLater }

  const result = importBackupData(data)
  const after = exportSnapshot()
  expect(after.tasks.map((t) => t.id)).toEqual(['a'])
  expect(after.meta.deleted.tasks.b).toBe(deletedLater)
  expect(result).toEqual({ added: 0, updated: 0, removed: 1, settingsChanged: false })
})

it('importing the same backup twice changes nothing the second time', () => {
  seed()
  const data = backupData()
  localStorage.clear()
  importBackupData(data)
  const before = storageSnapshot()
  expect(importBackupData(data)).toEqual({ added: 0, updated: 0, removed: 0, settingsChanged: false })
  expect(storageSnapshot()).toEqual(before)
})

it('a storage failure partway through the import changes nothing', () => {
  seed()
  const data = backupData()
  localStorage.clear()
  writeCollection('tasks', [reportFixtureTask({ id: 'mine', title: 'Mine' })])
  const before = storageSnapshot()
  const setItem = localStorage.setItem.bind(localStorage)
  let writes = 0
  const spy = vi.spyOn(localStorage, 'setItem').mockImplementation((key, value) => {
    if (++writes === 2) throw new DOMException('Storage full', 'QuotaExceededError')
    setItem(key, value)
  })
  expect(() => importBackupData(data)).toThrow('Storage full')
  spy.mockRestore()
  expect(storageSnapshot()).toEqual(before)
})
