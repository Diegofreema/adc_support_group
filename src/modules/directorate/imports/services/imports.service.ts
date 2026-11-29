import { invokeFunction } from '@/lib/edge-functions'
import { rpc } from '@/lib/supabase'
import type {
  ImportListedRow, ImportListRow, ImportMapping, ImportMode, ImportRowPayload, ImportState,
  MatchGroup, NewGroupDetails, RowListKind,
} from '../types'

export interface CreateImportInput {
  mode: ImportMode
  groupId: string | null
  newGroup: NewGroupDetails | null
  fileName: string
  fingerprint: string
  mapping: ImportMapping
  expectedRows: number
  leaderRowNo: number | null
  createChapters: boolean
}

export async function createImport(input: CreateImportInput): Promise<string> {
  const result = await rpc<{ import_id: string }>('sg_import_create', {
    p_mode: input.mode,
    p_group_id: input.groupId,
    p_new_group: input.newGroup,
    p_file_name: input.fileName,
    p_fingerprint: input.fingerprint,
    p_mapping: input.mapping,
    p_expected_rows: input.expectedRows,
    p_leader_row_no: input.leaderRowNo,
    p_create_chapters: input.createChapters,
  })
  return result.import_id
}

export function addRows(importId: string, rows: ImportRowPayload[]) {
  return rpc<{ received: number; rows_received: number }>('sg_import_add_rows', { p_import_id: importId, p_rows: rows })
}

export interface UploadState {
  status: string
  fingerprint: string
  file_name: string
  rows_expected: number
  rows_received: number
  missing_ranges: [number, number][]
  mapping: ImportMapping
}

export function uploadState(importId: string) {
  return rpc<UploadState>('sg_import_upload_state', { p_import_id: importId })
}

export function finishUpload(importId: string) {
  return rpc<{ status: string }>('sg_import_finish_upload', { p_import_id: importId })
}

export function importStatus(importId: string) {
  return rpc<ImportState>('sg_import_status', { p_import_id: importId })
}

export function listImports(status: string | null, page: number) {
  return rpc<{ total: number; rows: ImportListRow[]; page: number }>('sg_import_list', { p_status: status, p_page: page })
}

/** Press Import: the edge function sets up a new group's leader account when needed. */
export function confirmImport(importId: string) {
  return invokeFunction<{ status: string; groupId: string; queuePosition: number }>('support-group-import-confirm', { importId })
}

export function matchGroups(importId: string, level: 'suggested' | 'unmatched', offset: number, limit = 50) {
  return rpc<{ total: number; rows: MatchGroup[] }>('sg_import_match_groups', {
    p_import_id: importId, p_level: level, p_offset: offset, p_limit: limit,
  })
}

/** `puCode` null = confirm each group's top match (only for strong ones). */
export function resolveUnits(groupIds: string[], puCode: string | null, remember: boolean) {
  return rpc<{ groups_updated: number }>('sg_import_resolve', {
    p_match_group_ids: groupIds, p_pu_code: puCode, p_remember: remember,
  })
}

export function listRows(importId: string, kind: RowListKind, afterRowNo = 0, limit = 50) {
  return rpc<{ rows: ImportListedRow[]; join_code: string | null; group_name: string | null }>('sg_import_rows', {
    p_import_id: importId, p_kind: kind, p_after_row_no: afterRowNo, p_limit: limit,
  })
}

export function moveRows(importId: string, rowIds: string[] | null) {
  return rpc<{ moved: number; refused: number; remaining: number }>('sg_import_move', { p_import_id: importId, p_row_ids: rowIds })
}

export function cancelImport(importId: string) {
  return rpc<{ status: string }>('sg_import_cancel', { p_import_id: importId })
}

export function retryImport(importId: string) {
  return rpc<{ status: string }>('sg_import_retry', { p_import_id: importId })
}

export function undoImport(importId: string, reason: string) {
  return rpc<{ status: string }>('sg_import_undo', { p_import_id: importId, p_reason: reason })
}

export interface GroupPick {
  id: string
  name: string
  state: string | null
  member_count: number
}

/** Verified groups the caller may import into (the RPC applies the state scope). */
export async function searchGroups(search: string): Promise<GroupPick[]> {
  const result = await rpc<{ rows: GroupPick[] }>('get_admin_sg_groups', {
    p_status: 'verified', p_search: search || null, p_state: null, p_category_id: null, p_level: null,
    p_limit: 20, p_offset: 0,
  })
  return result.rows
}

export async function fetchGroup(groupId: string): Promise<GroupPick | null> {
  const group = await rpc<(GroupPick & { status: string }) | null>('get_admin_sg_group', { p_group_id: groupId })
  return group && group.status === 'verified' ? group : null
}
