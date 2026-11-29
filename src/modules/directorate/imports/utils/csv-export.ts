import { neutraliseFormula } from '@/lib/csv-safe'

function quote(value: unknown): string {
  const text = neutraliseFormula(value == null ? '' : String(value))
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text
}

export function toCsv(rows: unknown[][]): string {
  return rows.map((row) => row.map(quote).join(',')).join('\r\n')
}

/** Save rows as a CSV file (with a BOM so Excel reads the letters right). */
export function downloadCsv(fileName: string, rows: unknown[][]): void {
  const blob = new Blob(['﻿', toCsv(rows), '\r\n'], { type: 'text/csv;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = fileName
  document.body.append(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
