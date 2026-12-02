import { CircleCheckBig, Clock, Loader, RotateCcw, Upload } from 'lucide-react'
import { useState } from 'react'

import { Banner, Button, Card, ConfirmDialog, Dropzone, Progress } from '@/components/shared'
import { useConfirmImport, useImportActions } from '../hooks/use-imports'
import { useResumeUpload } from '../hooks/use-upload'
import type { ImportState } from '../types'
import { importableCount, plural } from '../utils/labels'

const CHECK_PHASE: Record<string, string> = {
  validate: 'Checking names and phone numbers',
  dedupe: 'Looking for the same phone twice',
  groups: 'Grouping polling unit spellings',
  match: 'Matching polling units',
  link: 'Putting the matches together',
}

/** The one thing happening now, and the one action that moves it on. */
export function StatusPanel({ imp }: { imp: ImportState }) {
  switch (imp.status) {
    case 'uploading': return <UploadingPanel imp={imp} />
    case 'checking': return <CheckingPanel imp={imp} />
    case 'review': return <ReviewPanel imp={imp} />
    case 'queued': return <WorkingCard icon={Clock} title={imp.queue_position ? `Waiting, ${plural(imp.queue_position, 'import')} ahead of this one` : 'Starting soon'}
      note="Imports bring members in one at a time so the app stays fast for everyone." />
    case 'importing': return <ImportingPanel imp={imp} />
    case 'done': return <DonePanel imp={imp} />
    case 'undoing': return <WorkingCard icon={RotateCcw} title="Undoing this import" note="People who already joined stay in the group." spin />
    case 'undone': return <Banner tone="info" title="This import was undone">Its members and waiting people were removed. Nothing was deleted; the history is kept.</Banner>
    case 'cancelled': return <Banner tone="info" title="This import was cancelled">Nobody from this file was added.</Banner>
    case 'failed': return <FailedPanel imp={imp} />
    default: return null
  }
}

function WorkingCard({ icon: Icon, title, note, spin, value, max }: {
  icon: typeof Loader; title: string; note?: string; spin?: boolean; value?: number; max?: number
}) {
  return (
    <Card>
      <div className="flex items-start gap-3">
        <Icon className={`i mt-0.5 shrink-0 ${spin ? 'motion-safe:animate-spin' : ''}`} aria-hidden />
        <div className="min-w-0 grow">
          <div className="bold num" aria-live="polite">{title}</div>
          {note && <p className="small muted mt-0.5">{note}</p>}
        </div>
      </div>
      {/* An empty bar looks broken: show it once something has moved. */}
      {value !== undefined && max !== undefined && value > 0 && (
        <div className="mt-4"><Progress value={value} max={Math.max(max, 1)} label={title} /></div>
      )}
    </Card>
  )
}

/** Checking runs in the worker, which starts at the top of each minute. */
function CheckingPanel({ imp }: { imp: ImportState }) {
  const started = !(imp.phase === 'validate' && imp.cursor_row_no === 0)
  if (!started) {
    return <WorkingCard icon={Clock} title="Waiting to start checking"
      note="Checking starts within a minute and runs in the background. You can leave this page and come back." />
  }
  return <WorkingCard icon={Loader} spin title={CHECK_PHASE[imp.phase ?? ''] ?? 'Checking the file'}
    value={imp.phase === 'validate' || imp.phase === 'link' ? imp.cursor_row_no : undefined} max={imp.rows_expected}
    note="This runs in the background. You can leave this page and come back." />
}

function UploadingPanel({ imp }: { imp: ImportState }) {
  const { resume, progress, error, checking } = useResumeUpload(imp.id)
  if (progress && !error) {
    return <WorkingCard icon={Upload} title={`${progress.sent.toLocaleString()} of ${progress.total.toLocaleString()} rows sent`}
      note="Keep this page open until it finishes." value={progress.sent} max={progress.total} />
  }
  if (!imp.stopped) {
    return <WorkingCard icon={Upload} title={`${imp.rows_received.toLocaleString()} of ${imp.rows_expected.toLocaleString()} rows sent`}
      note="The file is being sent from the browser that started it." value={imp.rows_received} max={imp.rows_expected} />
  }
  return (
    <Card>
      <div className="bold num">Upload stopped at {imp.rows_received.toLocaleString()} of {imp.rows_expected.toLocaleString()} rows</div>
      {imp.is_mine ? (
        <>
          <p className="small muted mt-1">Choose the same file to carry on. Only the missing rows are sent.</p>
          <div className="mt-4">
            <Dropzone label={checking ? 'Checking the file…' : 'Choose the same file, or drop it here'} hint={imp.file_name} accept=".csv,text/csv" onFile={(file) => void resume(file)} />
          </div>
        </>
      ) : <p className="small muted mt-1">Only the person who started it can carry on.</p>}
      {error && <Banner tone="danger" className="mt-4 anim-shake">{error}</Banner>}
      <CancelButton imp={imp} />
    </Card>
  )
}

