import { ArrowRightLeft, Download, Inbox } from 'lucide-react'
import { useState } from 'react'

import { Button, ConfirmDialog, DataTable, EmptyState, ErrorState, SkeletonRegion, SkeletonTable, type Column } from '@/components/shared'
import { friendlyError } from '@/lib/errors'
import { joinLink } from '@/lib/share'
import { notify } from '@/lib/toast'
import { useImportRows, useMoveRows } from '../hooks/use-imports'
import { listRows } from '../services/imports.service'
import type { ImportListedRow, ImportState, RowListKind } from '../types'
import { downloadCsv } from '../utils/csv-export'
import { displayName, placeLine, plural } from '../utils/labels'

const INTRO: Record<RowListKind, string> = {
  problems: 'These rows weren\'t imported. Download them, fix them in Excel, and upload them into the same group.',
  other_group: 'These people are already in another group, or waiting to join one. Move them here if this is where they belong.',
  outside_state: 'These rows are in another state, so a national admin needs to import them.',
  not_joined: 'These people were imported but haven\'t signed up yet. Share the join link with them by WhatsApp or print the list.',
}

const FILE: Record<RowListKind, string> = {
  problems: 'rows-not-imported',
  other_group: 'already-in-another-group',
  outside_state: 'outside-your-state',
  not_joined: 'not-joined-yet',
}

/** Every row of a list, page by page, as CSV rows. */
async function allRows(importId: string, kind: RowListKind) {
  const rows: ImportListedRow[] = []
  let joinCode: string | null = null
  let after = 0
  for (;;) {
    const page = await listRows(importId, kind, after, 5000)
    joinCode = page.join_code
    rows.push(...page.rows)
    if (page.rows.length < 5000) break
    after = page.rows[page.rows.length - 1]!.row_no
  }
  return { rows, joinCode }
}

function csvRows(kind: RowListKind, rows: ImportListedRow[], joinCode: string | null): unknown[][] {
  if (kind === 'not_joined') {
    const link = joinCode ? joinLink(joinCode) : ''
    return [['Full name', 'Phone number', 'Polling unit', 'Join link'], ...rows.map((r) => [r.full_name, r.phone, r.unit_name ?? '', link])]
  }
  return [
    ['Row', 'Problem', 'Full name', 'Phone number', 'Email', 'PU code', 'Polling unit', 'Ward', 'LGA', 'State', 'Chapter'],
    ...rows.map((r) => [r.row_no, r.note ?? r.problem ?? (r.other_group_name ? `In ${r.other_group_name}` : ''), r.full_name, r.phone, r.email, r.pu_code, r.pu_name, r.ward, r.lga, r.state, r.chapter]),
  ]
}

export function RowsPanel({ imp, kind }: { imp: ImportState; kind: RowListKind }) {
  const query = useImportRows(imp.id, kind)
  const move = useMoveRows(imp.id)
  const [downloading, setDownloading] = useState(false)
  const [confirmAll, setConfirmAll] = useState(false)
  const rows = query.data?.rows ?? []
  const canMove = kind === 'other_group' && (imp.status === 'done' || imp.status === 'importing')

  const download = async () => {
    setDownloading(true)
    try {
      const { rows: all, joinCode } = await allRows(imp.id, kind)
      downloadCsv(`${FILE[kind]}.csv`, csvRows(kind, all, joinCode))
      notify(`${plural(all.length, 'row')} downloaded`)
    } catch (error) {
      notify(friendlyError(error), 'error')
    } finally {
      setDownloading(false)
    }
  }

  return (
    <section>
      <p className="small muted">{INTRO[kind]}</p>
      {kind === 'problems' && <ProblemSummary imp={imp} />}
      <div className="flex flex-col gap-2 mt-3 sm:flex-row sm:flex-wrap">
        <Button icon={Download} loading={downloading} disabled={rows.length === 0} onClick={() => void download()}>
          {kind === 'not_joined' ? 'Download the share list' : 'Download as CSV'}
        </Button>
        {canMove && rows.length > 0 && (
          <Button variant="primary" icon={ArrowRightLeft} loading={move.isPending} onClick={() => setConfirmAll(true)}>Move everyone here</Button>
        )}
      </div>
      <div className="mt-4">
        {query.isLoading ? <SkeletonRegion label="Loading rows"><SkeletonTable /></SkeletonRegion>
          : query.error ? <ErrorState title="Couldn't load these rows" error={query.error} onRetry={() => void query.refetch()} />
          : rows.length === 0 ? <EmptyState icon={Inbox} title={EMPTY[kind]} />
          : (
            <>
              <DataTable rows={rows} rowKey={(row) => row.id} columns={columnsFor(kind, canMove, move.isPending ? move.variables?.[0] : undefined, (id) => move.mutate([id]))} />
              {rows.length === 50 && <p className="small faint mt-2">Showing the first 50. Download the CSV to see all {plural(totalFor(imp, kind), 'row')}.</p>}
            </>
          )}
      </div>
      <ConfirmDialog
        open={confirmAll} onOpenChange={setConfirmAll}
        title={`Move ${plural(imp.n_other_group, 'person', 'people')} into ${imp.group_name ?? 'this group'}?`}
        description="They leave their current group. Each old group's leader gets a notice. People who lead a group or hold a role there aren't moved."
        confirmLabel="Move them" onConfirm={() => { setConfirmAll(false); move.mutate(null) }}
      />
    </section>
  )
}

