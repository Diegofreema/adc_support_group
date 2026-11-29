import { useNavigate } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'

import { useDebouncedValue } from '@/hooks/use-debounced-value'
import { friendlyError } from '@/lib/errors'
import { createImport, fetchGroup, searchGroups, type GroupPick } from '../services/imports.service'
import type { FileScan, GroupLevel, ImportMapping, ImportMode, LeaderCandidate, NewGroupDetails } from '../types'
import { guessMapping, mappingComplete } from '../utils/columns'
import { scanFile, searchFile } from '../utils/csv-worker'
import { fileProblem, scanProblem, useSendRows } from './use-upload'

export const STEPS = ['Where', 'File', 'Columns', 'Send'] as const

export interface NewGroupForm {
  name: string
  categoryId: string
  level: GroupLevel | ''
  state: string
  lga: string
  ward: string
  country: string
  city: string
  leaderTitle: string
}

const EMPTY_GROUP: NewGroupForm = { name: '', categoryId: '', level: '', state: '', lga: '', ward: '', country: '', city: '', leaderTitle: '' }

export type WhereErrors = Partial<Record<'mode' | 'group' | keyof NewGroupForm, string>>

/** Check the Where step on Next (never while typing). */
function checkWhere(mode: ImportMode | null, group: GroupPick | null, form: NewGroupForm): WhereErrors {
  const errors: WhereErrors = {}
  if (!mode) errors.mode = 'Choose one'
  if (mode === 'existing_group' && !group) errors.group = 'Pick the group'
  if (mode === 'new_group') {
    const name = form.name.trim()
    if (name.length < 3) errors.name = 'Enter the group name (at least 3 letters)'
    if (name.length > 120) errors.name = 'Keep the name under 120 letters'
    if (!form.categoryId) errors.categoryId = 'Pick a category'
    if (!form.level) errors.level = 'Pick where the group works'
    if (['state', 'lga', 'ward'].includes(form.level) && !form.state) errors.state = 'Choose a state'
    if (['lga', 'ward'].includes(form.level) && !form.lga) errors.lga = 'Choose an LGA'
    if (form.level === 'ward' && !form.ward) errors.ward = 'Choose a ward'
    if (form.level === 'abroad' && !form.country.trim()) errors.country = 'Enter the country'
    if (form.level === 'abroad' && !form.city.trim()) errors.city = 'Enter the city'
  }
  return errors
}

function toDetails(form: NewGroupForm): NewGroupDetails {
  const level = form.level as GroupLevel
  return {
    name: form.name.trim(),
    category_id: form.categoryId,
    level,
    state: ['state', 'lga', 'ward'].includes(level) ? form.state : undefined,
    lga: ['lga', 'ward'].includes(level) ? form.lga : undefined,
    ward: level === 'ward' ? form.ward : undefined,
    country: level === 'abroad' ? form.country.trim() : undefined,
    city: level === 'abroad' ? form.city.trim() : undefined,
    leader_title: form.leaderTitle.trim() || undefined,
  }
}

