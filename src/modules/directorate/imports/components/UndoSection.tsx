import { Undo2 } from 'lucide-react'
import { useState } from 'react'

import { Button, Field, Modal, TextArea } from '@/components/shared'
import { useImportActions } from '../hooks/use-imports'
import type { ImportState } from '../types'
import { plural } from '../utils/labels'

/** Undo, kept out of the way and behind a reason (AC-20). */
export function UndoSection({ imp }: { imp: ImportState }) {
  const { undo } = useImportActions(imp.id)
  const [open, setOpen] = useState(false)
  const [reason, setReason] = useState('')
  const [error, setError] = useState<string | null>(null)
  if (!imp.can_undo) return null
  const count = imp.undo_count ?? 0

  // Checked on press, never while typing; the error clears as soon as they type.
  const confirm = () => {
    if (reason.trim().length < 3) { setError('Say why, in a few words'); return }
    undo.mutate(reason.trim(), { onSuccess: () => setOpen(false) })
  }

  return (
    <div className="mt-8 border-t border-[var(--line)] pt-5">
      <div className="bold">Imported the wrong file?</div>
      <p className="small muted">Undo removes the people this import added. Anyone who has already signed up stays.</p>
      <Button className="mt-3" variant="danger" icon={Undo2} onClick={() => { setError(null); setOpen(true) }}>
        Undo this import
      </Button>
      <Modal
        open={open} onOpenChange={setOpen} centered
        title={`Remove ${plural(count, 'person', 'people')}?`}
        description={imp.mode === 'new_group'
          ? 'They come out of the group, and the group this import created is suspended. Nothing is deleted.'
          : 'They come out of the group. Nothing is deleted, and the history is kept.'}
        actions={(
          <>
            <Button onClick={() => setOpen(false)}>Keep them</Button>
            <Button variant="danger-solid" loading={undo.isPending} onClick={confirm}>Undo the import</Button>
          </>
        )}
      >
        <Field label="Why are you undoing it?" htmlFor="undo-reason" error={error ?? undefined}>
          <TextArea id="undo-reason" rows={2} value={reason} onChange={(event) => { setReason(event.target.value); setError(null) }} />
        </Field>
      </Modal>
    </div>
  )
}
