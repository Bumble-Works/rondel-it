import { useEffect, useRef, useState } from 'react'
import { importBackupData, type ImportResult } from '../../services/backup/importBackup'
import { readBackupFile, type ParsedBackup } from '../../services/backup/previewBackup'
import { formatTime } from '../../shared/formatTime'
import { Button } from '../../shared/ui/Button'
import './BackupImport.css'

const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? '' : 's'}`

function describe(result: ImportResult): string {
  const parts = [`${plural(result.added, 'item')} added`, `${result.updated} updated`]
  if (result.removed) parts.push(`${result.removed} removed by newer deletions in the backup`)
  return `Backup added to your data: ${parts.join(', ')}.${result.settingsChanged ? ' Settings updated.' : ''}`
}

interface Props {
  /** Called after imported data was saved, so the app reloads it and syncs. */
  onImported: () => void
}

export function BackupImport({ onImported }: Props) {
  const request = useRef(0)
  const input = useRef<HTMLInputElement>(null)
  const resultMessage = useRef<HTMLParagraphElement>(null)
  const [backup, setBackup] = useState<ParsedBackup | null>(null)
  const [result, setResult] = useState<ImportResult | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  // Add and Cancel remove the focused button; keep keyboard focus in place.
  useEffect(() => { if (result) resultMessage.current?.focus() }, [result])
  const reset = () => {
    request.current++
    setBusy(false)
    setBackup(null)
    setError('')
    if (input.current) input.current.value = ''
  }
  const inspect = async (file: File) => {
    const current = ++request.current
    setBackup(null)
    setResult(null)
    setError('')
    setBusy(true)
    try {
      const parsed = await readBackupFile(file)
      if (current === request.current) setBackup(parsed)
    } catch (cause) {
      if (current === request.current) setError(cause instanceof Error ? cause.message : 'Could not read this file. Choose it again.')
    } finally {
      if (current === request.current) setBusy(false)
    }
  }
  const add = () => {
    if (!backup) return
    try {
      const imported = importBackupData(backup.data)
      reset()
      setResult(imported)
      onImported()
    } catch (cause) {
      console.error('[rondel] Backup import failed', cause)
      setError('Could not add the backup. Check available storage, then try again.')
    }
  }
  const preview = backup?.preview
  return <div className="backup-import">
    <label htmlFor="backup-import-file">Import a backup (JSON, up to 10 MiB)</label>
    <input ref={input} id="backup-import-file" type="file" accept=".json,application/json"
      onChange={event => { const file = event.target.files?.[0]; if (file) void inspect(file) }} />
    <p className="settings-hint">The whole file is checked before anything changes. Importing adds the backup to your current data: for each item the newer version is kept, so nothing newer here is lost.</p>
    {error && <p role="alert">{error}</p>}
    {/* One status region, always mounted, so screen readers announce each change in it. */}
    <div role="status" className="backup-import-status">
      {busy && <p>Checking backup…</p>}
      {result && <p ref={resultMessage} tabIndex={-1}>{describe(result)}</p>}
      {preview && <>
        <p>Backup checked. Exported: <time dateTime={preview.exportedAt}>{formatTime(preview.exportedAt)}</time></p>
        <dl><dt>Tasks</dt><dd>{preview.tasks}</dd><dt>Tags</dt><dd>{preview.tags}</dd>
          <dt>Recurring rules</dt><dd>{preview.rules}</dd><dt>Deletion markers</dt><dd>{preview.deletions}</dd></dl>
      </>}
    </div>
    <div className="backup-import-actions">
      {preview && <Button variant="primary" onClick={add}>Add to my data</Button>}
      {(busy || error || preview) && <Button onClick={() => { reset(); input.current?.focus() }}>Cancel</Button>}
    </div>
  </div>
}
