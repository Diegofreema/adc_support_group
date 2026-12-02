import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'

import { appointLeader, searchLeaderCandidates, type LeaderCandidate } from '../services/leader.service'
import { directorateKeys } from '../../shared/query-keys'
import { useDebouncedValue } from '@/hooks/use-debounced-value'
import { useDisclosure } from '@/hooks/use-disclosure'
import { notify } from '@/lib/toast'

/** Super admin: pick one of a leaderless group's members and make them its leader. */
export function useAppointLeader(groupId: string) {
  const dialog = useDisclosure()
  const queryClient = useQueryClient()
  const [query, setQuery] = useState('')
  const [picked, setPicked] = useState<LeaderCandidate | null>(null)
  const [title, setTitle] = useState('')
  const search = useDebouncedValue(query, 300)

  const candidates = useQuery({
    queryKey: [...directorateKeys.group(groupId), 'leader-candidates', search],
    queryFn: () => searchLeaderCandidates(groupId, search),
    enabled: dialog.isOpen && !picked,
  })

  const appoint = useMutation({
    mutationFn: () => appointLeader(groupId, picked!.profileId, title),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: directorateKeys.groups() })
      notify(`${picked!.fullName} now leads this group`)
      close()
    },
  })

  function close() {
    dialog.close()
    setQuery('')
    setPicked(null)
    setTitle('')
  }

  return {
    dialog, close, query, setQuery, picked, setPicked, title, setTitle,
    candidates: candidates.data ?? [], searching: candidates.isFetching, searchFailed: candidates.isError,
    submit: () => appoint.mutate(), isSaving: appoint.isPending,
  }
}

export type AppointLeaderFlow = ReturnType<typeof useAppointLeader>
