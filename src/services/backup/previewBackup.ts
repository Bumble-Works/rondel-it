import type { Snapshot } from '../../domain/sync'
import { MAX_CLOCK_AHEAD_MS } from '../sync/validate'
import { id, object, rule, settings, shape, tag, task, timestamp } from './backupValidation'

export const MAX_BACKUP_BYTES = 10 * 1024 * 1024
export interface BackupPreview { exportedAt: string; tasks: number; tags: number; rules: number; deletions: number }
/** A fully validated backup: its summary and its data, exactly as stored in the file. */
export interface ParsedBackup { preview: BackupPreview; data: Snapshot }
const fail = (message: string): never => { throw new Error(`${message} Choose a complete version 1 Rondel It backup.`) }

/** Read-only: no normalization, record dropping, or storage access. */
export function parseBackup(text: string): BackupPreview {
  return readBackup(text).preview
}

/** Validates the whole file before returning anything; a single bad value rejects it. */
export function readBackup(text: string): ParsedBackup {
  if (new TextEncoder().encode(text).byteLength > MAX_BACKUP_BYTES) throw new Error('Backup exceeds the 10 MiB limit. Choose a smaller backup.')
  // Same limit as sync: a stamp from the future would date every later edit after it.
  const latest = Date.now() + MAX_CLOCK_AHEAD_MS
  const stamp = (v: unknown) => timestamp(v) && Date.parse(v as string) <= latest
  let value: unknown
  try { value = JSON.parse(text) } catch { return fail('The file is not valid JSON.') }
  if (!object(value) || value.format !== 'rondel-it-backup' || value.version !== 1) return fail('Unsupported backup format or version.')
  if (!shape(value, { format: v => v === 'rondel-it-backup', version: v => v === 1, exportedAt: timestamp, data: object })) return fail('Invalid backup envelope or export date.')
  const data = value.data
  if (!shape(data, { tasks: Array.isArray, tags: Array.isArray, rules: Array.isArray, settings, meta: object })) return fail('Invalid collections or settings.')
  const meta = data.meta
  if (!shape(meta, { updated: object, deleted: object, settingsUpdated: v => v === null || stamp(v) })) return fail('Invalid change metadata, or a change dated more than 24 hours in the future.')
  const maps = { tasks: object, tags: object, rules: object }
  if (!shape(meta.updated, maps) || !shape(meta.deleted, maps)) return fail('Missing or invalid metadata collections.')
  if (data.settings === null && meta.settingsUpdated !== null) return fail('A settings timestamp has no settings record.')
  let deletions = 0
  const counts = { tasks: 0, tags: 0, rules: 0 }
  for (const [collection, check] of Object.entries({ tasks: task, tags: tag, rules: rule })) {
    const records = data[collection] as unknown[]
    if (!records.every(check)) return fail(`Invalid ${collection} record; no records were accepted.`)
    const ids = new Set(records.map(record => (record as { id: string }).id))
    if (ids.size !== records.length) return fail(`Duplicate IDs in ${collection}.`)
    const updated = meta.updated[collection] as Record<string, unknown>
    const deleted = meta.deleted[collection] as Record<string, unknown>
    for (const [key, at] of Object.entries(updated)) {
      if (!id(key) || !stamp(at) || !ids.has(key) || Object.hasOwn(deleted, key)) return fail(`Conflicting update metadata, or a change dated more than 24 hours in the future, in ${collection}.`)
    }
    for (const [key, at] of Object.entries(deleted)) {
      if (!id(key) || !stamp(at) || ids.has(key)) return fail(`Conflicting deletion metadata, or a deletion dated more than 24 hours in the future, in ${collection}.`)
      deletions++
    }
    counts[collection as keyof typeof counts] = records.length
  }
  return { preview: { exportedAt: value.exportedAt as string, ...counts, deletions }, data: data as unknown as Snapshot }
}

export async function readBackupFile(file: File): Promise<ParsedBackup> {
  if (file.size > MAX_BACKUP_BYTES) throw new Error('Backup exceeds the 10 MiB limit. Choose a smaller backup.')
  return readBackup(await file.text())
}
