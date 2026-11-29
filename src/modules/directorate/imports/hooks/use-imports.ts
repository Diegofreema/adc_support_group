import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { notify } from '@/lib/toast'
import { directorateKeys } from '../../shared/query-keys'
import {
  cancelImport, confirmImport, importStatus, listImports, listRows, matchGroups, moveRows,
  resolveUnits, retryImport, undoImport,
} from '../services/imports.service'
import type { ImportState, ImportStatus, RowListKind } from '../types'

export const importKeys = {
  all: [...directorateKeys.all, 'imports'] as const,
  list: (status: string | null, page: number) => [...importKeys.all, 'list', status, page] as const,
  one: (id: string) => [...importKeys.all, id] as const,
  groups: (id: string, level: string, offset: number) => [...importKeys.one(id), 'groups', level, offset] as const,
  rows: (id: string, kind: RowListKind) => [...importKeys.one(id), 'rows', kind] as const,
}

const ACTIVE: ImportStatus[] = ['uploading', 'checking', 'queued', 'importing', 'undoing']

/** Live while work is happening (AC-21: updates at least every 3 seconds). */
export function useImportStatus(importId: string) {
  return useQuery({
    queryKey: importKeys.one(importId),
    queryFn: () => importStatus(importId),
    refetchInterval: (query) => {
      const data = query.state.data as ImportState | undefined
      if (!data) return false
      if (ACTIVE.includes(data.status) || data.fixes_pending > 0) return 2000
      // Another staff member may press Import; notice within a few seconds.
      return data.status === 'review' ? 15000 : false
    },
  })
}

export function useImportList(status: string | null, page: number) {
  return useQuery({
    queryKey: importKeys.list(status, page),
    queryFn: () => listImports(status, page),
    placeholderData: keepPreviousData,
    refetchInterval: (query) => {
      const rows = query.state.data?.rows ?? []
      return rows.some((row) => ACTIVE.includes(row.status)) ? 4000 : false
    },
  })
}

export function useMatchGroups(importId: string, level: 'suggested' | 'unmatched', offset: number, enabled = true) {
  return useQuery({
    queryKey: importKeys.groups(importId, level, offset),
    queryFn: () => matchGroups(importId, level, offset),
    placeholderData: keepPreviousData,
    enabled,
  })
}

export function useImportRows(importId: string, kind: RowListKind, enabled = true) {
  return useQuery({
    queryKey: importKeys.rows(importId, kind),
    queryFn: () => listRows(importId, kind, 0, 50),
    enabled,
  })
}

function useRefreshImport(importId: string) {
  const client = useQueryClient()
  return () => client.invalidateQueries({ queryKey: importKeys.one(importId) })
}

export function useConfirmImport(importId: string) {
  const refresh = useRefreshImport(importId)
  return useMutation({
    mutationFn: () => confirmImport(importId),
    onSuccess: () => { void refresh() },
  })
}

export function useResolveUnits(importId: string) {
  const refresh = useRefreshImport(importId)
  return useMutation({
    mutationFn: (input: { groupIds: string[]; puCode: string | null; remember: boolean }) =>
      resolveUnits(input.groupIds, input.puCode, input.remember),
    onSuccess: (result) => {
      notify(result.groups_updated === 1 ? 'Unit set. Applying it to those rows now.' : `${result.groups_updated} spellings fixed. Applying them now.`)
      void refresh()
    },
  })
}

/** Move one, some or everyone; keeps calling while the server says there is more. */
export function useMoveRows(importId: string) {
  const refresh = useRefreshImport(importId)
  return useMutation({
    mutationFn: async (rowIds: string[] | null) => {
      let moved = 0
      let refused = 0
      for (let round = 0; round < 500; round += 1) {
        const result = await moveRows(importId, rowIds)
        moved += result.moved
        refused += result.refused
        if (result.remaining === 0 || result.moved + result.refused === 0) break
      }
      return { moved, refused }
    },
    onSuccess: ({ moved, refused }) => {
      notify(refused ? `${moved} moved. ${refused} couldn't be moved; the list says why.` : `${moved} moved into this group.`)
      void refresh()
    },
  })
}

export function useImportActions(importId: string) {
  const refresh = useRefreshImport(importId)
  const done = () => { void refresh() }
  // Failures are toasted once by the shared mutation cache (lib/query-client.ts).
  return {
    cancel: useMutation({ mutationFn: () => cancelImport(importId), onSuccess: () => { notify('Import cancelled'); done() } }),
    retry: useMutation({ mutationFn: () => retryImport(importId), onSuccess: () => { notify('Trying again'); done() } }),
    undo: useMutation({ mutationFn: (reason: string) => undoImport(importId, reason), onSuccess: () => { notify('Undoing the import'); done() } }),
  }
}
