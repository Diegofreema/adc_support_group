import { ArrowRight, Check, CheckCheck, MapPin, Search } from 'lucide-react'
import { useState } from 'react'

import { Banner, Button, Card, Checkbox, EmptyState, ErrorState, Segmented, SkeletonRegion, SkeletonTable } from '@/components/shared'
import { useMatchGroups, useResolveUnits } from '../hooks/use-imports'
import type { ImportState, MatchGroup, UnitSuggestion } from '../types'
import { placeLine, plural } from '../utils/labels'
import { UnitSearchModal } from './UnitSearchModal'

type Level = 'suggested' | 'unmatched'
const PAGE = 50

function typed(group: MatchGroup): string {
  return group.pu_name_raw ?? (group.pu_code_raw ? `Code ${group.pu_code_raw}` : 'No unit typed')
}

function area(group: MatchGroup): string {
  return placeLine(group.ward_raw, group.lga_raw, group.state_raw) || 'No area typed'
}

function suggestionLabel(s: UnitSuggestion): string {
  return `${s.name} · ${s.ward}, ${s.lga}`
}

/**
 * Rows grouped by the same typed spelling: one choice fixes them all and is
 * remembered for later imports (AC-8). Desktop: table with bulk confirm for
 * strong matches (AC-9). Phone: one card at a time with big buttons.
 */
export function FixUnitsPanel({ imp }: { imp: ImportState }) {
  const [level, setLevel] = useState<Level>(imp.n_suggested > 0 ? 'suggested' : 'unmatched')
  const [offset, setOffset] = useState(0)
  const [remember, setRemember] = useState(true)
  const [searching, setSearching] = useState<MatchGroup | null>(null)
  const query = useMatchGroups(imp.id, level, offset)
  const resolve = useResolveUnits(imp.id)
  const rows = query.data?.rows ?? []
  const total = query.data?.total ?? 0

  const changeLevel = (next: Level) => {
    setLevel(next)
    setOffset(0)
  }

  const pick = async (groupIds: string[], puCode: string | null) => {
    await resolve.mutateAsync({ groupIds, puCode, remember })
    setSearching(null)
    void query.refetch()
  }

  return (
    <section>
      <div className="row-between wrap">
        <Segmented<Level>
          label="Which rows" value={level} onChange={changeLevel}
          options={[
            { value: 'suggested', label: `Check these (${imp.n_suggested.toLocaleString()})` },
            { value: 'unmatched', label: `Needs a unit (${imp.n_unmatched.toLocaleString()})` },
          ]}
        />
        <Checkbox checked={remember} onChange={(event) => setRemember(event.target.checked)}>Remember this spelling</Checkbox>
      </div>
      <p className="small muted mt-2">
        {level === 'suggested'
          ? 'We found close matches. Pick the right one; it applies to every row with that spelling.'
          : 'Nothing on the INEC list was close. Search for the unit; it applies to every row with that spelling.'}
      </p>

      <div className="mt-4">
        {query.isLoading ? <SkeletonRegion label="Loading spellings"><SkeletonTable /></SkeletonRegion>
          : query.error ? <ErrorState title="Couldn't load the spellings" error={query.error} onRetry={() => void query.refetch()} />
          : rows.length === 0 ? <EmptyState icon={CheckCheck} title="Nothing left to fix here" description="Every spelling in this list has a unit." />
          : (
            <>
              <div className="hidden md:block"><GroupTable rows={rows} busy={resolve.isPending} onPick={pick} onSearch={setSearching} /></div>
              <div className="md:hidden"><GroupCards key={`${level}-${offset}`} rows={rows} busy={resolve.isPending} onPick={pick} onSearch={setSearching} /></div>
              {total > PAGE && (
                <div className="row-between mt-4">
                  <Button size="sm" disabled={offset === 0} onClick={() => setOffset(Math.max(offset - PAGE, 0))}>Previous</Button>
                  <span className="small muted num">{offset + 1}–{Math.min(offset + PAGE, total)} of {total.toLocaleString()}</span>
                  <Button size="sm" disabled={offset + PAGE >= total} onClick={() => setOffset(offset + PAGE)}>Next</Button>
                </div>
              )}
            </>
          )}
      </div>
      <UnitSearchModal group={searching} busy={resolve.isPending} onClose={() => setSearching(null)} onPick={(code) => void pick([searching!.id], code)} />
    </section>
  )
}

