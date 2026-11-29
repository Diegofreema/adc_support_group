import type { ImportField, ImportMapping } from '../types'

export interface FieldInfo {
  field: ImportField
  label: string
  required?: boolean
  hint?: string
}

/** In the order the mapping step shows them. */
export const IMPORT_FIELDS: FieldInfo[] = [
  { field: 'fullName', label: 'Full name', required: true },
  { field: 'phone', label: 'Phone number', required: true },
  { field: 'puCode', label: 'PU code', hint: 'For example 01-01-01-001' },
  { field: 'puName', label: 'Polling unit name' },
  { field: 'ward', label: 'Ward' },
  { field: 'lga', label: 'LGA' },
  { field: 'state', label: 'State' },
  { field: 'chapter', label: 'Chapter' },
  { field: 'email', label: 'Email' },
]

/** Heading words we recognise for each field (compared without case, spaces or punctuation). */
const SYNONYMS: Record<ImportField, string[]> = {
  fullName: ['name', 'fullname', 'fullnames', 'membername', 'names', 'surname firstname', 'nameofmember'],
  phone: ['phone', 'phonenumber', 'phoneno', 'phonenumbers', 'gsm', 'gsmno', 'gsmnumber', 'mobile', 'mobileno', 'mobilenumber', 'telephone', 'tel', 'whatsapp', 'contact'],
  email: ['email', 'emailaddress', 'mail'],
  puCode: ['pu', 'pucode', 'pollingunitcode', 'pucodes', 'delim', 'delimitation', 'pucodeno', 'unitcode'],
  puName: ['pollingunit', 'pollingunitname', 'puname', 'unit', 'unitname', 'votingunit', 'pollingstation'],
  ward: ['ward', 'wardname', 'ra', 'registrationarea'],
  lga: ['lga', 'localgovernment', 'localgovernmentarea', 'lganame'],
  state: ['state', 'stateoforigin', 'stateofresidence', 'statename'],
  chapter: ['chapter', 'chaptername', 'branch', 'zone'],
}

function squash(text: string): string {
  return text.toLowerCase().replace(/[^a-z0-9]/g, '')
}

/** Best guess for each field; each heading is used at most once. */
export function guessMapping(headers: string[]): ImportMapping {
  const used = new Set<string>()
  const mapping = {} as ImportMapping
  for (const { field } of IMPORT_FIELDS) {
    const synonyms = SYNONYMS[field].map(squash)
    const hit = headers.find((header) => !used.has(header) && synonyms.includes(squash(header)))
    mapping[field] = hit ?? ''
    if (hit) used.add(hit)
  }
  return mapping
}

export function mappingComplete(mapping: ImportMapping): boolean {
  return Boolean(mapping.fullName && mapping.phone)
}

/** Which field each payload key is read from. */
export const PAYLOAD_KEYS: Record<Exclude<ImportField, never>, string> = {
  fullName: 'full_name',
  phone: 'phone',
  email: 'email',
  puCode: 'pu_code',
  puName: 'pu_name',
  ward: 'ward',
  lga: 'lga',
  state: 'state',
  chapter: 'chapter',
}

export const MAX_ROWS = 250_000
export const MAX_BYTES = 60 * 1024 * 1024
export const CHUNK_ROWS = 5_000
