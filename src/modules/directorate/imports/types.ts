/** Bulk group import from CSV (spec 0001). Shapes mirror the sg_import_* RPCs. */

export type ImportField = 'fullName' | 'phone' | 'email' | 'puCode' | 'puName' | 'ward' | 'lga' | 'state' | 'chapter'

/** Field → the CSV heading it is read from ('' = not in the file). */
export type ImportMapping = Record<ImportField, string>

export type ImportMode = 'existing_group' | 'new_group'

export type ImportStatus =
  | 'uploading' | 'checking' | 'review' | 'queued' | 'importing' | 'done'
  | 'cancelled' | 'undoing' | 'undone' | 'failed'

export type GroupLevel = 'national' | 'state' | 'lga' | 'ward' | 'abroad'

export interface NewGroupDetails {
  name: string
  category_id: string
  level: GroupLevel
  state?: string
  lga?: string
  ward?: string
  country?: string
  city?: string
  leader_title?: string
}

/** What the browser worker learnt from a first pass over the file. */
export interface FileScan {
  fileName: string
  size: number
  fingerprint: string
  headers: string[]
  preview: Record<string, string>[]
  rowCount: number
}

/** One row as sent to sg_import_add_rows. */
export interface ImportRowPayload {
  row_no: number
  full_name?: string
  phone?: string
  email?: string
  state?: string
  lga?: string
  ward?: string
  pu_code?: string
  pu_name?: string
  chapter?: string
}

export interface LeaderCandidate {
  rowNo: number
  fullName: string
  phone: string
}

export interface ImportState {
  id: string
  mode: ImportMode
  status: ImportStatus
  phase: string | null
  group_id: string | null
  group_name: string | null
  group_join_code: string | null
  new_group: NewGroupDetails | null
  file_name: string
  created_by_name: string | null
  created_at: string
  confirmed_at: string | null
  finished_at: string | null
  pause_reason: string | null
  failed_phase: string | null
  cursor_row_no: number
  rows_expected: number
  rows_received: number
  rows_checked: number
  rows_written: number
  n_sure: number
  n_suggested: number
  n_unmatched: number
  n_no_area: number
  n_invalid: number
  n_duplicate: number
  n_other_group: number
  n_outside_state: number
  n_leader_blocked: number
  n_member_added: number
  n_roster_added: number
  n_already_member: number
  n_chapter_missing: number
  n_units_open: number
  is_mine: boolean
  can_undo: boolean
  queue_position: number | null
  stopped: boolean
  fixes_pending: number
  undo_count: number | null
  leader_row: { row_no: number; full_name: string | null; phone: string | null; valid: boolean } | null
}

export interface ImportListRow {
  id: string
  mode: ImportMode
  status: ImportStatus
  file_name: string
  group_id: string | null
  group_name: string | null
  created_by_name: string | null
  created_at: string
  finished_at: string | null
  rows_expected: number
  rows_received: number
  rows_checked: number
  rows_written: number
  n_units_open: number
  pause_reason: string | null
}

export interface UnitSuggestion {
  code: string
  name: string
  ward: string
  lga: string
  state: string
  score: number
  why: 'code' | 'name' | 'exact' | 'alias'
}

export interface MatchGroup {
  id: string
  level: 'suggested' | 'unmatched'
  strong: boolean
  state_raw: string | null
  lga_raw: string | null
  ward_raw: string | null
  pu_name_raw: string | null
  pu_code_raw: string | null
  resolved_state: string | null
  resolved_lga: string | null
  resolved_ward: string | null
  row_count: number
  open_count: number
  suggestions: UnitSuggestion[]
}

export type RowListKind = 'problems' | 'other_group' | 'outside_state' | 'not_joined'

export interface ImportListedRow {
  id: string
  row_no: number
  full_name: string | null
  phone: string | null
  email: string | null
  state: string | null
  lga: string | null
  ward: string | null
  pu_code: string | null
  pu_name: string | null
  chapter: string | null
  outcome: string
  problem: string | null
  note: string | null
  unit_name: string | null
  other_group_name: string | null
}
