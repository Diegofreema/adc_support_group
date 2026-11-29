import { Link } from '@tanstack/react-router'
import { CloudUpload } from 'lucide-react'

import { Banner, Button, Card, Progress } from '@/components/shared'
import type { SendProgress as Sent } from '../hooks/use-upload'

interface SendProgressProps {
  progress: Sent | null
  error: string | null
  importId: string | null
}

/** Rows travelling to the server; the bar moves from the first chunk (Doherty threshold). */
export function SendProgress({ progress, error, importId }: SendProgressProps) {
  const sent = progress?.sent ?? 0
  const total = progress?.total ?? 0
  return (
    <section className="mt-6">
      <h1 className="h1">Sending the file</h1>
      <Card className="mt-5">
        <div className="row">
          <CloudUpload className="i" aria-hidden />
          <div className="grow">
            <div className="bold num" aria-live="polite">{sent.toLocaleString()} of {total.toLocaleString()} rows sent</div>
            <p className="small muted">Keep this page open until it finishes. It usually takes a few minutes.</p>
          </div>
        </div>
        <div className="mt-4"><Progress value={sent} max={Math.max(total, 1)} label="Rows sent" /></div>
      </Card>
      {error && (
        <Banner tone="danger" className="mt-4 anim-shake" title="The upload stopped">
          <p>{error}</p>
          {importId && (
            <Button asChild className="mt-3" size="sm">
              <Link to="/admin/imports/$importId" params={{ importId }}>Open the import to carry on</Link>
            </Button>
          )}
        </Banner>
      )}
    </section>
  )
}