function ReviewPanel({ imp }: { imp: ImportState }) {
  const confirm = useConfirmImport(imp.id)
  const count = importableCount(imp)
  const toFix = imp.n_suggested + imp.n_unmatched
  const cant = imp.n_invalid + imp.n_duplicate + imp.n_outside_state
  return (
    <Card className="anim-rise">
      <div className="flex items-start gap-3">
        <CircleCheckBig className="i mt-0.5 shrink-0 text-[var(--green)]" aria-hidden />
        <div className="min-w-0 grow">
          <div className="bold">Checked. {plural(count, 'person', 'people')} can be imported.</div>
          <ul className="small muted mt-1 space-y-0.5">
            <li>
              {toFix > 0
                ? `${plural(toFix, 'person', 'people')} still need${toFix === 1 ? 's' : ''} a polling unit. You can import now and fix them after; they join without a unit until you do.`
                : 'Every polling unit was matched.'}
            </li>
            {cant > 0 && <li>{plural(cant, 'row')} can't be imported. See "Can't import" below.</li>}
          </ul>
        </div>
      </div>
      {imp.mode === 'new_group' && (
        <p className="small mt-3 pl-8">
          {imp.leader_row
            ? <>Leader: <span className="bold">{imp.leader_row.full_name}</span> <span className="mono muted">{imp.leader_row.phone}</span></>
            : <span className="muted">No leader picked. A super admin can appoint one from the group's members later.</span>}
        </p>
      )}
      <div className="flex flex-col-reverse gap-2 mt-4 sm:flex-row sm:items-center sm:pl-8">
        <CancelButton imp={imp} inline />
        <Button variant="primary" size="lg" className="w-full sm:w-auto sm:order-first" loading={confirm.isPending} disabled={count === 0} onClick={() => confirm.mutate()}>
          {imp.mode === 'new_group' ? `Create the group and import ${count.toLocaleString()}` : `Import ${plural(count, 'person', 'people')}`}
        </Button>
      </div>
    </Card>
  )
}

function ImportingPanel({ imp }: { imp: ImportState }) {
  const { retry } = useImportActions(imp.id)
  const total = Math.max(importableCount(imp), 1)
  if (imp.pause_reason) {
    return (
      <Banner tone="warn" title="Paused">
        <p>{imp.pause_reason}</p>
        <Button className="mt-3" size="sm" icon={RotateCcw} loading={retry.isPending} onClick={() => retry.mutate()}>Try again</Button>
      </Banner>
    )
  }
  return <WorkingCard icon={Loader} spin title={`Importing: ${imp.rows_written.toLocaleString()} of ${total.toLocaleString()}`}
    note="This runs in the background. You can leave this page." value={imp.rows_written} max={total} />
}

function DonePanel({ imp }: { imp: ImportState }) {
  return (
    <Banner tone="success" title="Import finished" className="anim-pop">
      {[
        imp.n_member_added > 0 && `${plural(imp.n_member_added, 'person', 'people')} added as members.`,
        imp.n_roster_added > 0 && `${plural(imp.n_roster_added, 'person', 'people')} will join when they sign up with their phone number.`,
      ].filter(Boolean).join(' ') || (imp.n_other_group > 0
        ? `Nobody new was added. ${plural(imp.n_other_group, 'person is', 'people are')} already in another group; see "In another group" to move them here.`
        : 'Everyone in the file was already in this group.')}
      {imp.fixes_pending > 0 && <span className="block mt-1">Applying your unit fixes…</span>}
    </Banner>
  )
}

function FailedPanel({ imp }: { imp: ImportState }) {
  const { retry } = useImportActions(imp.id)
  return (
    <Banner tone="danger" title="This import stopped" className="anim-shake">
      <p>{imp.pause_reason ?? 'Something went wrong while it was running. Nothing is lost; press Try again to carry on from where it stopped.'}</p>
      <Button className="mt-3" size="sm" icon={RotateCcw} loading={retry.isPending} onClick={() => retry.mutate()}>Try again</Button>
    </Banner>
  )
}

function CancelButton({ imp, inline }: { imp: ImportState; inline?: boolean }) {
  const { cancel } = useImportActions(imp.id)
  const [open, setOpen] = useState(false)
  return (
    <>
      <Button variant="ghost" className={inline ? 'w-full sm:w-auto' : 'mt-3'} loading={cancel.isPending} onClick={() => setOpen(true)}>
        Cancel this import
      </Button>
      <ConfirmDialog
        open={open} onOpenChange={setOpen} destructive
        title="Cancel this import?"
        description="Nobody from this file will be added. You can't restart it; you'd upload the file again."
        confirmLabel="Cancel the import" cancelLabel="Keep it"
        onConfirm={() => { setOpen(false); cancel.mutate() }}
      />
    </>
  )
}
