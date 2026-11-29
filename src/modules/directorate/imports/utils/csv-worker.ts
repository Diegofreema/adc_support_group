import type { WorkerReply, WorkerRequest } from '../workers/csv-import.worker'
import type { FileScan, ImportMapping, ImportRowPayload, LeaderCandidate } from '../types'
import { CHUNK_ROWS } from './columns'

function createWorker(): Worker {
  return new Worker(new URL('../workers/csv-import.worker.ts', import.meta.url), { type: 'module' })
}

function send(worker: Worker, message: WorkerRequest) {
  worker.postMessage(message)
}

/** One request, one reply; the worker is closed afterwards. */
function once<T>(message: WorkerRequest, pick: (reply: WorkerReply) => T | undefined): Promise<T> {
  const worker = createWorker()
  return new Promise<T>((resolve, reject) => {
    worker.onmessage = (event: MessageEvent<WorkerReply>) => {
      if (event.data.type === 'error') {
        worker.terminate()
        reject(new Error(event.data.message))
        return
      }
      const value = pick(event.data)
      if (value !== undefined) {
        worker.terminate()
        resolve(value)
      }
    }
    worker.onerror = () => {
      worker.terminate()
      reject(new Error('We couldn\'t read this file. Save it as CSV and try again.'))
    }
    send(worker, message)
  })
}

export function scanFile(file: File): Promise<FileScan> {
  return once({ type: 'scan', file }, (reply) => (reply.type === 'scan' ? reply.scan : undefined))
}

export function searchFile(file: File, mapping: ImportMapping, query: string): Promise<LeaderCandidate[]> {
  return once({ type: 'search', file, mapping, query }, (reply) => (reply.type === 'search' ? reply.results : undefined))
}

export interface StreamOptions {
  file: File
  mapping: ImportMapping
  /** Only these row numbers (inclusive ranges); null = every row. */
  ranges: [number, number][] | null
  /** Sends one chunk; resolves when the server has it. */
  sendChunk: (rows: ImportRowPayload[]) => Promise<void>
  /** At most this many chunks travelling at once. */
  inFlight?: number
}

/**
 * Stream the file to the server in chunks, a few at a time. The worker pauses
 * after each chunk until there is room, so memory stays small (AC-4).
 */
export function streamFile({ file, mapping, ranges, sendChunk, inFlight = 3 }: StreamOptions): Promise<void> {
  const worker = createWorker()
  let travelling = 0
  let parked = false
  let streamed = false
  let failed = false
  return new Promise<void>((resolve, reject) => {
    const fail = (error: unknown) => {
      if (failed) return
      failed = true
      worker.terminate()
      reject(error instanceof Error ? error : new Error('The upload stopped. Choose the same file to carry on.'))
    }
    const settle = () => {
      if (!failed && streamed && travelling === 0) {
        worker.terminate()
        resolve()
      }
    }
    worker.onmessage = (event: MessageEvent<WorkerReply>) => {
      const reply = event.data
      if (reply.type === 'error') { fail(new Error(reply.message)); return }
      if (reply.type === 'streamed') { streamed = true; settle(); return }
      if (reply.type !== 'chunk') return
      travelling += 1
      if (travelling < inFlight) send(worker, { type: 'more' })
      else parked = true
      sendChunk(reply.rows).then(() => {
        travelling -= 1
        if (parked && !streamed) { parked = false; send(worker, { type: 'more' }) }
        settle()
      }, fail)
    }
    worker.onerror = () => fail(new Error('We couldn\'t read this file any more. Choose it again.'))
    send(worker, { type: 'stream', file, mapping, ranges, chunkRows: CHUNK_ROWS })
  })
}

/** Retry a flaky network call a few times, waiting longer each time. */
export async function withRetry<T>(call: () => Promise<T>, attempts = 4): Promise<T> {
  let lastError: unknown
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    try {
      return await call()
    } catch (error) {
      lastError = error
      const message = error instanceof Error ? error.message : ''
      // Business refusals won't change on retry.
      if (/isn't taking rows|row numbers|Only the person/i.test(message)) break
      await new Promise((r) => setTimeout(r, 1000 * 2 ** attempt))
    }
  }
  throw lastError
}
