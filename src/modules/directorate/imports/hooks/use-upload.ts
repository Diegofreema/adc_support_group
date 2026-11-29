import { useQueryClient } from '@tanstack/react-query'
import { useCallback, useState } from 'react'

import { friendlyError } from '@/lib/errors'
import { addRows, finishUpload, uploadState } from '../services/imports.service'
import type { FileScan, ImportMapping } from '../types'
import { MAX_BYTES, MAX_ROWS } from '../utils/columns'
import { scanFile, streamFile, withRetry } from '../utils/csv-worker'
import { importKeys } from './use-imports'

/** Checks a picked file before anything is sent (AC-2). Returns a plain reason, or null. */
export function fileProblem(file: File): string | null {
  const isCsv = /\.csv$/i.test(file.name) || file.type === 'text/csv'
  if (!isCsv) return 'Choose a CSV file. In Excel, use File, Save as, then "CSV (Comma delimited)".'
  if (file.size > MAX_BYTES) return 'This file is bigger than 60 MB. Split it into smaller files and upload each one.'
  if (file.size === 0) return 'This file is empty.'
  return null
}

export function scanProblem(scan: FileScan): string | null {
  if (scan.rowCount === 0) return 'This file has headings but no people in it.'
  if (scan.rowCount > MAX_ROWS) {
    return `This file has ${scan.rowCount.toLocaleString()} rows. The most is 250,000. Split it into two files and upload each one.`
  }
  return null
}

export interface SendProgress {
  sent: number
  total: number
}

/**
 * Send a file's rows to an import (all of them, or only the missing ranges
 * when carrying on), then hand it to the checker.
 */
export function useSendRows() {
  const client = useQueryClient()
  const [progress, setProgress] = useState<SendProgress | null>(null)
  const [error, setError] = useState<string | null>(null)

  const send = useCallback(async (input: {
    importId: string
    file: File
    mapping: ImportMapping
    total: number
    ranges: [number, number][] | null
    alreadySent: number
  }) => {
    setError(null)
    setProgress({ sent: input.alreadySent, total: input.total })
    try {
      await streamFile({
        file: input.file,
        mapping: input.mapping,
        ranges: input.ranges,
        sendChunk: async (rows) => {
          const result = await withRetry(() => addRows(input.importId, rows))
          setProgress({ sent: result.rows_received, total: input.total })
        },
      })
      await withRetry(() => finishUpload(input.importId))
      void client.invalidateQueries({ queryKey: importKeys.all })
      return true
    } catch (err) {
      setError(friendlyError(err, 'The upload stopped. Choose the same file to carry on.'))
      void client.invalidateQueries({ queryKey: importKeys.one(input.importId) })
      return false
    }
  }, [client])

  return { send, progress, error, setError }
}

/** Carry on an upload that stopped: same file only, missing rows only (AC-5). */
export function useResumeUpload(importId: string) {
  const { send, progress, error, setError } = useSendRows()
  const [checking, setChecking] = useState(false)

  const resume = useCallback(async (file: File) => {
    const problem = fileProblem(file)
    if (problem) { setError(problem); return }
    setChecking(true)
    try {
      const [scan, state] = await Promise.all([scanFile(file), uploadState(importId)])
      if (scan.fingerprint !== state.fingerprint) {
        setError('This isn\'t the same file. Choose the file you started with, or start a new import.')
        return
      }
      setChecking(false)
      await send({
        importId, file, mapping: state.mapping, total: state.rows_expected,
        ranges: state.missing_ranges, alreadySent: state.rows_received,
      })
    } catch (err) {
      setError(friendlyError(err))
    } finally {
      setChecking(false)
    }
  }, [importId, send, setError])

  return { resume, progress, error, checking }
}
