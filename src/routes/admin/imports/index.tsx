import { createFileRoute } from '@tanstack/react-router'

import { ImportsPage } from '@/modules/directorate/imports/pages/ImportsPage'

export const Route = createFileRoute('/admin/imports/')({
  staticData: { title: 'Imports' },
  component: ImportsPage,
})
