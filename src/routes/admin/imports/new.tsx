import { createFileRoute } from '@tanstack/react-router'

import { NewImportPage } from '@/modules/directorate/imports/pages/NewImportPage'

interface NewImportSearch {
  groupId?: string
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export const Route = createFileRoute('/admin/imports/new')({
  validateSearch: (search: Record<string, unknown>): NewImportSearch => ({
    groupId: typeof search.groupId === 'string' && UUID_RE.test(search.groupId) ? search.groupId : undefined,
  }),
  staticData: { title: 'Import from CSV', backTo: '/admin/imports' },
  component: NewImportPage,
})
