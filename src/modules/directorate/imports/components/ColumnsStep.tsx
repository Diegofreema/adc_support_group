import { Crown, Search, X } from 'lucide-react'

import { Banner, Button, Card, Checkbox, SearchInput, SelectInput, WizardActions } from '@/components/shared'
import type { NewImportFlow } from '../hooks/use-new-import'
import type { FileScan, ImportField, ImportMapping } from '../types'
import { IMPORT_FIELDS, type FieldInfo } from '../utils/columns'

const PREVIEW_ROWS = 5

/** Fields in small groups (Miller): what's needed, where they vote, extras. */
const GROUPS: { title: string; note?: string; fields: ImportField[] }[] = [
  { title: 'Needed', fields: ['fullName', 'phone'] },
  { title: 'Where they vote', note: 'A PU code works best. Otherwise the unit name with its ward, LGA and state.', fields: ['puCode', 'puName', 'ward', 'lga', 'state'] },
  { title: 'Extras', fields: ['chapter', 'email'] },
]

const FIELD: Record<ImportField, FieldInfo> = Object.fromEntries(IMPORT_FIELDS.map((info) => [info.field, info])) as Record<ImportField, FieldInfo>

/** The first value the file has in this column, to show the match is right. */
function sampleOf(scan: FileScan, header: string): string | null {
  if (!header) return null
  for (const row of scan.preview) {
    const value = row[header]?.trim()
    if (value) return value
  }
  return null
}

/** Step 3: which column is which, a preview, and (new group) the leader. */
export function ColumnsStep({ flow }: { flow: NewImportFlow }) {
  const { scan, mapping } = flow
  if (!scan || !mapping) return null
  const total = scan.rowCount.toLocaleString()
  return (
    <section className="mt-6">
      <h1 className="h1">Check the columns</h1>
      <p className="muted mt-1">We matched what we could from the headings. The grey text shows what the file has in that column, so you can see it's right.</p>

      <div className="stack mt-5" style={{ ['--stack' as string]: '16px' }}>
        {GROUPS.map((group) => (
          <Card flush key={group.title}>
            <div className="px-4 pt-3 pb-2 border-b border-[var(--line)]">
              <h2 className="small bold uppercase tracking-wide text-[var(--text-2)]">{group.title}</h2>
              {group.note && <p className="small muted mt-0.5">{group.note}</p>}
            </div>
            {group.fields.map((field) => <MappingRow key={field} info={FIELD[field]} scan={scan} mapping={mapping} onMap={flow.mapField} />)}
          </Card>
        ))}
      </div>

      <Preview scan={scan} mapping={mapping} total={total} />

      {flow.mode === 'new_group' && <LeaderPicker flow={flow} />}

      {mapping.chapter && flow.mode === 'new_group' && (
        <div className="mt-5">
          <Checkbox checked={flow.createChapters} onChange={(event) => flow.setCreateChapters(event.target.checked)}>
            Create chapters from the file's chapter names
          </Checkbox>
        </div>
      )}

      {flow.columnsError && <Banner tone="danger" className="mt-4 anim-shake">{flow.columnsError}</Banner>}
      <WizardActions onBack={flow.back} nextLabel={`Send ${total} rows`} onNext={flow.next} loading={flow.starting} />
    </section>
  )
}

interface MappingRowProps {
  info: FieldInfo
  scan: FileScan
  mapping: ImportMapping
  onMap: NewImportFlow['mapField']
}

/** Label and sample on the left, one fixed width dropdown on the right; stacked on phones. */
function MappingRow({ info, scan, mapping, onMap }: MappingRowProps) {
  const { field, label, required, hint } = info
  const header = mapping[field]
  const sample = sampleOf(scan, header)
  const used = new Set(Object.values(mapping).filter(Boolean))
  const id = `map-${field}`
  return (
    <div className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:gap-4 [&+&]:border-t [&+&]:border-[var(--line)]">
      <div className="min-w-0 grow">
        <label htmlFor={id} className="bold">
          {label}
          {required && <span className="small faint font-normal"> · needed</span>}
        </label>
        <div className="small muted truncate">
          {header
            ? (sample ? <>For example <span className={`text-[var(--text)] ${field === 'phone' || field === 'puCode' ? 'mono' : ''}`}>{sample}</span></> : 'Empty in the first rows')
            : (hint ?? 'Not in this file')}
        </div>
      </div>
      <div className="w-full sm:w-56 shrink-0">
        <SelectInput
          id={id} value={header} className="w-full"
          placeholder={required ? 'Choose a column' : undefined}
          options={[
            ...(required ? [] : [{ value: '', label: 'Not in this file' }]),
            ...scan.headers.map((h) => ({ value: h, label: used.has(h) && header !== h ? `${h} (used)` : h })),
          ]}
          onChange={(event) => onMap(field, event.target.value)}
        />
      </div>
    </div>
  )
}

