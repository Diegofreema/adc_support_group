import { createFileRoute } from '@tanstack/react-router'

import { ImportPage } from '@/modules/directorate/imports/pages/ImportPage'

export const Route = createFileRoute('/admin/imports/$importId')({
  staticData: { title: 'Import', backTo: '/admin/imports' },
  component: ImportPage,
})