const EMPTY: Record<RowListKind, string> = {
  problems: 'Every row could be imported',
  other_group: 'Nobody here is in another group',
  outside_state: 'Every row is in your state',
  not_joined: 'Everyone has joined',
}

function totalFor(imp: ImportState, kind: RowListKind): number {
  switch (kind) {
    case 'problems': return imp.n_invalid + imp.n_duplicate + imp.n_leader_blocked
    case 'other_group': return imp.n_other_group
    case 'outside_state': return imp.n_outside_state
    default: return imp.n_roster_added
  }
}

/** Why rows were left out, counted (Miller: a few groups, not a long list). */
function ProblemSummary({ imp }: { imp: ImportState }) {
  const parts = [
    { n: imp.n_invalid, text: 'missing a name or a valid phone' },
    { n: imp.n_duplicate, text: 'repeat a phone from an earlier row' },
    { n: imp.n_leader_blocked, text: 'lead a group or are blocked from this one' },
  ].filter((part) => part.n > 0)
  if (!parts.length) return null
  return (
    <ul className="flex flex-wrap gap-2 mt-3">
      {parts.map((part) => (
        <li key={part.text} className="chip chip-rejected !normal-case !tracking-normal !font-sans !text-[.8125rem] !whitespace-normal">
          <span className="num">{part.n.toLocaleString()}</span> {part.text}
        </li>
      ))}
    </ul>
  )
}

function reasonOf(row: ImportListedRow): string {
  return row.note ?? row.problem ?? (row.other_group_name ? `In ${row.other_group_name}` : '')
}

function columnsFor(kind: RowListKind, canMove: boolean, movingId: string | undefined, onMove: (id: string) => void): Column<ImportListedRow>[] {
  const person: Column<ImportListedRow> = {
    key: 'person', header: 'Person', main: true,
    cell: (row) => (
      <div className="min-w-0">
        <div className="bold truncate">{row.full_name ?? 'No name'}</div>
        <div className="small muted mono">{row.phone || 'No phone'}</div>
      </div>
    ),
  }
  const rowNo: Column<ImportListedRow> = { key: 'row', header: 'Row', numeric: true, cell: (row) => <span className="num">{row.row_no.toLocaleString()}</span> }
  if (kind === 'not_joined') {
    return [person, { key: 'unit', header: 'Polling unit', cell: (row) => (row.unit_name ? displayName(row.unit_name) : <span className="faint">Not set yet</span>) }, rowNo]
  }
  const reason: Column<ImportListedRow> = {
    key: 'reason', header: kind === 'other_group' ? 'Now in' : 'Problem',
    cell: (row) => {
      const text = reasonOf(row) || placeLine(row.ward, row.lga, row.state)
      return kind === 'problems' || row.note?.startsWith("Can't move")
        ? <span className="chip chip-rejected !normal-case !tracking-normal !font-sans !text-[.8125rem] !whitespace-normal !flex-initial !inline-block max-w-[16rem] text-left leading-snug">{text}</span>
        : <span>{text}</span>
    },
  }
  const columns = [person, reason, rowNo]
  if (canMove) {
    columns.push({
      key: 'move', header: 'Action', numeric: true,
      cell: (row) => (row.note ? <span className="small faint">Can't move</span> : (
        <Button size="sm" loading={movingId === row.id} onClick={() => onMove(row.id)}>Move here</Button>
      )),
    })
  }
  return columns
}
