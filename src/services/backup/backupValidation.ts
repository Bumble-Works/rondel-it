import { taskTrackingValid } from '../sync/taskTrackingValidation'

type Check = (value: unknown) => boolean
export type RecordValue = Record<string, unknown>
export const object = (v: unknown): v is RecordValue => typeof v === 'object' && v !== null && !Array.isArray(v)
const string: Check = v => typeof v === 'string'
export const id: Check = v => typeof v === 'string' && v.length > 0 && !['__proto__', 'prototype', 'constructor'].includes(v)
const boolean: Check = v => typeof v === 'boolean'
const integer = (min: number, max = Number.MAX_SAFE_INTEGER): Check => v => Number.isSafeInteger(v) && Number(v) >= min && Number(v) <= max
const nullable = (check: Check): Check => v => v === null || check(v)
const oneOf = (...values: unknown[]): Check => v => values.includes(v)
const array = (check: Check): Check => v => Array.isArray(v) && v.every(check)
const unique = (v: unknown): boolean => Array.isArray(v) && new Set(v).size === v.length
const ids: Check = v => array(id)(v) && unique(v)
export const date: Check = v => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) &&
  Number.isFinite(Date.parse(`${v}T00:00:00Z`)) && new Date(`${v}T00:00:00Z`).toISOString().slice(0, 10) === v
export const timestamp: Check = v => typeof v === 'string' && date(v.slice(0, 10)) &&
  /^\d{4}-\d{2}-\d{2}T([01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d{1,3})?(?:Z|[+-](?:[01]\d|2[0-3]):[0-5]\d)$/.test(v) && Number.isFinite(Date.parse(v))
const time: Check = v => typeof v === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(v)
const bucket = oneOf(null, 'bucket-list')
const status = oneOf('todo', 'doing', 'done', 'canceled')

export function shape(v: unknown, required: Record<string, Check>, optional: Record<string, Check> = {}): v is RecordValue {
  return object(v) && Object.entries(required).every(([key, check]) => Object.hasOwn(v, key) && check(v[key])) &&
    Object.entries(v).every(([key, value]) => Object.hasOwn(required, key) || (Object.hasOwn(optional, key) && optional[key](value)))
}
const history = (check: Check): Check => v => array(check)(v) && unique((v as RecordValue[]).map(event => event.id))
const rondel: Check = v => shape(v, { id, occurredAt: timestamp, fromDate: nullable(date), toDate: nullable(date), fromRondeled: boolean, toRondeled: boolean, fromBucket: bucket, toBucket: bucket, status })
const bucketEvent: Check = v => shape(v, { id, occurredAt: timestamp, kind: oneOf('added', 'scheduled') }, { fromDate: nullable(date) })
const monthly: Check = v => shape(v, { type: oneOf('date'), days: value => array(integer(1, 31))(value) && unique(value) && (value as unknown[]).length > 0 }) ||
  shape(v, { type: oneOf('weekday'), nth: oneOf(-1, 1, 2, 3, 4), weekday: integer(0, 6) })
const repeat: Check = v => shape(v, { unit: oneOf('day', 'week', 'month', 'year'), every: integer(1), startDate: date, endDate: nullable(date) }, {
  weekdays: value => array(integer(0, 6))(value) && unique(value) && (value as unknown[]).length > 0, monthly,
}) && (v.endDate === null || String(v.endDate) >= String(v.startDate)) &&
  (v.weekdays === undefined || v.unit === 'week') && (v.monthly === undefined || v.unit === 'month')

// Only omissions explicitly supported by normalizeTask/taskTrackingDefaults are optional.
export const task: Check = v => shape(v, {
  id, title: string, status, dayDate: nullable(date), rondeled: boolean, bucket,
  position: value => typeof value === 'number' && Number.isFinite(value), rondelCount: integer(0),
  tagIds: ids, note: string, createdAt: timestamp, completedAt: nullable(timestamp), recurringRuleId: nullable(id),
}, {
  doingRondelCount: nullable(integer(0)), startedAt: nullable(timestamp), canceledAt: nullable(timestamp),
  bucketListOrigin: nullable(boolean), rondelHistory: history(rondel), bucketHistory: history(bucketEvent),
  flagged: boolean, reminderTime: nullable(time), originDate: nullable(date), originTaskId: nullable(id),
  previousTaskId: nullable(id), carriedToId: nullable(id),
}) && taskTrackingValid(v)
export const tag: Check = v => shape(v, { id, name: string, color: string })
export const rule: Check = v => shape(v, {
  id, title: string, tagIds: ids, note: string, kind: oneOf('weekly-start', 'monthly-start', 'weekly-on', 'monthly-on', 'repeat'),
  weekday: nullable(integer(0, 6)),
  dayOfMonth: nullable(integer(1, 31)), createdAt: timestamp, lastRunDate: nullable(date),
}, { repeat: nullable(repeat), reminderTime: nullable(time), flagged: boolean }) && (v.kind !== 'repeat' || (v.repeat !== undefined && v.repeat !== null)) && (v.kind !== 'weekly-on' || v.weekday !== null) && (v.kind !== 'monthly-on' || v.dayOfMonth !== null)
export const settings: Check = v => v === null || shape(v, {}, {
  weekStartDay: integer(0, 6), dayStartTime: time, endOfDayTime: time,
  timezone: value => { if (typeof value !== 'string') return false; try { new Intl.DateTimeFormat('en', { timeZone: value }); return true } catch { return false } },
})
