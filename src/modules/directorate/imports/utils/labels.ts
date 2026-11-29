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

const ROMAN = /^(?=[IVXL]+$)L?X{0,3}(IX|IV|V?I{0,3})$/
/** Short INEC abbreviations that read better in capitals (P.S., LGEA, UBE). */
const KEEP_UPPER = /^([A-Z]\.)+[A-Z]?\.?$|^(LGEA|LGA|UBE|PS|JSS|SSS|CPS|RCM|NUD|FGC|GSS|GDSS|LEA|CAC|II|III)$/

/**
 * INEC names come in capitals ("KWARI IV"), files in any case ("kwari iv").
 * Shown the same way everywhere: "Kwari IV", "Fagge A", "P.S. Kurna".
 */
export function displayName(text: string | null | undefined): string {
  if (!text) return ''
  return text
    .trim()
    .split(/(\s+|\/|-)/)
    .map((word) => {
      const upper = word.toUpperCase()
      if (!/[a-z]/i.test(word)) return word
      if (ROMAN.test(upper) || KEEP_UPPER.test(upper)) return upper
      return upper.charAt(0) + upper.slice(1).toLowerCase()
    })
    .join('')
}

/** A place as one readable line ("Eziama, Aba North, Abia"). */
export function placeLine(...parts: (string | null | undefined)[]): string {
  return parts.filter((part) => part && part.trim()).map((part) => displayName(part)).join(', ')
}

/** Two places that only differ in case or spacing are the same place. */
export function samePlace(a: string, b: string): boolean {
  const clean = (text: string) => text.toLowerCase().replace(/[^a-z0-9]/g, '')
  return clean(a) === clean(b)
}

/** "183 KB", "12.4 MB". */
export function fileSize(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}
