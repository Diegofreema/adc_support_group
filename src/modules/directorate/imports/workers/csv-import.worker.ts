/// <reference lib="webworker" />
/**
 * Reads big CSV files off the main thread (spec 0001, AC-2). Never keeps the
 * whole file in memory: one pass scans (headings, preview, row count,
 * fingerprint), a second pass streams 5,000 row chunks and pauses until the
 * page asks for more, so at most a few chunks exist at once.
 *
 * Row numbers: the header is row 1 and each record Papa Parse reads is the
 * next number, which matches the spreadsheet's row numbers.
 */
import Papa from 'papaparse'

import type { FileScan, ImportMapping, ImportRowPayload, LeaderCandidate } from '../types'
import { PAYLOAD_KEYS } from '../utils/columns'

declare const self: DedicatedWorkerGlobalScope

export type WorkerRequest =
  | { type: 'scan'; file: File }
  | { type: 'stream'; file: File; mapping: ImportMapping; ranges: [number, number][] | null; chunkRows: number }
  | { type: 'more' }
  | { type: 'search'; file: File; mapping: ImportMapping; query: string }

export type WorkerReply =
  | { type: 'scan'; scan: FileScan }
  | { type: 'chunk'; rows: ImportRowPayload[]; lastRowNo: number }
  | { type: 'streamed'; total: number }
  | { type: 'search'; results: LeaderCandidate[] }
  | { type: 'error'; message: string }

const PREVIEW_ROWS = 10
const EDGE_BYTES = 1024 * 1024

const post = (reply: WorkerReply) => self.postMessage(reply)

/** SHA-256 of size + first and last 1 MB: cheap, and stable for the same file. */
async function fingerprint(file: File): Promise<string> {
  const head = await file.slice(0, EDGE_BYTES).arrayBuffer()
  const tail = await file.slice(Math.max(file.size - EDGE_BYTES, 0)).arrayBuffer()
  const size = new TextEncoder().encode(String(file.size))
  const all = new Uint8Array(size.byteLength + head.byteLength + tail.byteLength)
  all.set(size, 0)
  all.set(new Uint8Array(head), size.byteLength)
  all.set(new Uint8Array(tail), size.byteLength + head.byteLength)
  const digest = await crypto.subtle.digest('SHA-256', all)
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('')
}

const cell = (value: unknown) => (typeof value === 'string' ? value.trim() : '')

function isBlank(row: string[]): boolean {
  return row.every((value) => !cell(value))
}

const PARSE_OPTIONS = { skipEmptyLines: 'greedy' as const }

function scan(file: File) {
  let headers: string[] = []
  const preview: Record<string, string>[] = []
  let rowNo = 0
  Papa.parse<string[]>(file, {
    ...PARSE_OPTIONS,
    step: (result) => {
      const row = result.data
      rowNo += 1
      if (rowNo === 1) {
        headers = row.map((h, i) => cell(h) || `Column ${i + 1}`)
        return
      }
      if (preview.length < PREVIEW_ROWS && !isBlank(row)) {
        preview.push(Object.fromEntries(headers.map((h, i) => [h, cell(row[i])])))
      }
    },
    complete: () => {
      void fingerprint(file).then((print) => post({
        type: 'scan',
        scan: { fileName: file.name, size: file.size, fingerprint: print, headers, preview, rowCount: Math.max(rowNo - 1, 0) },
      }))
    },
    error: () => post({ type: 'error', message: 'We couldn\'t read this file. Save it as CSV (comma separated) and try again.' }),
  })
}

/** Column index for each mapped field. */
function indexes(headers: string[], mapping: ImportMapping): [string, number][] {
  return (Object.keys(PAYLOAD_KEYS) as (keyof ImportMapping)[])
    .filter((field) => mapping[field])
    .map((field) => [PAYLOAD_KEYS[field], headers.indexOf(mapping[field])] as [string, number])
    .filter(([, index]) => index >= 0)
}

function wanted(rowNo: number, ranges: [number, number][] | null): boolean {
  return !ranges || ranges.some(([from, to]) => rowNo >= from && rowNo <= to)
}

let resume: (() => void) | null = null

function stream(file: File, mapping: ImportMapping, ranges: [number, number][] | null, chunkRows: number) {
  let headers: string[] = []
  let cols: [string, number][] = []
  let rowNo = 0
  let sent = 0
  let buffer: ImportRowPayload[] = []
  Papa.parse<string[]>(file, {
    ...PARSE_OPTIONS,
    step: (result, parser) => {
      rowNo += 1
      if (rowNo === 1) {
        headers = result.data.map((h, i) => cell(h) || `Column ${i + 1}`)
        cols = indexes(headers, mapping)
        return
      }
      if (!wanted(rowNo, ranges)) return
      const row: ImportRowPayload = { row_no: rowNo }
      for (const [key, index] of cols) {
        const value = cell(result.data[index])
        if (value) (row as unknown as Record<string, unknown>)[key] = value
      }
      buffer.push(row)
      if (buffer.length >= chunkRows) {
        sent += buffer.length
        post({ type: 'chunk', rows: buffer, lastRowNo: rowNo })
        buffer = []
        parser.pause()
        resume = () => parser.resume()
      }
    },
    complete: () => {
      if (buffer.length) {
        sent += buffer.length
        post({ type: 'chunk', rows: buffer, lastRowNo: rowNo })
      }
      post({ type: 'streamed', total: Math.max(rowNo - 1, 0) })
      void sent
    },
    error: () => post({ type: 'error', message: 'We couldn\'t read this file any more. Choose it again.' }),
  })
}

function search(file: File, mapping: ImportMapping, query: string) {
  const words = query.trim().toLowerCase()
  const digits = query.replace(/\D/g, '').replace(/^(234|0)/, '')
  const results: LeaderCandidate[] = []
  let nameAt = -1
  let phoneAt = -1
  let rowNo = 0
  Papa.parse<string[]>(file, {
    ...PARSE_OPTIONS,
    step: (result, parser) => {
      rowNo += 1
      if (rowNo === 1) {
        const headers = result.data.map((h, i) => cell(h) || `Column ${i + 1}`)
        nameAt = headers.indexOf(mapping.fullName)
        phoneAt = headers.indexOf(mapping.phone)
        return
      }
      const name = cell(result.data[nameAt])
      const phone = cell(result.data[phoneAt])
      const phoneDigits = phone.replace(/\D/g, '')
      if ((words && name.toLowerCase().includes(words)) || (digits.length >= 4 && phoneDigits.includes(digits))) {
        results.push({ rowNo, fullName: name, phone })
        if (results.length >= 20) parser.abort()
      }
    },
    complete: () => post({ type: 'search', results }),
    error: () => post({ type: 'search', results }),
  })
}

self.onmessage = (event: MessageEvent<WorkerRequest>) => {
  const message = event.data
  try {
    if (message.type === 'scan') scan(message.file)
    else if (message.type === 'stream') stream(message.file, message.mapping, message.ranges, message.chunkRows)
    else if (message.type === 'more') { const next = resume; resume = null; next?.() }
    else if (message.type === 'search') search(message.file, message.mapping, message.query)
  } catch {
    post({ type: 'error', message: 'We couldn\'t read this file. Save it as CSV and try again.' })
  }
}
