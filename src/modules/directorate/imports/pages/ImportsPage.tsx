import { Link, useNavigate } from '@tanstack/react-router'
import { FileSpreadsheet, Plus } from 'lucide-react'
import { useState } from 'react'

import {
  Button, DataTable, EmptyState, ErrorState, PageHeader, Progress, SkeletonRegion, SkeletonTable, StatusChip, type Column,
} from '@/components/shared'
import { formatDay } from '@/lib/format'
import { useImportList } from '../hooks/use-imports'
import type { ImportListRow } from '../types'
import { STATUS_LABEL, STATUS_TONE } from '../utils/labels'

function progressOf(row: ImportListRow): { value: number; max: number } {
  if (row.status === 'uploading') return { value: row.rows_received, max: row.rows_expected }
  if (row.status === 'checking') return { value: row.rows_checked, max: row.rows_expected }
  return { value: row.rows_written, max: row.rows_expected }
}

const COLUMNS: Column<ImportListRow>[] = [
  {
    key: 'group', header: 'Group', main: true,
    cell: (row) => (
      <div>
        <div className="bold">{row.group_name ?? 'New group'}</div>
        <div className="small muted">{row.file_name} · {row.created_by_name ?? 'staff'} · {formatDay(row.created_at)}</div>
      </div>
    ),
  },
  { key: 'status', header: 'Status', cell: (row) => <StatusChip status={STATUS_TONE[row.status]} label={row.pause_reason ? 'Paused' : STATUS_LABEL[row.status]} /> },
  {
    key: 'progress', header: 'Progress',
    cell: (row) => {
      const p = progressOf(row)
      return ['uploading', 'checking', 'importing'].includes(row.status)
        ? <div className="min-w-32"><Progress small value={p.value} max={Math.max(p.max, 1)} label="Progress" /></div>
        : <span className="num">{row.rows_expected.toLocaleString()} rows</span>
    },
  },
  { key: 'units', header: 'Units to fix', numeric: true, cell: (row) => (row.n_units_open ? row.n_units_open.toLocaleString() : <span className="faint">None</span>) },
]

export function ImportsPage() {
  const navigate = useNavigate()
  const [page, setPage] = useState(1)
  const query = useImportList(null, page)
  const rows = query.data?.rows ?? []
  const total = query.data?.total ?? 0
  const newButton = <Button asChild variant="primary" icon={Plus}><Link to="/admin/imports/new">Import from CSV</Link></Button>
  return (
    <>
      <PageHeader title="Imports" subtitle="Bring in whole member lists from CSV files." actions={newButton} />
      <div className="mt-4">
        {query.isLoading ? <SkeletonRegion label="Loading imports"><SkeletonTable /></SkeletonRegion>
          : query.error ? <ErrorState title="Couldn't load the imports" error={query.error} onRetry={() => void query.refetch()} />
          : rows.length === 0 ? <EmptyState icon={FileSpreadsheet} title="No imports yet" description="Import a support group's members from a CSV file." action={newButton} />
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
