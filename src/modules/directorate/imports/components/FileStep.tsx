import { Download, FileSpreadsheet, FileText, RefreshCw } from 'lucide-react'

import { Banner, Button, buttonClassName, Card, Dropzone, WizardActions } from '@/components/shared'
import type { NewImportFlow } from '../hooks/use-new-import'
import { downloadCsv } from '../utils/csv-export'
import { fileSize, plural } from '../utils/labels'

const TEMPLATE_HEADINGS = ['Full name', 'Phone number', 'PU code', 'Polling unit', 'Ward', 'LGA', 'State', 'Chapter', 'Email']

/** Step 2: pick the CSV. It is read on this device first; nothing is sent yet. */
export function FileStep({ flow }: { flow: NewImportFlow }) {
  const { scan } = flow
  const ready = Boolean(scan) && !flow.fileError
  return (
    <section className="mt-6">
      <h1 className="h1">Choose the file</h1>
      <p className="muted mt-1">A CSV file with one person per row, up to 250,000 people. Nothing is sent until you press Send.</p>

      <div className="mt-5">
        {ready && scan ? (
          <Card className="anim-rise">
            <div className="flex items-start gap-3">
              <span className="icon-tile shrink-0"><FileSpreadsheet className="i" aria-hidden /></span>
              <div className="min-w-0 grow">
                <div className="bold truncate" title={scan.fileName}>{scan.fileName}</div>
                <div className="small muted num mt-0.5">
                  {plural(scan.rowCount, 'person', 'people')} · {plural(scan.headers.length, 'column')} · {fileSize(scan.size)}
                </div>
              </div>
            </div>
            <label className={`${buttonClassName('secondary', 'sm')} mt-4 w-full sm:w-auto cursor-pointer`}>
              <RefreshCw className="i" aria-hidden />
              Choose another file
              <input type="file" accept=".csv,text/csv" hidden onChange={(event) => {
                const file = event.target.files?.[0]
                if (file) void flow.pickFile(file)
                event.target.value = ''
              }} />
            </label>
          </Card>
        ) : (
          <Dropzone
            label={flow.reading ? 'Reading your file…' : 'Choose your CSV file, or drop it here'}
            hint="CSV (.csv), up to 60 MB" accept=".csv,text/csv"
            onFile={(file) => void flow.pickFile(file)}
          />
        )}
      </div>

      {flow.fileError && (
        <Banner tone="danger" className="mt-4 anim-shake" title={flow.fileMissing ? undefined : "We can't use this file"}>{flow.fileError}</Banner>
      )}

      {!ready && (
        <Card className="mt-5">
          <div className="flex items-start gap-3">
            <span className="icon-tile grey shrink-0"><FileText className="i" aria-hidden /></span>
            <div className="min-w-0 grow">
              <div className="bold">What the file needs</div>
              <ul className="small muted mt-1 list-disc pl-4 space-y-1">
                <li><strong className="text-[var(--text)]">Full name</strong> and <strong className="text-[var(--text)]">phone number</strong> on every row.</li>
                <li>For the polling unit, a <strong className="text-[var(--text)]">PU code</strong> works best. A polling unit name with its ward, LGA and state also works.</li>
                <li>We match units for you and show you any we're unsure of.</li>
                <li>Using Excel? Choose File, Save as, then "CSV (Comma delimited)".</li>
              </ul>
              <Button className="mt-3" size="sm" icon={Download} onClick={() => downloadCsv('member-import-template.csv', [TEMPLATE_HEADINGS])}>
                Download a blank template
              </Button>
            </div>
          </div>
        </Card>
      )}

      <WizardActions onBack={flow.back} nextLabel="Next: check the columns" onNext={flow.next} loading={flow.reading} />
    </section>
  )
}
