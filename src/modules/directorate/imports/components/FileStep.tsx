import { Download, FileCheck2 } from 'lucide-react'

import { Banner, Button, Card, Dropzone, WizardActions } from '@/components/shared'
import { downloadCsv } from '../utils/csv-export'
import type { NewImportFlow } from '../hooks/use-new-import'

const TEMPLATE_HEADINGS = ['Full name', 'Phone number', 'PU code', 'Polling unit', 'Ward', 'LGA', 'State', 'Chapter', 'Email']

/** Step 2: pick the CSV. It is read on this device first; nothing is sent yet. */
export function FileStep({ flow }: { flow: NewImportFlow }) {
  const { scan } = flow
  return (
    <section className="mt-6">
      <h1 className="h1">Choose the file</h1>
      <p className="muted mt-1">A CSV file with one person per row. Up to 250,000 people.</p>
      <div className="mt-5">
        <Dropzone
          label={flow.reading ? 'Reading your file…' : 'Choose your CSV file'}
          hint="CSV (.csv), up to 60 MB" accept=".csv,text/csv" fileName={scan?.fileName}
          onFile={(file) => void flow.pickFile(file)}
        />
      </div>
      {flow.fileError && <Banner tone="danger" className="mt-4 anim-shake" title="We can't use this file">{flow.fileError}</Banner>}
      {scan && !flow.fileError && (
        <Banner tone="success" className="mt-4 anim-rise" title="File read">
          {scan.rowCount.toLocaleString()} {scan.rowCount === 1 ? 'person' : 'people'} and {scan.headers.length} columns. Next, check which column is which.
        </Banner>
      )}
      <Card className="mt-5">
        <div className="row">
          <FileCheck2 className="i" aria-hidden />
          <div className="grow">
            <div className="bold">What the file needs</div>
            <p className="small muted mt-1">
              <strong>Full name</strong> and <strong>phone number</strong> on every row. For the polling unit, a <strong>PU code</strong> works best; a polling unit name with its ward, LGA and state also works. We match them for you and show you any we're unsure of.
            </p>
          </div>
        </div>
        <Button className="mt-3" size="sm" icon={Download} onClick={() => downloadCsv('member-import-template.csv', [TEMPLATE_HEADINGS])}>
          Download a blank template
        </Button>
      </Card>
      <p className="small faint mt-4">Using Excel? Choose File, Save as, then "CSV (Comma delimited)".</p>
      <WizardActions onBack={flow.back} nextLabel="Next: check the columns" onNext={flow.next} loading={flow.reading} disabled={!scan} />
    </section>
  )
}
