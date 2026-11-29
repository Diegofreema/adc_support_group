import { getRouteApi, Link } from '@tanstack/react-router'
import { FileSpreadsheet } from 'lucide-react'
import { useState } from 'react'

import { EmptyState, ErrorState, PageHeader, PageLoader, StatGrid, StatusChip, Tabs, type TabItem } from '@/components/shared'
import { FixUnitsPanel } from '../components/FixUnitsPanel'
import { RowsPanel } from '../components/RowsPanel'
import { StatusPanel } from '../components/StatusPanel'
import { UndoSection } from '../components/UndoSection'
import { useImportStatus } from '../hooks/use-imports'
import type { ImportState, RowListKind } from '../types'
import { cantImportCount, STATUS_LABEL, STATUS_TONE } from '../utils/labels'

const route = getRouteApi('/admin/imports/$importId')

type Tab = 'fix' | RowListKind

const CHECKED: ImportState['status'][] = ['review', 'queued', 'importing', 'done', 'undoing', 'undone', 'failed']

export function ImportPage() {
  const { importId } = route.useParams()
  const { data: imp, error, refetch } = useImportStatus(importId)
  if (error && !imp) {
    return /couldn't find/i.test(error.message)
      ? <EmptyState icon={FileSpreadsheet} title="Import not found" action={<Link to="/admin/imports" className="btn">All imports</Link>} />
      : <ErrorState title="Couldn't load this import" error={error} onRetry={() => void refetch()} />
  }
  if (!imp) return <PageLoader shape="detail" label="Loading the import" />
  return <ImportDetails imp={imp} />
}

function ImportDetails({ imp }: { imp: ImportState }) {
  const checked = CHECKED.includes(imp.status) && imp.rows_checked > 0
  const written = ['importing', 'done', 'undoing', 'undone'].includes(imp.status)
  const tabs: TabItem<Tab>[] = [
    { value: 'fix', label: 'Fix units', count: imp.n_suggested + imp.n_unmatched },
    { value: 'problems', label: "Can't import", count: cantImportCount(imp) + imp.n_leader_blocked },
    ...(written ? [{ value: 'other_group' as Tab, label: 'In another group', count: imp.n_other_group }] : []),
    ...(imp.n_outside_state > 0 ? [{ value: 'outside_state' as Tab, label: 'Outside your state', count: imp.n_outside_state }] : []),
    ...(imp.status === 'done' ? [{ value: 'not_joined' as Tab, label: 'Not joined yet', count: imp.n_roster_added }] : []),
  ]
  const [tab, setTab] = useState<Tab>('fix')

  return (
    <>
      <PageHeader
        title={imp.group_name ?? 'New group'}
        subtitle={<>{imp.file_name} · {imp.rows_expected.toLocaleString()} rows · started by {imp.created_by_name ?? 'staff'}</>}
        actions={<StatusChip status={STATUS_TONE[imp.status]} label={STATUS_LABEL[imp.status]} />}
      />
      <div className="mt-4"><StatusPanel imp={imp} /></div>

      {checked && (
        <>
          <div className="mt-5">
            <StatGrid columns={4} stats={[
              { label: 'Sure', value: imp.n_sure.toLocaleString(), sub: 'Unit set' },
              { label: 'Check these', value: imp.n_suggested.toLocaleString(), sub: 'Close matches' },
              { label: 'Needs a unit', value: imp.n_unmatched.toLocaleString(), sub: 'No match' },
              { label: 'No area given', value: imp.n_no_area.toLocaleString(), sub: 'Join without a unit' },
            ]} />
          </div>
          {written && (
            <div className="mt-3">
              <StatGrid columns={4} stats={[
                { label: 'Members added', value: imp.n_member_added.toLocaleString(), sub: 'Had an account' },
                { label: 'Waiting to join', value: imp.n_roster_added.toLocaleString(), sub: 'Join on sign up' },
                { label: 'Already members', value: imp.n_already_member.toLocaleString() },
                { label: 'In another group', value: imp.n_other_group.toLocaleString() },
              ]} />
            </div>
          )}
          <div className="mt-6"><Tabs label="Import details" tabs={tabs} value={tab} onChange={setTab} /></div>
          <div className="mt-4">
            {tab === 'fix' ? <FixUnitsPanel imp={imp} /> : <RowsPanel key={tab} imp={imp} kind={tab} />}
          </div>
          {imp.group_id && imp.status === 'done' && (
            <p className="small mt-6"><Link to="/admin/groups/$groupId" params={{ groupId: imp.group_id }} className="link">Open the group</Link></p>
          )}
          <UndoSection imp={imp} />
        </>
      )}
    </>
  )
}
