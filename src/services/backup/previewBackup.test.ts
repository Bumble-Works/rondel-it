import { storageSnapshot } from '../../test/storageSnapshot'
import { reportFixtureTask } from '../../test/reportFixtures'
import { writeCollection } from '../storage/localStore'
import { serializeBackup } from './exportBackup'
import { MAX_BACKUP_BYTES, parseBackup, readBackup, readBackupFile } from './previewBackup'

let before: Record<string, string | null>
beforeEach(() => {
  writeCollection('tasks', [reportFixtureTask()])
  localStorage.setItem('keep', 'unchanged')
  before = storageSnapshot()
})
const backup = () => JSON.parse(serializeBackup(new Date('2026-11-19T00:00:00Z')))

it('accepts exact export output without mutation and counts tombstones', () => {
  const value = backup()
  value.data.meta.deleted.tags.gone = '2026-11-18T10:00:00Z'
  value.data.tags.push({ id: 'work', name: 'Work', color: '#123456' })
  value.data.settings = { weekStartDay: 1, timezone: 'Asia/Jerusalem' }
  value.data.rules.push({ id: 'r', title: 'Daily', tagIds: [], note: '', kind: 'repeat', repeat: { unit: 'day', every: 1, startDate: '2026-11-01', endDate: null }, reminderTime: null, flagged: false, weekday: null, dayOfMonth: null, createdAt: '2026-11-01T00:00:00Z', lastRunDate: null })
  expect(parseBackup(JSON.stringify(value))).toEqual({ exportedAt: value.exportedAt, tasks: 1, tags: 1, rules: 1, deletions: 1 })
  expect(parseBackup(serializeBackup()).tasks).toBe(1)
  expect(storageSnapshot()).toEqual(before)
})

it.each([
  ['unknown version', (v: ReturnType<typeof backup>) => { v.version = 2 }],
  ['invalid date', v => { v.exportedAt = '2026-02-30T00:00:00Z' }],
  ['unknown envelope field', v => { v.deviceId = 'private' }],
  ['missing collection', v => { delete v.data.rules }],
  ['malformed record', v => { v.data.tasks[0].title = 42 }],
  ['missing field', v => { delete v.data.tasks[0].title }],
  ['invalid task date', v => { v.data.tasks[0].dayDate = '2026-02-30' }],
  ['invalid history', v => { v.data.tasks[0].rondelHistory = [{ id: 'x' }] }],
  ['unknown record field', v => { v.data.tasks[0].apiKey = 'secret' }],
  ['duplicate task', v => { v.data.tasks.push(v.data.tasks[0]) }],
  ['missing metadata map', v => { delete v.data.meta.updated.tags }],
  ['orphan update', v => { v.data.meta.updated.tasks.absent = v.exportedAt }],
  ['live deletion', v => { v.data.meta.deleted.tasks.task = v.exportedAt }],
  ['bad metadata date', v => { v.data.meta.deleted.tags.gone = 'yesterday' }],
  ['bad settings', v => { v.data.settings = { dayStartTime: '99:99' } }],
  ['orphan settings stamp', v => { v.data.settings = null; v.data.meta.settingsUpdated = v.exportedAt }],
])('rejects %s instead of dropping or repairing data', (_, change) => {
  const value = backup()
  change(value)
  expect(() => parseBackup(JSON.stringify(value))).toThrow()
  expect(storageSnapshot()).toEqual(before)
})

it('rejects malformed JSON and bounds bytes before reading the file', async () => {
  expect(() => parseBackup('{')).toThrow('not valid JSON')
  const text = vi.fn()
  await expect(readBackupFile({ size: MAX_BACKUP_BYTES + 1, text } as unknown as File)).rejects.toThrow('10 MiB')
  expect(text).not.toHaveBeenCalled()
  expect(() => parseBackup('x'.repeat(MAX_BACKUP_BYTES + 1))).toThrow('10 MiB')
  await expect(readBackupFile({ size: 1, text: async () => { throw new Error('Read failed') } } as unknown as File)).rejects.toThrow('Read failed')
  expect(storageSnapshot()).toEqual(before)
})

