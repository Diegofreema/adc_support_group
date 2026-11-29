import { getRouteApi } from '@tanstack/react-router'

import { WizardProgress } from '@/components/shared'
import { ColumnsStep } from '../components/ColumnsStep'
import { FileStep } from '../components/FileStep'
import { SendProgress } from '../components/SendProgress'
import { WhereStep } from '../components/WhereStep'
import { STEPS, useNewImport } from '../hooks/use-new-import'

const route = getRouteApi('/admin/imports/new')

/** Where → File → Columns → Send. One primary action per step, at the bottom on phones. */
export function NewImportPage() {
  const { groupId } = route.useSearch()
  const flow = useNewImport(groupId)
  return (
    <div className="main-narrow mx-auto pb-28">
      <WizardProgress step={flow.step} total={STEPS.length} />
      {flow.step === 0 && <WhereStep flow={flow} />}
      {flow.step === 1 && <FileStep flow={flow} />}
      {flow.step === 2 && <ColumnsStep flow={flow} />}
      {flow.step === 3 && <SendProgress progress={flow.progress} error={flow.sendError} importId={flow.importId} />}
    </div>
  )
}
