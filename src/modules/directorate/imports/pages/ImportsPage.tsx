import { Link, useNavigate } from '@tanstack/react-router'
import { FileSpreadsheet, Plus } from 'lucide-react'
import { useState } from 'react'

import {
  Button, DataTable, EmptyState, ErrorState, FilterPills, PageHeader, Progress, SkeletonRegion, SkeletonTable, StatusChip,
  type Column, type PillOption,
} from '@/components/shared'
import { formatDay } from '@/lib/format'
import { useImportList } from '../hooks/use-imports'
import type { ImportListRow } from '../types'
import { STATUS_LABEL, STATUS_TONE } from '../utils/labels'

const OPEN: ImportListRow['status'][] = ['review', 'queued', 'importing', 'done']

type Filter = 'all' | 'active' | 'done'
const FILTERS: PillOption<Filter>[] = [
  { value: 'all', label: 'All' },
  { value: 'active', label: 'In progress' },
  { value: 'done', label: 'Done' },
]

function progressOf(row: ImportListRow): { value: number; max: number } {
  if (row.status === 'uploading') return { value: row.rows_received, max: row.rows_expected }
  if (row.status === 'checking') return { value: row.rows_checked, max: row.rows_expected }
  return { value: row.rows_written, max: row.rows_expected }
}

const COLUMNS: Column<ImportListRow>[] = [
  {
    key: 'group', header: 'Group', main: true,
    cell: (row) => (
      // A width cap, so a very long file name shortens instead of widening the table.
      <div className="min-w-0 max-w-[calc(100vw-6rem)] sm:max-w-[24rem]">
        <div className="bold truncate">{row.group_name ?? 'New group'}</div>
        <div className="small muted truncate" title={row.file_name}>{row.file_name}</div>
        <div className="small faint">{row.created_by_name ?? 'Staff'} · {formatDay(row.created_at)}</div>
      </div>
    ),
  },
  { key: 'status', header: 'Status', cell: (row) => <StatusChip status={STATUS_TONE[row.status]} label={row.pause_reason ? 'Paused' : STATUS_LABEL[row.status]} /> },
  {
    key: 'rows', header: 'Rows',
    cell: (row) => {
      const p = progressOf(row)
      return ['uploading', 'checking', 'importing'].includes(row.status)
        ? (
          <div className="w-full sm:w-32">
            <Progress small value={p.value} max={Math.max(p.max, 1)} label="Progress" />
            <div className="small muted num mt-1">{p.value.toLocaleString()} of {p.max.toLocaleString()}</div>
          </div>
        )
        : <span className="num">{row.rows_expected.toLocaleString()}</span>
    },
  },
  {
    key: 'units', header: 'Units to fix', numeric: true,
    // Only open imports still have units to fix; undone or cancelled ones show None.
    cell: (row) => (OPEN.includes(row.status) && row.n_units_open
      ? <span className="num bold">{row.n_units_open.toLocaleString()}</span>
      : <span className="faint">None</span>),
  },
]

export function ImportsPage() {
  const navigate = useNavigate()
  const [page, setPage] = useState(1)
  const [filter, setFilter] = useState<Filter>('all')
  const query = useImportList(filter === 'all' ? null : filter, page)
  const rows = query.data?.rows ?? []
  const total = query.data?.total ?? 0
  const newButton = <Button asChild variant="primary" icon={Plus}><Link to="/admin/imports/new">Import from CSV</Link></Button>
  return (
    <>
      <PageHeader title="Imports" subtitle="Bring in whole member lists from CSV files." actions={newButton} />
      <FilterPills label="Show" options={FILTERS} value={filter} onChange={(next) => { setFilter(next); setPage(1) }} />
      <div className="mt-4">
        {query.isLoading ? <SkeletonRegion label="Loading imports"><SkeletonTable /></SkeletonRegion>
          : query.error ? <ErrorState title="Couldn't load the imports" error={query.error} onRetry={() => void query.refetch()} />
          : rows.length === 0 ? (filter === 'all'
            ? <EmptyState icon={FileSpreadsheet} title="No imports yet" description="Import a support group's members from a CSV file." action={newButton} />
            : <EmptyState icon={FileSpreadsheet} title={filter === 'active' ? 'Nothing in progress' : 'No finished imports yet'} />)
          : <DataTable rows={rows} columns={COLUMNS} rowKey={(row) => row.id}
              onRowClick={(row) => void navigate({ to: '/admin/imports/$importId', params: { importId: row.id } })} />}
      </div>
      {total > 20 && (
        <div className="row-between mt-4">
          <Button size="sm" disabled={page === 1} onClick={() => setPage(page - 1)}>Previous</Button>
          <span className="small muted num">Page {page} of {Math.ceil(total / 20)}</span>
          <Button size="sm" disabled={page * 20 >= total} onClick={() => setPage(page + 1)}>Next</Button>
        </div>
      )}
    </>
  )
}