export function useNewImport(presetGroupId: string | undefined) {
  const navigate = useNavigate()
  const [step, setStep] = useState(0)
  const [mode, setMode] = useState<ImportMode | null>(presetGroupId ? 'existing_group' : null)
  const [group, setGroup] = useState<GroupPick | null>(null)
  const [groupQuery, setGroupQuery] = useState('')
  const [form, setForm] = useState<NewGroupForm>(EMPTY_GROUP)
  const [whereErrors, setWhereErrors] = useState<WhereErrors>({})

  const [file, setFile] = useState<File | null>(null)
  const [scan, setScan] = useState<FileScan | null>(null)
  const [fileError, setFileError] = useState<string | null>(null)
  const [reading, setReading] = useState(false)
  const [fileMissing, setFileMissing] = useState(false)

  const [mapping, setMapping] = useState<ImportMapping | null>(null)
  const [leader, setLeader] = useState<LeaderCandidate | null>(null)
  const [leaderQuery, setLeaderQuery] = useState('')
  const [createChapters, setCreateChapters] = useState(true)
  const [columnsError, setColumnsError] = useState<string | null>(null)
  const [starting, setStarting] = useState(false)
  const [importId, setImportId] = useState<string | null>(null)

  const sender = useSendRows()

  // Preselected group (from a group's page).
  useQuery({
    queryKey: ['directorate', 'imports', 'preset-group', presetGroupId],
    queryFn: async () => {
      const found = await fetchGroup(presetGroupId!)
      if (found) setGroup((current) => current ?? found)
      return found
    },
    enabled: Boolean(presetGroupId),
  })

  const debouncedGroupQuery = useDebouncedValue(groupQuery, 300)
  const groupOptions = useQuery({
    queryKey: ['directorate', 'imports', 'group-search', debouncedGroupQuery],
    queryFn: () => searchGroups(debouncedGroupQuery),
    enabled: mode === 'existing_group' && !group,
  })

  const debouncedLeaderQuery = useDebouncedValue(leaderQuery, 300)
  const leaderOptions = useQuery({
    queryKey: ['directorate', 'imports', 'leader-search', scan?.fingerprint, mapping?.fullName, mapping?.phone, debouncedLeaderQuery],
    queryFn: () => searchFile(file!, mapping!, debouncedLeaderQuery),
    enabled: Boolean(file && mapping && mode === 'new_group' && !leader && debouncedLeaderQuery.trim().length >= 2),
  })

  const updateForm = (patch: Partial<NewGroupForm>) => {
    setForm((current) => ({ ...current, ...patch }))
    // Clear an error the moment it is being fixed.
    setWhereErrors((current) => {
      const next = { ...current }
      for (const key of Object.keys(patch) as (keyof NewGroupForm)[]) delete next[key]
      return next
    })
  }

  const chooseMode = (value: ImportMode) => {
    setMode(value)
    setWhereErrors({})
  }

  const chooseGroup = (value: GroupPick | null) => {
    setGroup(value)
    setWhereErrors((current) => ({ ...current, group: undefined }))
  }

  const pickFile = async (picked: File) => {
    setFileError(null)
    setFileMissing(false)
    const problem = fileProblem(picked)
    if (problem) { setFileError(problem); return }
    setReading(true)
    try {
      const result = await scanFile(picked)
      const tooBig = scanProblem(result)
      if (tooBig) { setFileError(tooBig); return }
      setFile(picked)
      setScan(result)
      setMapping(guessMapping(result.headers))
      setLeader(null)
    } catch (error) {
      setFileError(friendlyError(error))
    } finally {
      setReading(false)
    }
  }

  const mapField = (field: keyof ImportMapping, header: string) => {
    setMapping((current) => (current ? { ...current, [field]: header } : current))
    setColumnsError(null)
    if (field === 'fullName' || field === 'phone') setLeader(null)
  }

  const next = () => {
    if (step === 0) {
      const errors = checkWhere(mode, group, form)
      setWhereErrors(errors)
      if (Object.keys(errors).length === 0) setStep(1)
      return
    }
    if (step === 1) {
      if (!scan) { setFileError('Choose your CSV file first.'); setFileMissing(true); return }
      setStep(2)
      return
    }
    if (step === 2) void start()
  }

  const back = () => setStep((current) => Math.max(current - 1, 0))

  async function start() {
    if (!mapping || !mappingComplete(mapping)) { setColumnsError('Match the full name and phone number columns first'); return }
    if (mode === 'new_group' && !leader) { setColumnsError('Pick the group\'s leader from the file'); return }
    if (!file || !scan || !mode) return
    setStarting(true)
    try {
      const id = importId ?? await createImport({
        mode,
        groupId: mode === 'existing_group' ? group!.id : null,
        newGroup: mode === 'new_group' ? toDetails(form) : null,
        fileName: scan.fileName,
        fingerprint: scan.fingerprint,
        mapping,
        expectedRows: scan.rowCount,
        leaderRowNo: mode === 'new_group' ? leader!.rowNo : null,
        createChapters,
      })
      setImportId(id)
      setStep(3)
      const ok = await sender.send({ importId: id, file, mapping, total: scan.rowCount, ranges: null, alreadySent: 0 })
      if (ok) void navigate({ to: '/admin/imports/$importId', params: { importId: id } })
    } catch (error) {
      setColumnsError(friendlyError(error))
    } finally {
      setStarting(false)
    }
  }

  return {
    step, next, back,
    mode, chooseMode, group, chooseGroup, groupQuery, setGroupQuery,
    groupOptions: groupOptions.data ?? [], groupsLoading: groupOptions.isFetching,
    form, updateForm, whereErrors,
    file, scan, fileError, fileMissing, reading, pickFile,
    mapping, mapField, columnsError,
    leader, setLeader, leaderQuery, setLeaderQuery,
    leaderOptions: leaderOptions.data ?? [], leadersLoading: leaderOptions.isFetching,
    createChapters, setCreateChapters,
    starting, importId, progress: sender.progress, sendError: sender.error,
  }
}

export type NewImportFlow = ReturnType<typeof useNewImport>
