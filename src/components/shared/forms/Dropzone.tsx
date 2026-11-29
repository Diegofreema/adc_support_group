import { Upload } from 'lucide-react'
import { useState, type ChangeEvent, type DragEvent } from 'react'

import { cn } from '@/lib/utils'

interface DropzoneProps {
  label: string
  hint?: string
  accept?: string
  fileName?: string
  onFile: (file: File) => void
}

/** Tap to pick a file, or drag one onto it. Shows the chosen file name once picked. */
export function Dropzone({ label, hint, accept, fileName, onFile }: DropzoneProps) {
  const [over, setOver] = useState(false)
  const handleChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    if (file) onFile(file)
    // Picking the same file again (after fixing it) still counts as a pick.
    event.target.value = ''
  }
  const handleDrop = (event: DragEvent<HTMLLabelElement>) => {
    event.preventDefault()
    setOver(false)
    const file = event.dataTransfer.files?.[0]
    if (file) onFile(file)
  }
  return (
    <label
      className={cn('dropzone', over && 'is-over')}
      onDragOver={(event) => { event.preventDefault(); setOver(true) }}
      onDragLeave={() => setOver(false)}
      onDrop={handleDrop}
    >
      <span className="icon-tile grey"><Upload className="i" aria-hidden /></span>
      <span className="bold text-center break-all">{fileName ?? label}</span>
      {hint && <span className="small faint text-center">{hint}</span>}
      <input type="file" accept={accept} hidden onChange={handleChange} />
    </label>
  )
}