it('previews supported legacy task/rule exports while preserving raw omissions and merge metadata', async () => {
  const { localDataSource } = await import('../adapters/localDataSource')
  const legacyTask = { ...reportFixtureTask() } as Record<string, unknown>
  for (const key of ['doingRondelCount', 'startedAt', 'bucketListOrigin', 'canceledAt', 'rondelHistory', 'flagged', 'reminderTime', 'originDate', 'originTaskId', 'previousTaskId', 'carriedToId']) delete legacyTask[key]
  const legacyRule = { id: 'r', title: 'Weekly', tagIds: [], note: '', kind: 'weekly-on', weekday: 1, dayOfMonth: null, createdAt: '2026-11-01T00:00:00Z', lastRunDate: null }
  localStorage.setItem('rondel.v6.tasks', JSON.stringify([legacyTask]))
  localStorage.setItem('rondel.v6.rules', JSON.stringify([legacyRule]))
  const raw = storageSnapshot()
  await localDataSource.listAllTasks()
  await localDataSource.listRecurringRules()
  const text = serializeBackup()
  expect(parseBackup(text)).toMatchObject({ tasks: 1, rules: 1 })
  expect(JSON.parse(text).data.tasks).toEqual([legacyTask])
  expect(JSON.parse(text).data.rules).toEqual([legacyRule])
  expect(JSON.parse(text).data.meta).toEqual(JSON.parse(raw['rondel.v6.meta']!))
  expect(storageSnapshot()).toEqual(raw)
})

it.each([
  ['doingRondelCount', -1], ['startedAt', 'bad'], ['bucketListOrigin', 'yes'],
  ['canceledAt', 12], ['rondelHistory', null], ['flagged', 'true'], ['reminderTime', '25:00'],
  ['originDate', '2026-02-30'], ['originTaskId', 3], ['previousTaskId', false], ['carriedToId', {}],
])('rejects malformed supplied legacy task field %s', (field, value) => {
  const data = backup()
  data.data.tasks[0][field] = value
  expect(() => parseBackup(JSON.stringify(data))).toThrow()
  expect(storageSnapshot()).toEqual(before)
})

it.each([{ repeat: {} }, { reminderTime: '25:00' }, { flagged: 'yes' }])('rejects malformed supplied legacy rule fields %j', fields => {
  const data = backup()
  data.data.rules = [{ id: 'r', title: 'Weekly', tagIds: [], note: '', kind: 'weekly-on', weekday: 1, dayOfMonth: null, createdAt: '2026-11-01T00:00:00Z', lastRunDate: null, ...fields }]
  expect(() => parseBackup(JSON.stringify(data))).toThrow()
  expect(storageSnapshot()).toEqual(before)
})

it('returns the validated data unchanged alongside the preview', () => {
  const text = serializeBackup(new Date('2026-11-19T00:00:00Z'))
  const { preview, data } = readBackup(text)
  expect(preview).toEqual(parseBackup(text))
  expect(data).toEqual(JSON.parse(text).data)
})

it.each([
  ['an update stamp', (v: ReturnType<typeof backup>, at: string) => { v.data.meta.updated.tasks[v.data.tasks[0].id] = at }],
  ['a deletion stamp', (v: ReturnType<typeof backup>, at: string) => { v.data.meta.deleted.tags.gone = at }],
  ['the settings stamp', (v: ReturnType<typeof backup>, at: string) => { v.data.settings = { weekStartDay: 1 }; v.data.meta.settingsUpdated = at }],
])('rejects %s more than 24 hours ahead, like sync, but accepts one just within it', (_, change) => {
  const tooLate = backup()
  change(tooLate, new Date(Date.now() + 25 * 60 * 60 * 1000).toISOString())
  expect(() => parseBackup(JSON.stringify(tooLate))).toThrow('24 hours in the future')
  const fine = backup()
  change(fine, new Date(Date.now() + 60 * 60 * 1000).toISOString())
  expect(() => parseBackup(JSON.stringify(fine))).not.toThrow()
  expect(storageSnapshot()).toEqual(before)
})
