import { mergeSnapshots, type Collection, type Snapshot } from '../../domain/sync'
import { exportSnapshot, importSnapshot, withStoreRollback } from '../storage/localStore'

export interface ImportResult {
  /** Tasks, tags and rules that weren't here before. */
  added: number
  /** Existing items replaced by a newer version from the backup. */
  updated: number
  /** Items removed by a newer deletion in the backup. */
  removed: number
  settingsChanged: boolean
}

const COLLECTIONS: Collection[] = ['tasks', 'tags', 'rules']

/**
 * Adds a validated backup to the current data with sync's merge: the newer
 * edit of each item wins and deletions follow the sync rules, so nothing newer
 * here is lost. Folder sync then shares the result like any other change.
 */
export function importBackupData(backup: Snapshot): ImportResult {
  // No awaits between reading and saving, so edits made meanwhile can't be lost.
  const local = exportSnapshot()
  const merged = mergeSnapshots([local, backup])
  const result: ImportResult = { added: 0, updated: 0, removed: 0, settingsChanged: false }
  for (const collection of COLLECTIONS) {
    const before = new Map((local[collection] as { id: string }[]).map((record) => [record.id, JSON.stringify(record)]))
    const after = new Set<string>()
    for (const record of merged[collection] as { id: string }[]) {
      after.add(record.id)
      const previous = before.get(record.id)
      if (previous === undefined) result.added++
      else if (previous !== JSON.stringify(record)) result.updated++
    }
    for (const id of before.keys()) if (!after.has(id)) result.removed++
  }
  result.settingsChanged = JSON.stringify(merged.settings) !== JSON.stringify(local.settings)
  // importSnapshot writes several keys; a failure partway must change nothing.
  if (JSON.stringify(merged) !== JSON.stringify(mergeSnapshots([local]))) withStoreRollback(() => importSnapshot(merged))
  return result
}