function Preview({ scan, mapping, total }: { scan: FileScan; mapping: ImportMapping; total: string }) {
  const fields = IMPORT_FIELDS.filter(({ field }) => mapping[field])
  if (fields.length === 0) return null
  const rows = scan.preview.slice(0, PREVIEW_ROWS)
  return (
    <div className="mt-6">
      <div className="row-between mb-2">
        <h2 className="small bold uppercase tracking-wide text-[var(--text-2)]">Preview</h2>
        <span className="small faint num">First {rows.length} of {total} rows</span>
      </div>
      <Card flush>
        <div className="table-scroll">
          <table className="table [&_td]:whitespace-nowrap [&_td]:py-2.5">
            <thead>
              <tr>{fields.map(({ field, label }) => <th key={field} scope="col">{label}</th>)}</tr>
            </thead>
            <tbody>
              {rows.map((row, index) => (
                <tr key={index}>
                  {fields.map(({ field }) => (
                    <td key={field} className={field === 'phone' || field === 'puCode' ? 'mono' : undefined}>
                      {row[mapping[field]] || <span className="faint">Empty</span>}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
      {fields.length > 4 && <p className="small faint mt-1.5">Scroll the table sideways to see all {fields.length} columns.</p>}
    </div>
  )
}

function LeaderPicker({ flow }: { flow: NewImportFlow }) {
  const { leader } = flow
  return (
    <Card className="mt-6">
      <div className="flex items-start gap-3">
        <span className="icon-tile amber shrink-0"><Crown className="i" aria-hidden /></span>
        <div className="min-w-0 grow">
          <h2 className="bold">Who leads this group? <span className="small muted font-normal">Optional</span></h2>
          <p className="small muted mt-0.5">Search the file by name or phone. If they have no account yet, we make one; they get in with "Forgot password" on their phone. Or skip this, and a super admin can appoint a leader from the group's members later.</p>
        </div>
      </div>
      {leader ? (
        <div className="flex items-center gap-3 mt-4 p-3 rounded-[var(--r-sm)] bg-[var(--green-soft)] border border-[var(--green-line)] anim-pop">
          <div className="min-w-0 grow">
            <div className="bold truncate">{leader.fullName || 'No name'}</div>
            <div className="small muted mono">{leader.phone} · row {leader.rowNo}</div>
          </div>
          <Button size="sm" icon={X} onClick={() => flow.setLeader(null)}>Change</Button>
        </div>
      ) : (
        <div className="mt-4">
          <SearchInput value={flow.leaderQuery} onChange={flow.setLeaderQuery} placeholder="Type a name or phone number" />
          {flow.leaderQuery.trim().length >= 2 && (
            <Card flush className="mt-2">
              <ul aria-live="polite">
                {flow.leadersLoading && <li className="small muted px-4 py-3">Searching the file…</li>}
                {!flow.leadersLoading && flow.leaderOptions.length === 0 && (
                  <li className="small muted px-4 py-3 flex items-center gap-2"><Search className="i i-sm" aria-hidden />No one in the file matches that.</li>
                )}
                {flow.leaderOptions.map((candidate) => (
                  <li key={candidate.rowNo} className="[&+&]:border-t [&+&]:border-[var(--line)]">
                    <button type="button" className="w-full text-left px-4 py-3 min-h-12 hover:bg-[var(--surface-3)] active:scale-[0.99] transition-transform"
                      onClick={() => { flow.setLeader(candidate); flow.setLeaderQuery('') }}>
                      <span className="bold block truncate">{candidate.fullName || 'No name'}</span>
                      <span className="small muted mono">{candidate.phone} · row {candidate.rowNo}</span>
                    </button>
                  </li>
                ))}
              </ul>
              {flow.leaderOptions.length === 20 && <p className="small faint px-4 py-2 border-t border-[var(--line)]">Showing the first 20. Type more to narrow it down.</p>}
            </Card>
          )}
          {flow.leaderQuery.trim().length < 2 && <p className="small faint mt-2">Type at least 2 letters, or 4 digits of a phone number.</p>}
        </div>
      )}
    </Card>
  )
}
