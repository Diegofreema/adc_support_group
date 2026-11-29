import type { ImportState, ImportStatus } from '../types'

export const STATUS_LABEL: Record<ImportStatus, string> = {
  uploading: 'Sending',
  checking: 'Checking',
  review: 'Ready to import',
  queued: 'Waiting',
  importing: 'Importing',
  done: 'Done',
  cancelled: 'Cancelled',
  undoing: 'Undoing',
  undone: 'Undone',
  failed: 'Stopped',
}

/** Chip colour for a status (reuses the StatusChip palette). */
export const STATUS_TONE: Record<ImportStatus, 'pending' | 'verified' | 'failed' | 'suspended' | 'checking'> = {
  uploading: 'checking',
  checking: 'checking',
  review: 'pending',
  queued: 'checking',
  importing: 'checking',
  done: 'verified',
  cancelled: 'suspended',
  undoing: 'checking',
  undone: 'suspended',
  failed: 'failed',
}

/** Rows that will be written when Import is pressed. */
export function importableCount(s: Pick<ImportState, 'n_sure' | 'n_suggested' | 'n_unmatched' | 'n_no_area'>): number {
  return s.n_sure + s.n_suggested + s.n_unmatched + s.n_no_area
}

export function cantImportCount(s: Pick<ImportState, 'n_invalid' | 'n_duplicate'>): number {
  return s.n_invalid + s.n_duplicate
}

export function plural(n: number, one: string, many = `${one}s`): string {
  return `${n.toLocaleString()} ${n === 1 ? one : many}`
}

/** A typed area as one readable line ("Eziama, Aba North, Abia"). */
export function placeLine(...parts: (string | null | undefined)[]): string {
  return parts.filter((part) => part && part.trim()).join(', ')
}