interface ListProps {
  rows: MatchGroup[]
  busy: boolean
  onPick: (groupIds: string[], puCode: string | null) => Promise<void>
  onSearch: (group: MatchGroup) => void
}

function GroupTable({ rows, busy, onPick, onSearch }: ListProps) {
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const strong = rows.filter((row) => row.strong)
  const toggle = (id: string) => setSelected((current) => {
    const next = new Set(current)
    if (next.has(id)) next.delete(id)
    else next.add(id)
    return next
  })
  const selectedRows = strong.filter((row) => selected.has(row.id))
  return (
    <Card flush>
      {strong.length > 0 && (
        <div className="row-between wrap p-3 border-b border-[var(--line)]">
          <Checkbox
            checked={selectedRows.length === strong.length}
            onChange={(event) => setSelected(event.target.checked ? new Set(strong.map((row) => row.id)) : new Set())}
          >
            Select all strong matches ({strong.length})
          </Checkbox>
          <Button variant="primary" size="sm" icon={CheckCheck} disabled={selectedRows.length === 0} loading={busy}
            onClick={() => { void onPick(selectedRows.map((row) => row.id), null).then(() => setSelected(new Set())) }}>
            Confirm top match for {plural(selectedRows.reduce((sum, row) => sum + row.row_count, 0), 'row')}
          </Button>
        </div>
      )}
      <div className="table-scroll">
        <table className="table">
          <thead>
            <tr>
              <th scope="col"><span className="sr-only">Select</span></th>
              <th scope="col">In the file</th>
              <th scope="col" className="num">Rows</th>
              <th scope="col">Pick the unit</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.id}>
                <td>
                  {row.strong && (
                    <input type="checkbox" className="size-5" aria-label={`Select ${typed(row)}`}
                      checked={selected.has(row.id)} onChange={() => toggle(row.id)} />
                  )}
                </td>
                <td>
                  <div className="bold">{typed(row)}</div>
                  <div className="small muted">{area(row)}</div>
                </td>
                <td className="num">{row.open_count.toLocaleString()}<span className="faint"> / {row.row_count.toLocaleString()}</span></td>
                <td>
                  <div className="row wrap gap-2">
                    {row.suggestions.map((s, index) => (
                      <Button key={s.code} size="sm" variant={index === 0 && row.strong ? 'secondary' : 'ghost'} disabled={busy}
                        onClick={() => void onPick([row.id], s.code)}>
                        {suggestionLabel(s)}
                      </Button>
                    ))}
                    <Button size="sm" variant="ghost" icon={Search} onClick={() => onSearch(row)}>Search</Button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  )
}

/** Phone: one spelling at a time, big tap targets, Next at the bottom (Fitts). */
function GroupCards({ rows, busy, onPick, onSearch }: ListProps) {
  const [index, setIndex] = useState(0)
  const row = rows[Math.min(index, rows.length - 1)]
  if (!row) return null
  const next = () => setIndex((current) => Math.min(current + 1, rows.length - 1))
  return (
    <Card className="anim-rise" key={row.id}>
      <div className="small faint num">Spelling {index + 1} of {rows.length}</div>
      <div className="h3 mt-1">{typed(row)}</div>
      <div className="small muted flex items-center gap-1"><MapPin className="i i-sm shrink-0" aria-hidden /><span>{area(row)}</span></div>
      <div className="small mt-1">{plural(row.open_count, 'row')} to fix</div>
      {row.resolved_ward && <p className="small faint mt-1">Matched area: {placeLine(row.resolved_ward, row.resolved_lga, row.resolved_state)}</p>}
      <div className="stack mt-4">
        {row.suggestions.map((s) => (
          <Button key={s.code} block size="lg" icon={Check} disabled={busy} onClick={() => void onPick([row.id], s.code)}>
            <span className="text-left grow">{s.name}<span className="block small muted">{s.ward}, {s.lga}</span></span>
          </Button>
        ))}
        <Button block size="lg" variant="ghost" icon={Search} onClick={() => onSearch(row)}>Search another unit</Button>
      </div>
      {index < rows.length - 1 && (
        <Button className="mt-4" block variant="ghost" iconEnd={ArrowRight} onClick={next}>Skip for now</Button>
      )}
      {row.suggestions.length === 0 && <Banner tone="info" className="mt-4">No close matches. Search for the unit.</Banner>}
    </Card>
  )
}
