import { ArrowRightLeft, Download, Inbox } from 'lucide-react'
import { useState } from 'react'

import { Button, Card, ConfirmDialog, EmptyState, ErrorState, SkeletonRegion, SkeletonTable } from '@/components/shared'
import { friendlyError } from '@/lib/errors'
import { joinLink } from '@/lib/share'
import { notify } from '@/lib/toast'
import { useImportRows, useMoveRows } from '../hooks/use-imports'
import { listRows } from '../services/imports.service'
import type { ImportListedRow, ImportState, RowListKind } from '../types'
import { downloadCsv } from '../utils/csv-export'
import { placeLine, plural } from '../utils/labels'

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
      <div className="row wrap mt-3">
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
          : rows.length === 0 ? <EmptyState icon={Inbox} title="Nothing here" />
          : (
            <Card flush>
              <ul className="list">
                {rows.map((row) => (
                  <li key={row.id} className="row-between p-3 min-h-14">
                    <div className="grow">
                      <div className="bold">{row.full_name ?? 'No name'} <span className="small faint num">· row {row.row_no}</span></div>
                      <div className="small muted mono">{row.phone ?? 'No phone'}</div>
                      <div className="small">
                        {kind === 'not_joined' ? (row.unit_name ?? 'No polling unit yet')
                          : row.note ?? row.problem ?? (row.other_group_name ? `In ${row.other_group_name}` : placeLine(row.ward, row.lga, row.state))}
                      </div>
                    </div>
                    {canMove && !row.note && (
                      <Button size="sm" loading={move.isPending && move.variables?.[0] === row.id} onClick={() => move.mutate([row.id])}>Move</Button>
                    )}
                  </li>
                ))}
              </ul>
              {rows.length === 50 && <p className="small faint p-3">Showing the first 50. Download the CSV for all of them.</p>}
            </Card>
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
