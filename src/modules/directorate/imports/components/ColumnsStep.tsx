import { Crown, Search } from 'lucide-react'

import { Banner, Button, Card, CardHead, Checkbox, SearchInput, SelectInput, WizardActions } from '@/components/shared'
import type { NewImportFlow } from '../hooks/use-new-import'
import type { ImportField } from '../types'
import { IMPORT_FIELDS } from '../utils/columns'

/** Step 3: which column is which, a preview, and (new group) the leader. */
export function ColumnsStep({ flow }: { flow: NewImportFlow }) {
  const { scan, mapping } = flow
  if (!scan || !mapping) return null
  const used = new Set(Object.values(mapping).filter(Boolean))
  const previewFields = IMPORT_FIELDS.filter(({ field }) => mapping[field])
  const total = scan.rowCount.toLocaleString()
  return (
    <section className="mt-6">
      <h1 className="h1">Check the columns</h1>
      <p className="muted mt-1">We matched what we could from the headings. Change any that are wrong.</p>

      <Card flush className="mt-5">
        {IMPORT_FIELDS.map(({ field, label, required, hint }) => (
          <div key={field} className="setting">
            <div className="grow">
              <span className="bold">{label}</span>
              {required && <span className="small faint"> · needed</span>}
              {hint && <div className="small faint">{hint}</div>}
            </div>
            <SelectInput
              small aria-label={`Column for ${label}`} value={mapping[field]}
              placeholder={required ? 'Choose' : undefined}
              options={[
                ...(required ? [] : [{ value: '', label: 'Not in this file' }]),
                ...scan.headers.map((header) => ({
                  value: header,
                  label: used.has(header) && mapping[field] !== header ? `${header} (used)` : header,
                })),
              ]}
              onChange={(event) => flow.mapField(field as ImportField, event.target.value)}
            />
          </div>
        ))}
      </Card>

      {previewFields.length > 0 && (
        <Card flush className="mt-5">
          <CardHead title={`First ${scan.preview.length} of ${total}`} />
          <div className="table-scroll">
            <table className="table">
              <thead>
                <tr>{previewFields.map(({ field, label }) => <th key={field} scope="col">{label}</th>)}</tr>
              </thead>
              <tbody>
                {scan.preview.map((row, index) => (
                  <tr key={index}>
                    {previewFields.map(({ field }) => <td key={field}>{row[mapping[field]] || <span className="faint">empty</span>}</td>)}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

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

function LeaderPicker({ flow }: { flow: NewImportFlow }) {
  const { leader } = flow
  return (
    <Card className="mt-5">
      <div className="row">
        <Crown className="i" aria-hidden />
        <div className="grow">
          <div className="bold">Who leads this group?</div>
          <p className="small muted">Search the file by name or phone. If they have no account yet, we make one; they get in with "Forgot password" on their phone.</p>
        </div>
      </div>
      {leader ? (
        <div className="row-between mt-3 anim-pop">
          <div>
            <div className="bold">{leader.fullName || 'No name'}</div>
            <div className="small muted mono">{leader.phone} · row {leader.rowNo}</div>
          </div>
          <Button size="sm" onClick={() => flow.setLeader(null)}>Change</Button>
        </div>
      ) : (
        <div className="mt-3">
          <SearchInput value={flow.leaderQuery} onChange={flow.setLeaderQuery} placeholder="Type a name or phone number" />
          {flow.leaderQuery.trim().length >= 2 && (
            <ul className="list mt-2" aria-live="polite">
              {flow.leadersLoading && <li className="small muted p-3">Searching the file…</li>}
              {!flow.leadersLoading && flow.leaderOptions.length === 0 && (
                <li className="small muted p-3"><Search className="i i-sm" aria-hidden /> No one in the file matches that.</li>
              )}
              {flow.leaderOptions.map((candidate) => (
                <li key={candidate.rowNo}>
                  <button type="button" className="w-full text-left p-3 min-h-12 hover:bg-[var(--surface-2)] rounded"
                    onClick={() => { flow.setLeader(candidate); flow.setLeaderQuery('') }}>
                    <span className="bold">{candidate.fullName || 'No name'}</span>
                    <span className="small muted mono"> · {candidate.phone} · row {candidate.rowNo}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </Card>
  )
}
